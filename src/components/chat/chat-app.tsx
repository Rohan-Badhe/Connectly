"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, LogOut, RefreshCw } from "lucide-react";
import { toast } from "sonner";

import { AppLockScreen } from "@/components/chat/app-lock-screen";
import { CallOverlay } from "@/components/chat/call-overlay";
import { ChatWindow } from "@/components/chat/chat-window";
import { EmptyChat } from "@/components/chat/empty-chat";
import { NavRail } from "@/components/chat/nav-rail";
import { NewChatModal } from "@/components/chat/new-chat-modal";
import { ProfileModal } from "@/components/chat/profile-modal";
import { Sidebar, type ConnectionState } from "@/components/chat/sidebar";
import { Logo } from "@/components/ui/logo";
import {
  errorMessage,
  getConversationSummaries,
  getCurrentProfile,
  touchLastSeen,
} from "@/lib/data";
import {
  clearUnlocked,
  isLockEnabled,
  isUnlockedThisSession,
  markUnlocked,
} from "@/lib/app-lock";
import { syncPushSubscription } from "@/lib/push";
import { playMessageChime } from "@/lib/ringtone";
import { createClient } from "@/lib/supabase/client";
import type { Conversation, MessagePreview, Profile } from "@/lib/types";
import { useCall } from "@/lib/use-call";
import { cn, otherMember, sortConversations } from "@/lib/utils";

type InboxMessageRow = {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string | null;
  created_at: string;
  deleted_at: string | null;
  kind?: string | null;
};

