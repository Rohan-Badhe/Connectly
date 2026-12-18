import {
  format,
  formatDistanceToNowStrict,
  isSameDay,
  isToday,
  isYesterday,
  isValid,
} from "date-fns";

import type {
  CallOutcome,
  Conversation,
  ConversationMember,
  Message,
  Profile,
  ReactionSummary,
} from "@/lib/types";

export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}

const GRADIENTS = [
  "from-[#6c5ce7] to-[#a29bfe]",
  "from-[#ff7a59] to-[#ffb199]",
  "from-[#0ea5a4] to-[#67e8f9]",
  "from-[#ec4899] to-[#f9a8d4]",
  "from-[#f59e0b] to-[#fde68a]",
  "from-[#3b82f6] to-[#93c5fd]",
  "from-[#8b5cf6] to-[#f0abfc]",
  "from-[#10b981] to-[#6ee7b7]",
];

export function gradientFor(value: string): string {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) | 0;
  }
  return GRADIENTS[Math.abs(hash) % GRADIENTS.length];
}

export function initialsFor(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] || name;
}

function toDate(iso: string): Date {
  const date = new Date(iso);
  return isValid(date) ? date : new Date();
}

export function formatClock(iso: string): string {
  return format(toDate(iso), "h:mm a");
}

export function formatDayLabel(iso: string): string {
  const date = toDate(iso);
  if (isToday(date)) return "Today";
  if (isYesterday(date)) return "Yesterday";
  if (date.getFullYear() === new Date().getFullYear()) return format(date, "EEEE, MMM d");
  return format(date, "MMM d, yyyy");
}

export function formatListTime(iso: string): string {
  const date = toDate(iso);
  if (isToday(date)) return format(date, "h:mm a");
  if (isYesterday(date)) return "Yesterday";
  if (date.getFullYear() === new Date().getFullYear()) return format(date, "MMM d");
  return format(date, "MMM d, yy");
}

export function formatLastSeen(iso: string | null): string {
  if (!iso) return "Offline";
  const date = toDate(iso);
  if (Date.now() - date.getTime() < 60_000) return "Last seen just now";
  return `Last seen ${formatDistanceToNowStrict(date)} ago`;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function messageDayKey(iso: string): string {
  return format(toDate(iso), "yyyy-MM-dd");
}

export function sameDay(a: string, b: string): boolean {
  return isSameDay(toDate(a), toDate(b));
}

export function sortConversations(conversations: Conversation[]): Conversation[] {
  return [...conversations].sort((a, b) => {
    const aTime = a.lastMessage?.createdAt ?? a.updatedAt;
    const bTime = b.lastMessage?.createdAt ?? b.updatedAt;
    return new Date(bTime).getTime() - new Date(aTime).getTime();
  });
}

export function otherMember(
  conversation: Conversation,
  currentUserId: string,
): ConversationMember | undefined {
  return conversation.members.find((member) => member.user_id !== currentUserId);
}

export function conversationTitle(conversation: Conversation, currentUserId: string): string {
  if (conversation.kind === "group") return conversation.title || "Group conversation";
  const other = otherMember(conversation, currentUserId);
  return other?.profile.display_name ?? "Direct message";
}

export function messagePreviewText(
  conversation: Conversation,
  currentUserId: string,
): string {
  const last = conversation.lastMessage;
  if (!last) return "No messages yet";

  const own = last.senderId === currentUserId;
  const prefix = conversation.kind === "group" ? `${own ? "You" : firstName(last.senderName || "Someone")}: ` : "";

  if (last.deleted) return `${prefix}Message deleted`;
  if (last.body.trim()) return `${prefix}${last.body.replace(/\s+/g, " ")}`;
  if (last.attachmentCount > 0) {
    return `${prefix}${last.attachmentCount === 1 ? "Shared an attachment" : `Shared ${last.attachmentCount} attachments`}`;
  }
  return `${prefix}Message`;
}

type MessageLike = Pick<
  Message,
  "id" | "conversation_id" | "sender_id" | "body" | "reply_to_id" | "client_id" | "created_at" | "edited_at" | "deleted_at" | "attachments" | "reactions"
> & {
  sender: Message["sender"];
  reply?: Message["reply"];
  kind?: Message["kind"];
  call_video?: boolean | null;
  call_outcome?: CallOutcome | null;
  call_duration_seconds?: number | null;
};

/**
 * Supabase returns embedded relations as arrays in some generated types and as
 * objects in runtime responses. This normalises nested message relations.
 */
export function normalizeMessage(raw: MessageLike): Message {
  const sender = Array.isArray(raw.sender) ? raw.sender[0] ?? null : raw.sender ?? null;
  const replyRaw = Array.isArray(raw.reply) ? raw.reply[0] ?? null : raw.reply ?? null;
  const replySender = replyRaw?.sender
    ? Array.isArray(replyRaw.sender)
      ? replyRaw.sender[0] ?? null
      : replyRaw.sender
    : null;

  return {
    id: raw.id,
    conversation_id: raw.conversation_id,
    sender_id: raw.sender_id,
    body: raw.body ?? "",
    reply_to_id: raw.reply_to_id ?? null,
    client_id: raw.client_id,
    created_at: raw.created_at,
    edited_at: raw.edited_at ?? null,
    deleted_at: raw.deleted_at ?? null,
    sender,
    attachments: Array.isArray(raw.attachments) ? raw.attachments : [],
    reactions: Array.isArray(raw.reactions) ? raw.reactions : [],
    reply: replyRaw
      ? {
          id: replyRaw.id,
          body: replyRaw.body ?? "",
          deleted_at: replyRaw.deleted_at ?? null,
          sender: replySender,
        }
      : null,
    kind: raw.kind === "call" ? "call" : "text",
    call_video: raw.call_video ?? null,
    call_outcome: raw.call_outcome ?? null,
    call_duration_seconds: raw.call_duration_seconds ?? null,
  };
}

export function summarizeReactions(reactions: Message["reactions"], userId: string): ReactionSummary[] {
  const map = new Map<string, ReactionSummary>();

  for (const reaction of reactions) {
    const current = map.get(reaction.emoji) ?? {
      emoji: reaction.emoji,
      count: 0,
      reacted: false,
      users: [],
    };
    current.count += 1;
    current.users.push(reaction.user_id);
    if (reaction.user_id === userId) current.reacted = true;
    map.set(reaction.emoji, current);
  }

  return [...map.values()];
}

export function hasDisplayableContent(message: Message): boolean {
  return Boolean(message.deleted_at || message.body.trim() || message.attachments.length);
}

export function profileName(profile: Pick<Profile, "display_name"> | null | undefined): string {
  return profile?.display_name || "Someone";
}

export function sanitizeNextPath(value: string | null | undefined): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
    return "/chat";
  }
  return value;
}

export function safeFileName(name: string): string {
  const cleaned = name
    .normalize("NFKD")
    .replace(/[^\w.\-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(-80);
  return cleaned || "file";
}

export function isImageMime(mime: string): boolean {
  return mime.startsWith("image/");
}

export function relativeTime(iso: string): string {
  const date = toDate(iso);
  if (Date.now() - date.getTime() < 45_000) return "just now";
  return `${formatDistanceToNowStrict(date)} ago`;
}
