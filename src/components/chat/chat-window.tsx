"use client";

import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import {
  ArrowDown,
  ArrowLeft,
  History,
  Loader2,
  MessagesSquare,
  Phone,
  RefreshCw,
  UsersRound,
  Video,
} from "lucide-react";
import { toast } from "sonner";

import { GroupDetailsModal } from "@/components/chat/group-details-modal";
import { ImageLightbox } from "@/components/chat/image-lightbox";
import { DateSeparator, MessageBubble } from "@/components/chat/message-bubble";
import {
  MessageComposer,
  type ComposerPayload,
} from "@/components/chat/message-composer";
import { TypingIndicator } from "@/components/chat/typing-indicator";
import type { ConnectionState } from "@/components/chat/sidebar";
import { Avatar, GroupAvatar } from "@/components/ui/avatar";
import {
  addReaction,
  buildAttachmentPath,
  createSignedUrlsForPaths,
  deleteMessage,
  editMessage,
  errorMessage,
  fetchMessageById,
  fetchMessagesPage,
  markConversationRead,
  removeChatObjects,
  removeReaction,
  sendMessage,
  uploadChatAttachment,
} from "@/lib/data";
import { sendMessagePush } from "@/lib/push";
import { createClient } from "@/lib/supabase/client";
import type {
  Attachment,
  Conversation,
  Message,
  MessagePreview,
  Profile,
  UploadedAttachment,
} from "@/lib/types";
import {
  cn,
  conversationTitle,
  firstName,
  formatLastSeen,
  isImageMime,
  messageDayKey,
  otherMember,
} from "@/lib/utils";

type TypingBroadcast = {
  userId?: string;
  displayName?: string;
  typing?: boolean;
};

type RealtimeMessageRow = {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string | null;
  reply_to_id: string | null;
  client_id: string;
  created_at: string;
  edited_at: string | null;
  deleted_at: string | null;
};

type RealtimeReactionRow = {
  message_id: string;
  user_id: string;
  emoji: string;
};

function mergeServerMessage(list: Message[], server: Message): Message[] {
  const index = list.findIndex(
    (item) =>
      item.id === server.id ||
      (item.pending &&
        item.client_id === server.client_id &&
        item.sender_id === server.sender_id),
  );

  if (index === -1) {
    if (list.some((item) => item.id === server.id)) return list;
    return [...list, server].sort(
      (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
    );
  }

  const existing = list[index];
  const localUrls = new Map(
    existing.attachments
      .filter((attachment) => attachment.localUrl)
      .map((attachment) => [attachment.storage_path, attachment.localUrl as string]),
  );

  const merged: Message = {
    ...server,
    attachments: server.attachments.map((attachment) => ({
      ...attachment,
      localUrl: localUrls.get(attachment.storage_path),
    })),
    pending: false,
    failed: false,
  };

  const next = [...list];
  next[index] = merged;
  return next;
}

function isDefiniteDatabaseError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    Boolean((error as { code?: string }).code)
  );
}

function MessagesSkeleton() {
  return (
    <div className="space-y-5 px-1 py-6" aria-label="Loading messages">
      {[
        { own: false, width: "w-[58%]", height: "h-16" },
        { own: true, width: "w-[48%]", height: "h-12" },
        { own: false, width: "w-[44%]", height: "h-12" },
        { own: true, width: "w-[62%]", height: "h-20" },
        { own: false, width: "w-[52%]", height: "h-14" },
      ].map((item, index) => (
        <div
          key={index}
          className={cn("flex items-end gap-2.5", item.own && "justify-end")}
        >
          {!item.own && <div className="size-8 shrink-0 rounded-full skeleton-shimmer" />}
          <div className={cn("rounded-[20px] skeleton-shimmer", item.width, item.height)} />
        </div>
      ))}
    </div>
  );
}