export function ChatApp() {
  const router = useRouter();

  const [userId, setUserId] = useState<string | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [fatalError, setFatalError] = useState<string | null>(null);

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [conversationsLoading, setConversationsLoading] = useState(true);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [onlineIds, setOnlineIds] = useState<Set<string>>(new Set());
  const [connectionState, setConnectionState] = useState<ConnectionState>("connecting");
  const [search, setSearch] = useState("");
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [locked, setLocked] = useState(false);

  const [pendingOpenId, setPendingOpenId] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    const params = new URLSearchParams(window.location.search);
    // Call links carry conv too. useCall reads and clears the whole query first.
    if (params.get("call")) return null;
    const conv = params.get("conv");
    if (!conv) return null;
    params.delete("conv");
    const query = params.toString();
    window.history.replaceState(
      null,
      "",
      window.location.pathname + (query ? `?${query}` : ""),
    );
    return conv;
  });

  const activeIdRef = useRef<string | null>(null);
  const conversationRequestRef = useRef(0);
  const convRefreshTriedRef = useRef(false);

  const call = useCall(profile, Boolean(profile) && !locked && !profileLoading);

  const applyConversations = useCallback(async (uid: string) => {
    const requestId = ++conversationRequestRef.current;
    const list = await getConversationSummaries(uid);
    if (requestId !== conversationRequestRef.current) return;
    setConversations(sortConversations(list));
  }, []);

  const refreshConversations = useCallback(async () => {
    if (!userId) return;
    try {
      await applyConversations(userId);
    } catch {
      // Keep the current list. The connection banner and the next action will retry.
    }
  }, [userId, applyConversations]);

  // Boot: verify the session, load the profile, then load conversations.
  useEffect(() => {
    let cancelled = false;

    async function boot() {
      try {
        const supabase = createClient();
        const {
          data: { user },
        } = await supabase.auth.getUser();

        if (!user) {
          router.replace("/login");
          return;
        }

        const loadedProfile = await getCurrentProfile(user.id);
        if (cancelled) return;

        if (!loadedProfile) {
          setFatalError(
            "Your profile could not be found. Sign out and create the account again, or check that the SQL migration ran.",
          );
          setProfileLoading(false);
          return;
        }

        setProfile(loadedProfile);
        setUserId(user.id);
        setProfileLoading(false);
        if (isLockEnabled(user.id) && !isUnlockedThisSession(user.id)) setLocked(true);
        void touchLastSeen(user.id);

        try {
          await applyConversations(user.id);
        } catch (caught) {
          if (!cancelled) {
            toast.error(errorMessage(caught, "Could not load your conversations."));
          }
        } finally {
          if (!cancelled) setConversationsLoading(false);
        }
      } catch (caught) {
        if (!cancelled) {
          setFatalError(errorMessage(caught, "Could not open your workspace. Please try again."));
          setProfileLoading(false);
          setConversationsLoading(false);
        }
      }
    }

    void boot();
    return () => {
      cancelled = true;
    };
  }, [router, applyConversations]);

  // Inbox stream: new messages update previews and unread counts without a reload.
  useEffect(() => {
    if (!userId) return;
    const supabase = createClient();
    let refreshTimer: number | null = null;

    function scheduleRefresh() {
      if (refreshTimer) window.clearTimeout(refreshTimer);
      refreshTimer = window.setTimeout(() => {
        void applyConversations(userId!).catch(() => undefined);
      }, 200);
    }

    const channel = supabase
      .channel("inbox:changes")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages" },
        (payload) => {
          const row = payload.new as unknown as InboxMessageRow;
          // A soft chime for a new message in a chat that is not open right now.
          if (
            row.sender_id !== userId &&
            activeIdRef.current !== row.conversation_id &&
            row.kind !== "call" &&
            document.visibilityState === "visible"
          ) {
            playMessageChime();
          }

          setConversations((previous) => {
            const next = previous.map((conversation) => {
              if (conversation.id !== row.conversation_id) return conversation;

              const isOwn = row.sender_id === userId;
              const isActive = activeIdRef.current === conversation.id;
              const existing =
                conversation.lastMessage?.id === row.id ? conversation.lastMessage : null;
              const body = row.body ?? "";
              const attachmentCount = existing
                ? existing.attachmentCount
                : body.trim()
                  ? 0
                  : 1;

              return {
                ...conversation,
                updatedAt: row.created_at,
                lastMessage: {
                  id: row.id,
                  body,
                  senderId: row.sender_id,
                  senderName:
                    existing?.senderName ??
                    conversation.members.find((member) => member.user_id === row.sender_id)
                      ?.profile.display_name ??
                    "Someone",
                  createdAt: row.created_at,
                  deleted: Boolean(row.deleted_at),
                  attachmentCount,
                },
                unreadCount:
                  !isOwn && !isActive ? conversation.unreadCount + 1 : conversation.unreadCount,
              };
            });
            return sortConversations(next);
          });
        },
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "messages" },
        (payload) => {
          const row = payload.new as unknown as InboxMessageRow;
          setConversations((previous) =>
            sortConversations(
              previous.map((conversation) => {
                if (
                  conversation.id !== row.conversation_id ||
                  conversation.lastMessage?.id !== row.id
                ) {
                  return conversation;
                }
                return {
                  ...conversation,
                  lastMessage: {
                    ...conversation.lastMessage,
                    body: row.body ?? "",
                    deleted: Boolean(row.deleted_at),
                    attachmentCount: row.deleted_at
                      ? 0
                      : conversation.lastMessage.attachmentCount,
                  },
                };
              }),
            ),
          );
        },
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "conversation_members" },
        scheduleRefresh,
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") setConnectionState("connected");
        else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
          setConnectionState("disconnected");
        } else {
          setConnectionState("connecting");
        }
      });

    return () => {
      if (refreshTimer) window.clearTimeout(refreshTimer);
      void supabase.removeChannel(channel);
    };
  }, [userId, applyConversations]);

  // Presence: one shared channel keyed by user id.
  useEffect(() => {
    if (!userId) return;
    const supabase = createClient();

    const channel = supabase.channel("connectly:presence", {
      config: { presence: { key: userId } },
    });

    channel
      .on("presence", { event: "sync" }, () => {
        const state = channel.presenceState() as Record<
          string,
          Array<{ user_id?: string }>
        >;
        const ids = new Set<string>();
        for (const [key, entries] of Object.entries(state)) {
          ids.add(key);
          entries.forEach((entry) => {
            if (entry.user_id) ids.add(entry.user_id);
          });
        }
        setOnlineIds(ids);
      })
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          void channel.track({
            user_id: userId,
            online_at: new Date().toISOString(),
          });
        }
      });

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [userId]);

  // Last-seen heartbeat and refresh when the tab becomes visible again.
  useEffect(() => {
    if (!userId) return;

    function handleVisibility() {
      if (document.visibilityState === "visible") {
        void touchLastSeen(userId!);
        void refreshConversations();
        void syncPushSubscription();
      }
    }

    const heartbeat = window.setInterval(() => {
      if (document.visibilityState === "visible") void touchLastSeen(userId);
    }, 120_000);

    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      window.clearInterval(heartbeat);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [userId, refreshConversations]);

  const handleSelect = useCallback((conversationId: string) => {
    activeIdRef.current = conversationId;
    setActiveId(conversationId);
    setConversations((previous) =>
      previous.map((conversation) =>
        conversation.id === conversationId
          ? { ...conversation, unreadCount: 0 }
          : conversation,
      ),
    );
  }, []);

  // Keep this phone subscribed to push alerts while permission is granted.
  useEffect(() => {
    if (!userId) return;
    void syncPushSubscription();
  }, [userId]);

  // Open a chat from a message notification (?conv=...) or from the service worker.
  useEffect(() => {
    if (!userId) return;

    function handleServiceWorkerMessage(event: MessageEvent) {
      const data = event.data as { type?: string; url?: string } | null;
      if (!data || typeof data.type !== "string") return;
      if (data.type === "connectly:resubscribe") {
        void syncPushSubscription();
        return;
      }
      if (data.type !== "connectly:open-chat" || typeof data.url !== "string") {
        return;
      }
      try {
        const url = new URL(data.url, window.location.origin);
        const conv = url.searchParams.get("conv");
        if (conv) setPendingOpenId(conv);
      } catch {
        // Ignore a malformed notification URL.
      }
    }
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.addEventListener("message", handleServiceWorkerMessage);
    }
    return () => {
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker.removeEventListener("message", handleServiceWorkerMessage);
      }
    };
  }, [userId]);

  useEffect(() => {
    if (!pendingOpenId || conversationsLoading) return;
    const target = pendingOpenId;
    if (!conversations.some((conversation) => conversation.id === target)) {
      if (!convRefreshTriedRef.current) {
        convRefreshTriedRef.current = true;
        void refreshConversations();
        return;
      }
      convRefreshTriedRef.current = false;
      const clearTimer = window.setTimeout(() => setPendingOpenId(null), 0);
      return () => window.clearTimeout(clearTimer);
    }
    convRefreshTriedRef.current = false;
    const openTimer = window.setTimeout(() => {
      handleSelect(target);
      setPendingOpenId(null);
    }, 0);
    return () => window.clearTimeout(openTimer);
  }, [pendingOpenId, conversations, conversationsLoading, handleSelect, refreshConversations]);

  const handleBack = useCallback(() => {
    activeIdRef.current = null;
    setActiveId(null);
    void refreshConversations();
  }, [refreshConversations]);

  const handleCreated = useCallback(
    async (conversationId: string) => {
      await refreshConversations();
      setNewChatOpen(false);
      activeIdRef.current = conversationId;
      setActiveId(conversationId);
    },
    [refreshConversations],
  );

  const handleLeft = useCallback(async () => {
    activeIdRef.current = null;
    setActiveId(null);
    await refreshConversations();
  }, [refreshConversations]);

  const handlePreview = useCallback((conversationId: string, preview: MessagePreview) => {
    setConversations((previous) =>
      sortConversations(
        previous.map((conversation) =>
          conversation.id === conversationId
            ? {
                ...conversation,
                updatedAt: preview.createdAt,
                lastMessage: preview,
                unreadCount: 0,
              }
            : conversation,
        ),
      ),
    );
  }, []);

  const handleSignOut = useCallback(async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      const supabase = createClient();
      if (userId) {
        clearUnlocked(userId);
        void touchLastSeen(userId).catch(() => undefined);
      }
      await supabase.auth.signOut();
      router.replace("/login");
      router.refresh();
    } catch (caught) {
      toast.error(errorMessage(caught, "Could not sign out. Please try again."));
      setSigningOut(false);
    }
  }, [router, signingOut, userId]);

  if (profileLoading || (!profile && !fatalError)) {
    return (
      <main className="grid min-h-dvh place-items-center bg-paper px-6">
        <div className="flex flex-col items-center text-center">
          <Logo />
          <Loader2 size={22} className="mt-8 animate-spin text-brand" />
          <p className="mt-3 text-sm text-ink/45">Opening your conversations…</p>
        </div>
      </main>
    );
  }

  if (!profile) {
    return (
      <main className="grid min-h-dvh place-items-center bg-paper px-6">
        <div className="w-full max-w-md rounded-[28px] border border-ink/[0.07] bg-surface p-7 text-center shadow-[0_30px_70px_-40px_rgba(23,20,47,0.4)]">
          <div className="flex justify-center">
            <Logo />
          </div>
          <h1 className="mt-6 text-xl font-semibold tracking-[-0.025em] text-ink">
            We could not open your workspace
          </h1>
          <p className="mt-2.5 text-sm leading-relaxed text-ink/55">
            {fatalError ?? "Something went wrong while loading your account."}
          </p>
          <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-2xl bg-contrast px-4 text-sm font-semibold text-on-contrast transition hover:bg-contrast/90"
            >
              <RefreshCw size={15} /> Try again
            </button>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              disabled={signingOut}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-2xl border border-ink/[0.08] bg-card px-4 text-sm font-semibold text-ink/65 transition hover:text-ink disabled:opacity-50"
            >
              {signingOut ? <Loader2 size={15} className="animate-spin" /> : <LogOut size={15} />}
              Sign out
            </button>
          </div>
        </div>
      </main>
    );
  }

  if (locked && profile) {
    return (
      <AppLockScreen
        profile={profile}
        signingOut={signingOut}
        onUnlock={() => {
          markUnlocked(profile.id);
          setLocked(false);
        }}
        onSignOut={() => void handleSignOut()}
      />
    );
  }

  const activeConversation = activeId
    ? conversations.find((conversation) => conversation.id === activeId) ?? null
    : null;

  function handleStartCall(video: boolean) {
    if (!activeConversation || !profile) return;
    const other = otherMember(activeConversation, profile.id);
    if (!other) {
      toast.error("This person is no longer in the conversation.");
      return;
    }
    void call.startCall(
      {
        id: other.user_id,
        name: other.profile.display_name,
        avatarUrl: other.profile.avatar_url,
      },
      activeConversation.id,
      video,
    );
  }

  return (
    <div className="h-dvh w-full overflow-hidden bg-paper text-ink md:p-2.5 xl:p-3 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]">
      <div className="mx-auto flex h-full max-w-[1760px] overflow-hidden bg-surface shadow-[0_30px_80px_-46px_rgba(23,20,47,0.45)] md:rounded-[28px] md:border md:border-ink/[0.07]">
        <NavRail
          profile={profile}
          onNewChat={() => setNewChatOpen(true)}
          onOpenProfile={() => setProfileOpen(true)}
          onSignOut={() => void handleSignOut()}
          signingOut={signingOut}
        />

        <aside
          className={cn(
            "min-h-0 w-full shrink-0 border-r border-ink/[0.06] md:flex md:w-[326px] xl:w-[350px]",
            activeId ? "hidden md:flex" : "flex",
          )}
        >
          <Sidebar
            currentUser={profile}
            conversations={conversations}
            loading={conversationsLoading}
            activeId={activeId}
            onlineIds={onlineIds}
            search={search}
            onSearchChange={setSearch}
            onSelect={handleSelect}
            onNewChat={() => setNewChatOpen(true)}
            onOpenProfile={() => setProfileOpen(true)}
            connectionState={connectionState}
          />
        </aside>

        <main
          className={cn(
            "min-h-0 min-w-0 flex-1 flex-col",
            activeId ? "flex" : "hidden md:flex",
          )}
        >
          {activeConversation ? (
            <ChatWindow
              key={activeConversation.id}
              conversation={activeConversation}
              currentUser={profile}
              onlineIds={onlineIds}
              connectionState={connectionState}
              onBack={handleBack}
              onPreview={handlePreview}
              onRefreshConversations={refreshConversations}
              onLeft={() => void handleLeft()}
              onStartCall={handleStartCall}
            />
          ) : (
            <EmptyChat onNewChat={() => setNewChatOpen(true)} />
          )}
        </main>
      </div>

      {newChatOpen && (
        <NewChatModal
          currentUser={profile}
          onlineIds={onlineIds}
          onClose={() => setNewChatOpen(false)}
          onCreated={handleCreated}
        />
      )}

      {profileOpen && (
        <ProfileModal
          profile={profile}
          onClose={() => setProfileOpen(false)}
          onSaved={(updated) => {
            setProfile(updated);
            void refreshConversations();
          }}
          onLockNow={() => {
            clearUnlocked(profile.id);
            setProfileOpen(false);
            setLocked(true);
          }}
        />
      )}

      {call.call && (
        <CallOverlay
          call={call.call}
          onAccept={() => void call.acceptCall()}
          onDecline={call.declineCall}
          onEnd={call.endCall}
          onToggleMute={call.toggleMute}
          onToggleCamera={call.toggleCamera}
          onSwitchCamera={() => void call.switchCamera()}
        />
      )}
    </div>
  );
}