export function ChatWindow({
  conversation,
  currentUser,
  onlineIds,
  connectionState,
  onBack,
  onPreview,
  onRefreshConversations,
  onLeft,
  onStartCall,
}: {
  conversation: Conversation;
  currentUser: Profile;
  onlineIds: Set<string>;
  connectionState: ConnectionState;
  onBack: () => void;
  onPreview: (conversationId: string, preview: MessagePreview) => void;
  onRefreshConversations: () => Promise<void>;
  onLeft: () => void;
  onStartCall: (video: boolean) => void;
}) {
  const conversationId = conversation.id;
  const members = conversation.members;
  const isGroup = conversation.kind === "group";
  const title = conversationTitle(conversation, currentUser.id);

  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({});
  const [replyingTo, setReplyingTo] = useState<Message | null>(null);
  const [typingUsers, setTypingUsers] = useState<
    Record<string, { userId: string; name: string; expiresAt: number }>
  >({});
  const [showJump, setShowJump] = useState(false);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [lightbox, setLightbox] = useState<{ url: string; name: string } | null>(null);

  const scrollRef = useRef<HTMLDivElement>(null);
  const typingChannelRef = useRef<RealtimeChannel | null>(null);
  const typingStopTimerRef = useRef<number | null>(null);
  const lastTypingSentAtRef = useRef(0);
  const requestedUrlsRef = useRef<Set<string>>(new Set());
  const lastReadCallRef = useRef(0);
  const lastMessageIdRef = useRef<string | null>(null);
  const nearBottomRef = useRef(true);
  const blobUrlsRef = useRef<Set<string>>(new Set());
  const highlightTimerRef = useRef<number | null>(null);

  const other = otherMember(conversation, currentUser.id);
  const otherOnline = other ? onlineIds.has(other.user_id) : false;

  const ensureSignedUrls = useCallback(async (list: Message[]) => {
    const paths = Array.from(
      new Set(
        list.flatMap((message) => message.attachments.map((attachment) => attachment.storage_path)),
      ),
    ).filter((path) => !path.startsWith("local/") && !requestedUrlsRef.current.has(path));

    if (paths.length === 0) return;
    paths.forEach((path) => requestedUrlsRef.current.add(path));

    try {
      const urls = await createSignedUrlsForPaths(paths);
      setSignedUrls((previous) => ({ ...previous, ...urls }));
    } catch {
      paths.forEach((path) => requestedUrlsRef.current.delete(path));
    }
  }, []);

  const markReadSafe = useCallback(
    (force = false) => {
      const now = Date.now();
      if (!force && now - lastReadCallRef.current < 800) return;
      lastReadCallRef.current = now;
      void markConversationRead(conversationId).catch(() => undefined);
    },
    [conversationId],
  );

  // Initial page load.
  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const page = await fetchMessagesPage(conversationId);
        if (cancelled) return;
        setMessages(page.messages);
        setHasMore(page.hasMore);
        setLoading(false);
        void ensureSignedUrls(page.messages);

        if (page.messages.length > 0) {
          lastReadCallRef.current = Date.now();
          void markConversationRead(conversationId).catch(() => undefined);
        }
      } catch (caught) {
        if (!cancelled) {
          setLoadError(errorMessage(caught, "Could not load messages. Please try again."));
          setLoading(false);
        }
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [conversationId, ensureSignedUrls, reloadKey]);

  // Revoke every local preview URL when the conversation closes.
  useEffect(() => {
    const urls = blobUrlsRef.current;
    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
      if (highlightTimerRef.current) window.clearTimeout(highlightTimerRef.current);
    };
  }, []);

  // Realtime messages, edits, deletes and reactions for this conversation.
  useEffect(() => {
    const supabase = createClient();
    let active = true;

    function applyReactions(
      messageId: string,
      transform: (reactions: Message["reactions"]) => Message["reactions"],
    ) {
      setMessages((previous) => {
        let changed = false;
        const next = previous.map((message) => {
          if (message.id !== messageId) return message;
          const reactions = transform(message.reactions);
          if (reactions === message.reactions) return message;
          changed = true;
          return { ...message, reactions };
        });
        return changed ? next : previous;
      });
    }

    const channel = supabase
      .channel(`conversation:${conversationId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload) => {
          const row = payload.new as unknown as RealtimeMessageRow;
          void (async () => {
            try {
              const full = await fetchMessageById(row.id);
              if (!active || !full) return;
              setMessages((previous) => mergeServerMessage(previous, full));
              void ensureSignedUrls([full]);
              if (full.sender_id !== currentUser.id) {
                if (nearBottomRef.current) markReadSafe();
                else setShowJump(true);
              }
            } catch {
              // The optimistic copy stays if it is ours. A manual refresh recovers
              // messages that arrive during a short connection drop.
            }
          })();
        },
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "messages",
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload) => {
          const row = payload.new as unknown as RealtimeMessageRow;
          setMessages((previous) =>
            previous.map((message) => {
              if (message.id !== row.id) return message;
              if (row.deleted_at) {
                return {
                  ...message,
                  body: "",
                  deleted_at: row.deleted_at,
                  edited_at: null,
                  reply_to_id: null,
                  reply: null,
                  attachments: [],
                  reactions: [],
                };
              }
              return {
                ...message,
                body: row.body ?? message.body,
                edited_at: row.edited_at ?? message.edited_at,
              };
            }),
          );
        },
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "message_reactions" },
        (payload) => {
          if (payload.eventType === "INSERT") {
            const reaction = payload.new as unknown as RealtimeReactionRow;
            applyReactions(reaction.message_id, (existing) => {
              if (
                existing.some(
                  (item) =>
                    item.user_id === reaction.user_id && item.emoji === reaction.emoji,
                )
              ) {
                return existing;
              }
              return [...existing, reaction];
            });
          } else if (payload.eventType === "DELETE") {
            const reaction = payload.old as unknown as RealtimeReactionRow;
            if (!reaction.message_id) return;
            applyReactions(reaction.message_id, (existing) => {
              const next = existing.filter(
                (item) =>
                  !(item.user_id === reaction.user_id && item.emoji === reaction.emoji),
              );
              return next.length === existing.length ? existing : next;
            });
          }
        },
      )
      .subscribe();

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [conversationId, currentUser.id, ensureSignedUrls, markReadSafe]);

  // Typing broadcasts for this conversation.
  useEffect(() => {
    const supabase = createClient();
    const channel = supabase.channel(`typing:${conversationId}`, {
      config: { broadcast: { self: false } },
    });

    channel
      .on("broadcast", { event: "typing" }, ({ payload }) => {
        const data = payload as TypingBroadcast;
        if (!data.userId || data.userId === currentUser.id) return;

        setTypingUsers((previous) => {
          if (!data.typing) {
            if (!(data.userId! in previous)) return previous;
            const next = { ...previous };
            delete next[data.userId!];
            return next;
          }
          return {
            ...previous,
            [data.userId!]: {
              userId: data.userId!,
              name: data.displayName || "Someone",
              expiresAt: Date.now() + 5000,
            },
          };
        });
      })
      .subscribe();

    typingChannelRef.current = channel;

    const pruneTimer = window.setInterval(() => {
      setTypingUsers((previous) => {
        const now = Date.now();
        let changed = false;
        const next: typeof previous = {};
        for (const [id, info] of Object.entries(previous)) {
          if (info.expiresAt > now) next[id] = info;
          else changed = true;
        }
        return changed ? next : previous;
      });
    }, 1000);

    return () => {
      window.clearInterval(pruneTimer);
      if (typingStopTimerRef.current) {
        window.clearTimeout(typingStopTimerRef.current);
        typingStopTimerRef.current = null;
      }
      typingChannelRef.current = null;
      void supabase.removeChannel(channel);
    };
  }, [conversationId, currentUser.id]);

  const sendTypingSignal = useCallback(
    (typing: boolean) => {
      const channel = typingChannelRef.current;
      if (!channel) return;
      void channel
        .send({
          type: "broadcast",
          event: "typing",
          payload: {
            userId: currentUser.id,
            displayName: currentUser.display_name,
            typing,
          },
        })
        .catch(() => undefined);
    },
    [currentUser.id, currentUser.display_name],
  );

  const handleTypingActivity = useCallback(
    (isTyping: boolean) => {
      if (typingStopTimerRef.current) {
        window.clearTimeout(typingStopTimerRef.current);
        typingStopTimerRef.current = null;
      }

      if (isTyping) {
        const now = Date.now();
        if (now - lastTypingSentAtRef.current > 1500) {
          lastTypingSentAtRef.current = now;
          sendTypingSignal(true);
        }
        typingStopTimerRef.current = window.setTimeout(() => {
          lastTypingSentAtRef.current = 0;
          sendTypingSignal(false);
        }, 2500);
      } else if (lastTypingSentAtRef.current !== 0) {
        lastTypingSentAtRef.current = 0;
        sendTypingSignal(false);
      }
    },
    [sendTypingSignal],
  );

  const scrollToBottom = useCallback(
    (behavior: ScrollBehavior = "smooth") => {
      const element = scrollRef.current;
      if (!element) return;
      nearBottomRef.current = true;
      setShowJump(false);
      element.scrollTo({ top: element.scrollHeight, behavior });
      markReadSafe();
    },
    [markReadSafe],
  );

  // Keep the newest message in view when it is ours or when the reader is at the bottom.
  useEffect(() => {
    if (loading || loadError) return;
    const last = messages[messages.length - 1];
    if (!last) {
      lastMessageIdRef.current = null;
      return;
    }
    if (last.id === lastMessageIdRef.current) return;

    const isFirst = lastMessageIdRef.current === null;
    lastMessageIdRef.current = last.id;

    const element = scrollRef.current;
    if (!element) return;

    if (isFirst) {
      element.scrollTop = element.scrollHeight;
      nearBottomRef.current = true;
      return;
    }

    if (last.sender_id === currentUser.id || nearBottomRef.current) {
      nearBottomRef.current = true;
      element.scrollTo({ top: element.scrollHeight, behavior: "smooth" });
      if (last.sender_id !== currentUser.id) markReadSafe();
    }
  }, [messages, loading, loadError, currentUser.id, markReadSafe]);

  function handleScroll() {
    const element = scrollRef.current;
    if (!element) return;
    const distance = element.scrollHeight - element.scrollTop - element.clientHeight;
    nearBottomRef.current = distance < 140;

    if (distance < 80) {
      setShowJump(false);
      markReadSafe();
    }
  }

  async function loadOlderMessages() {
    if (loadingOlder || !hasMore || messages.length === 0) return;
    const oldest = messages[0]?.created_at;
    if (!oldest) return;

    setLoadingOlder(true);
    const element = scrollRef.current;
    const previousHeight = element?.scrollHeight ?? 0;
    const previousTop = element?.scrollTop ?? 0;

    try {
      const page = await fetchMessagesPage(conversationId, oldest);
      setMessages((previous) => {
        const known = new Set(previous.map((message) => message.id));
        return [...page.messages.filter((message) => !known.has(message.id)), ...previous];
      });
      setHasMore(page.hasMore);
      void ensureSignedUrls(page.messages);

      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          if (element) {
            element.scrollTop = element.scrollHeight - previousHeight + previousTop;
          }
        });
      });
    } catch (caught) {
      toast.error(errorMessage(caught, "Could not load earlier messages."));
    } finally {
      setLoadingOlder(false);
    }
  }

  const handleSend = useCallback(
    async ({ body, files, replyToId }: ComposerPayload): Promise<boolean> => {
      const trimmed = body.trim();
      if (!trimmed && files.length === 0) return false;

      const messageId = crypto.randomUUID();
      const clientId = crypto.randomUUID();
      setShowJump(false);
      const reply = replyToId && replyingTo?.id === replyToId ? replyingTo : null;
      const createdAt = new Date().toISOString();

      const optimisticAttachments: Attachment[] = files.map((item, index) => {
        const storagePath = buildAttachmentPath(
          conversationId,
          messageId,
          index,
          item.file.name,
        );
        let localUrl: string | undefined;
        if (isImageMime(item.file.type)) {
          localUrl = URL.createObjectURL(item.file);
          blobUrlsRef.current.add(localUrl);
        }
        return {
          id: `local-${index}-${messageId}`,
          message_id: messageId,
          storage_path: storagePath,
          file_name: item.file.name.slice(0, 255),
          mime_type: item.file.type || "application/octet-stream",
          size_bytes: item.file.size,
          localUrl,
        };
      });

      const optimistic: Message = {
        id: messageId,
        conversation_id: conversationId,
        sender_id: currentUser.id,
        body: trimmed,
        reply_to_id: replyToId,
        client_id: clientId,
        created_at: createdAt,
        edited_at: null,
        deleted_at: null,
        sender: currentUser,
        attachments: optimisticAttachments,
        reactions: [],
        kind: "text",
        call_video: null,
        call_outcome: null,
        call_duration_seconds: null,
        reply: reply
          ? {
              id: reply.id,
              body: reply.body,
              deleted_at: reply.deleted_at,
              sender: reply.sender
                ? {
                    id: reply.sender.id,
                    display_name: reply.sender.display_name,
                    username: reply.sender.username,
                  }
                : null,
            }
          : null,
        pending: true,
      };

      setMessages((previous) => [...previous, optimistic]);
      onPreview(conversationId, {
        id: messageId,
        body: trimmed,
        senderId: currentUser.id,
        senderName: currentUser.display_name,
        createdAt,
        deleted: false,
        attachmentCount: optimisticAttachments.length,
      });
      handleTypingActivity(false);

      function discardOptimistic(revokeLocalUrls: boolean) {
        setMessages((previous) => previous.filter((message) => message.id !== messageId));
        if (revokeLocalUrls) {
          optimisticAttachments.forEach((attachment) => {
            if (attachment.localUrl) {
              URL.revokeObjectURL(attachment.localUrl);
              blobUrlsRef.current.delete(attachment.localUrl);
            }
          });
        }
      }

      const uploaded: UploadedAttachment[] = [];
      try {
        for (let index = 0; index < files.length; index += 1) {
          uploaded.push(
            await uploadChatAttachment(
              conversationId,
              messageId,
              files[index].file,
              optimisticAttachments[index].storage_path,
            ),
          );
        }
      } catch (caught) {
        // Files that finished uploading before the failure can be removed safely:
        // the message row was never created.
        if (uploaded.length > 0) {
          void removeChatObjects(uploaded.map((item) => item.storage_path));
        }
        discardOptimistic(true);
        toast.error(errorMessage(caught, "Could not upload your attachment. Please try again."));
        return false;
      }

      let savedId: string;
      try {
        savedId = await sendMessage({
          id: messageId,
          conversationId,
          clientId,
          body: trimmed,
          replyToId,
          attachments: uploaded,
        });
      } catch (caught) {
        // For a database rejection, clean up the uploaded files. For a network
        // failure the RPC may have committed, so keep the files to avoid a
        // message with missing attachments.
        if (isDefiniteDatabaseError(caught) && uploaded.length > 0) {
          void removeChatObjects(uploaded.map((item) => item.storage_path));
        }
        discardOptimistic(true);
        toast.error(
          errorMessage(caught, "Message was not sent. Check your connection and try again."),
        );
        void onRefreshConversations();
        return false;
      }

      if (savedId !== messageId) {
        // A retry found the row created by an earlier attempt. Remove the extra
        // upload and show the stored message.
        if (uploaded.length > 0) {
          void removeChatObjects(uploaded.map((item) => item.storage_path));
        }
        discardOptimistic(true);
        try {
          const server = await fetchMessageById(savedId);
          if (server) {
            setMessages((previous) => mergeServerMessage(previous, server));
            void ensureSignedUrls([server]);
          }
        } catch {
          // Realtime will deliver the stored message.
        }
        return true;
      }

      setMessages((previous) =>
        previous.map((message) =>
          message.id === messageId ? { ...message, pending: false } : message,
        ),
      );

      // Alert the other person's phone when their app is closed or in the background.
      void sendMessagePush(savedId);

      try {
        const server = await fetchMessageById(savedId);
        if (server) {
          setMessages((previous) => mergeServerMessage(previous, server));
          void ensureSignedUrls([server]);
        }
      } catch {
        // The optimistic copy has local previews. Realtime will merge the server copy.
      }

      return true;
    },
    [
      conversationId,
      currentUser,
      ensureSignedUrls,
      handleTypingActivity,
      onPreview,
      onRefreshConversations,
      replyingTo,
    ],
  );

  const handleEdit = useCallback(
    async (messageId: string, body: string): Promise<boolean> => {
      const next = body.trim();
      if (!next) {
        toast.error("A message cannot be empty.");
        return false;
      }
      const previous = messages.find((message) => message.id === messageId);
      if (!previous) return false;

      setMessages((list) =>
        list.map((message) =>
          message.id === messageId
            ? { ...message, body: next, edited_at: new Date().toISOString() }
            : message,
        ),
      );

      try {
        await editMessage(messageId, next);
        return true;
      } catch (caught) {
        setMessages((list) =>
          list.map((message) =>
            message.id === messageId
              ? {
                  ...message,
                  body: previous.body,
                  edited_at: previous.edited_at,
                }
              : message,
          ),
        );
        toast.error(errorMessage(caught, "Could not edit that message."));
        return false;
      }
    },
    [messages],
  );

  const handleDelete = useCallback(
    async (target: Message): Promise<void> => {
      const paths = target.attachments
        .map((attachment) => attachment.storage_path)
        .filter((path) => !path.startsWith("local/"));
      const deletedAt = new Date().toISOString();

      try {
        // Storage delete policy checks the attachment row, so remove objects
        // before delete_message removes those rows.
        if (paths.length > 0) await removeChatObjects(paths);
        await deleteMessage(target.id);

        setMessages((list) =>
          list.map((message) =>
            message.id === target.id
              ? {
                  ...message,
                  body: "",
                  deleted_at: deletedAt,
                  edited_at: null,
                  reply_to_id: null,
                  reply: null,
                  attachments: [],
                  reactions: [],
                }
              : message,
          ),
        );
        setReplyingTo((current) => (current?.id === target.id ? null : current));
        toast.success("Message deleted");
      } catch (caught) {
        toast.error(errorMessage(caught, "Could not delete that message."));
        void onRefreshConversations();
      }
    },
    [onRefreshConversations],
  );

  const handleReact = useCallback(
    async (messageId: string, emoji: string) => {
      const target = messages.find((message) => message.id === messageId);
      if (!target || target.pending) return;

      const existing = target.reactions.some(
        (reaction) => reaction.user_id === currentUser.id && reaction.emoji === emoji,
      );

      setMessages((previous) =>
        previous.map((message) => {
          if (message.id !== messageId) return message;
          const withoutMine = message.reactions.filter(
            (reaction) =>
              !(reaction.user_id === currentUser.id && reaction.emoji === emoji),
          );
          return {
            ...message,
            reactions: existing
              ? withoutMine
              : [
                  ...withoutMine,
                  {
                    message_id: messageId,
                    user_id: currentUser.id,
                    emoji,
                    created_at: new Date().toISOString(),
                  },
                ],
          };
        }),
      );

      try {
        if (existing) {
          await removeReaction(messageId, currentUser.id, emoji);
        } else {
          await addReaction(messageId, currentUser.id, emoji);
        }
      } catch (caught) {
        // Roll back only this user's reaction so concurrent reactions stay intact.
        setMessages((previous) =>
          previous.map((message) => {
            if (message.id !== messageId) return message;
            const withoutMine = message.reactions.filter(
              (reaction) =>
                !(reaction.user_id === currentUser.id && reaction.emoji === emoji),
            );
            return {
              ...message,
              reactions: existing
                ? [
                    ...withoutMine,
                    {
                      message_id: messageId,
                      user_id: currentUser.id,
                      emoji,
                      created_at: new Date().toISOString(),
                    },
                  ]
                : withoutMine,
            };
          }),
        );
        toast.error(errorMessage(caught, "Could not update that reaction."));
      }
    },
    [currentUser.id, messages],
  );

  const jumpToMessage = useCallback((messageId: string) => {
    const target = document.getElementById(`message-${messageId}`);
    if (!target) {
      toast.info("That message is not in the loaded history yet.");
      return;
    }
    target.scrollIntoView({ behavior: "smooth", block: "center" });
    setHighlightedId(messageId);
    if (highlightTimerRef.current) window.clearTimeout(highlightTimerRef.current);
    highlightTimerRef.current = window.setTimeout(() => {
      setHighlightedId((current) => (current === messageId ? null : current));
    }, 1800);
  }, []);

  const openImage = useCallback((url: string, name: string) => {
    setLightbox({ url, name });
  }, []);

  const closeLightbox = useCallback(() => setLightbox(null), []);

  const typingNames = useMemo(
    () => Object.values(typingUsers).map((user) => firstName(user.name)),
    [typingUsers],
  );

  const onlineCount = useMemo(
    () => members.filter((member) => onlineIds.has(member.user_id)).length,
    [members, onlineIds],
  );

  const lastOwnMessage = useMemo(() => {
    for (let index = messages.length - 1; index >= 0; index -= 1) {
      const message = messages[index];
      if (
        message.sender_id === currentUser.id &&
        !message.deleted_at &&
        !message.failed &&
        message.kind !== "call"
      ) {
        return message;
      }
    }
    return null;
  }, [messages, currentUser.id]);

  function receiptFor(message: Message) {
    const others = members.filter((member) => member.user_id !== currentUser.id);
    const readers = others.filter(
      (member) =>
        new Date(member.last_read_at).getTime() >= new Date(message.created_at).getTime(),
    );

    if (!isGroup) {
      return readers.length > 0
        ? { read: true, label: "Seen" }
        : { read: false, label: "Sent" };
    }

    return readers.length > 0
      ? { read: true, label: `Seen by ${readers.length} of ${others.length}` }
      : { read: false, label: "Sent" };
  }

  function retryLoad() {
    setLoadError(null);
    setLoading(true);
    setReloadKey((key) => key + 1);
  }

  return (
    <section className="flex h-full min-h-0 w-full flex-col bg-surface" aria-label={`Conversation with ${title}`}>
      <header className="flex h-[72px] shrink-0 items-center gap-3 border-b border-ink/[0.06] bg-surface/95 px-3 backdrop-blur sm:px-5">
        <button
          type="button"
          onClick={onBack}
          className="grid size-10 shrink-0 place-items-center rounded-full text-ink/60 transition hover:bg-ink/[0.06] hover:text-ink focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/20 md:hidden"
          aria-label="Back to conversations"
        >
          <ArrowLeft size={19} />
        </button>

        {isGroup ? (
          <GroupAvatar name={title} size="md" />
        ) : (
          <Avatar
            name={title}
            src={other?.profile.avatar_url}
            size="md"
            online={otherOnline}
          />
        )}

        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[15.5px] font-semibold tracking-[-0.02em] text-ink">
            {title}
          </h2>
          <div className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[12px] text-ink/45">
            {typingNames.length > 0 ? (
              <TypingIndicator names={typingNames} className="truncate text-[12px]" />
            ) : isGroup ? (
              <span className="truncate">
                {members.length} {members.length === 1 ? "member" : "members"}
                {onlineCount > 0 ? ` · ${onlineCount} online` : ""}
              </span>
            ) : (
              <>
                <span
                  className={cn(
                    "size-1.5 shrink-0 rounded-full",
                    otherOnline ? "bg-emerald-400" : "bg-ink/25",
                  )}
                />
                <span className="truncate">
                  {otherOnline ? "Online" : formatLastSeen(other?.profile.last_seen_at ?? null)}
                </span>
              </>
            )}
          </div>
        </div>

        {!isGroup && other && (
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => onStartCall(false)}
              className="grid size-10 place-items-center rounded-full border border-ink/[0.08] bg-card text-ink/65 transition hover:border-ink/15 hover:text-ink focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/20"
              aria-label={`Start a voice call with ${title}`}
              title="Voice call"
            >
              <Phone size={17} />
            </button>
            <button
              type="button"
              onClick={() => onStartCall(true)}
              className="grid size-10 place-items-center rounded-full border border-ink/[0.08] bg-card text-ink/65 transition hover:border-ink/15 hover:text-ink focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/20"
              aria-label={`Start a video call with ${title}`}
              title="Video call"
            >
              <Video size={18} />
            </button>
          </div>
        )}

        {isGroup && (
          <button
            type="button"
            onClick={() => setDetailsOpen(true)}
            className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full border border-ink/[0.08] bg-card px-3 text-[12.5px] font-semibold text-ink/65 transition hover:border-ink/15 hover:text-ink focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/20 sm:px-3.5"
            aria-label="Open group details"
          >
            <UsersRound size={16} />
            <span className="hidden sm:inline">Details</span>
          </button>
        )}
      </header>

      {connectionState !== "connected" && (
        <div className="flex shrink-0 items-center justify-center gap-2 border-b border-amber-200/70 bg-amber-50 px-4 py-2 text-center text-[12px] font-medium text-amber-800">
          <Loader2 size={13} className="animate-spin" />
          {connectionState === "connecting"
            ? "Connecting to live updates…"
            : "Reconnecting — new messages will appear when you are back online."}
        </div>
      )}

      <div className="relative min-h-0 flex-1">
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          className="chat-canvas h-full overflow-y-auto overscroll-contain thin-scrollbar"
        >
          <div className="mx-auto w-full max-w-[960px] px-3 pb-4 pt-1 sm:px-6">
            {loading ? (
              <MessagesSkeleton />
            ) : loadError ? (
              <div className="flex min-h-[60%] flex-col items-center justify-center px-6 py-20 text-center">
                <span className="grid size-14 place-items-center rounded-2xl bg-card text-ink/35 shadow-sm">
                  <MessagesSquare size={22} />
                </span>
                <p className="mt-4 text-sm font-semibold text-ink">Messages could not load</p>
                <p className="mt-1.5 max-w-[320px] text-[13px] leading-relaxed text-ink/45">
                  {loadError}
                </p>
                <button
                  type="button"
                  onClick={retryLoad}
                  className="mt-5 inline-flex h-10 items-center gap-2 rounded-full bg-contrast px-4 text-[13px] font-semibold text-on-contrast transition hover:bg-contrast/90 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/25"
                >
                  <RefreshCw size={14} /> Try again
                </button>
              </div>
            ) : messages.length === 0 ? (
              <div className="flex min-h-[62vh] flex-col items-center justify-center px-6 py-14 text-center">
                <span className="grid size-16 place-items-center rounded-[24px] border border-card/70 bg-card/85 text-brand shadow-[0_20px_40px_-26px_rgba(23,20,47,0.45)] backdrop-blur">
                  <MessagesSquare size={26} strokeWidth={1.8} />
                </span>
                <p className="mt-5 text-[11px] font-semibold uppercase tracking-[0.2em] text-brand">
                  A fresh conversation
                </p>
                <h3 className="mt-2 max-w-[420px] font-display text-[36px] leading-[1.05] tracking-[-0.02em] text-ink">
                  {isGroup ? `Start the conversation in ${title}` : `Say hello to ${firstName(title)}`}
                </h3>
                <p className="mt-3 max-w-[340px] text-sm leading-relaxed text-ink/45">
                  {isGroup
                    ? "Send the first message and give everyone something to reply to."
                    : "Write a message below. It will arrive the moment you press send."}
                </p>
              </div>
            ) : (
              <>
                {hasMore && (
                  <div className="flex justify-center pb-1 pt-4">
                    <button
                      type="button"
                      onClick={() => void loadOlderMessages()}
                      disabled={loadingOlder}
                      className="inline-flex h-9 items-center gap-2 rounded-full border border-ink/[0.08] bg-card/85 px-4 text-[12px] font-semibold text-ink/55 shadow-sm backdrop-blur transition hover:bg-card hover:text-ink focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/20 disabled:opacity-55"
                    >
                      {loadingOlder ? (
                        <Loader2 size={13} className="animate-spin" />
                      ) : (
                        <History size={14} />
                      )}
                      {loadingOlder ? "Loading earlier messages…" : "Load earlier messages"}
                    </button>
                  </div>
                )}

                {messages.map((message, index) => {
                  const previous = messages[index - 1];
                  const dayKey = messageDayKey(message.created_at);
                  const previousKey = previous ? messageDayKey(previous.created_at) : null;
                  const showDivider = dayKey !== previousKey;
                  const grouped =
                    !showDivider &&
                    Boolean(previous) &&
                    message.kind !== "call" &&
                    previous.kind !== "call" &&
                    previous.sender_id === message.sender_id &&
                    !message.deleted_at &&
                    !previous.deleted_at &&
                    new Date(message.created_at).getTime() -
                      new Date(previous.created_at).getTime() <
                      5 * 60 * 1000;
                  const isOwn = message.sender_id === currentUser.id;
                  const showAvatar = !isOwn && !grouped;
                  const showSenderName = isGroup && !isOwn && !grouped;
                  const receipt =
                    message.kind !== "call" && message.id === lastOwnMessage?.id && !message.pending
                      ? receiptFor(message)
                      : null;

                  return (
                    <Fragment key={message.id}>
                      {showDivider && <DateSeparator iso={message.created_at} />}
                      <MessageBubble
                        message={message}
                        currentUserId={currentUser.id}
                        showAvatar={showAvatar}
                        showSenderName={showSenderName}
                        signedUrls={signedUrls}
                        receipt={receipt}
                        highlighted={highlightedId === message.id}
                        onReply={setReplyingTo}
                        onEdit={handleEdit}
                        onDelete={handleDelete}
                        onReact={(messageId, emoji) => void handleReact(messageId, emoji)}
                        onOpenImage={openImage}
                        onJumpToMessage={jumpToMessage}
                      />
                    </Fragment>
                  );
                })}
                <div className="h-2" />
              </>
            )}
          </div>
        </div>

        {showJump && !loading && !loadError && (
          <button
            type="button"
            onClick={() => scrollToBottom()}
            className="absolute bottom-4 left-1/2 z-10 inline-flex h-10 -translate-x-1/2 items-center gap-2 rounded-full bg-contrast px-4 text-[12.5px] font-semibold text-on-contrast shadow-[0_16px_34px_-16px_rgba(23,20,47,0.9)] transition hover:bg-contrast/90 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/30"
          >
            <ArrowDown size={15} /> New messages
          </button>
        )}
      </div>

      <MessageComposer
        replyingTo={replyingTo}
        onCancelReply={() => setReplyingTo(null)}
        onSend={handleSend}
        onTyping={handleTypingActivity}
        disabled={loading || Boolean(loadError)}
      />

      {detailsOpen && isGroup && (
        <GroupDetailsModal
          conversation={conversation}
          members={members}
          currentUserId={currentUser.id}
          onlineIds={onlineIds}
          onClose={() => setDetailsOpen(false)}
          onRefresh={onRefreshConversations}
          onLeft={() => {
            setDetailsOpen(false);
            onLeft();
          }}
        />
      )}

      <ImageLightbox image={lightbox} onClose={closeLightbox} />
    </section>
  );
}
