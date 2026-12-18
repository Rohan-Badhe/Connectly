"use client";

import { createClient } from "@/lib/supabase/client";
import {
  MESSAGE_PAGE_SIZE,
  PROFILE_COLUMNS,
} from "@/lib/constants";
import type {
  CallLogPayload,
  Conversation,
  ConversationKind,
  ConversationMember,
  MemberRole,
  Message,
  Profile,
  UploadedAttachment,
} from "@/lib/types";
import { normalizeMessage } from "@/lib/utils";

const MESSAGE_SELECT = `
  id,
  conversation_id,
  sender_id,
  body,
  kind,
  call_video,
  call_outcome,
  call_duration_seconds,
  reply_to_id,
  client_id,
  created_at,
  edited_at,
  deleted_at,
  sender:profiles!messages_sender_id_fkey(id, username, display_name, avatar_url, bio, last_seen_at),
  attachments(id, message_id, uploader_id, storage_path, file_name, mime_type, size_bytes, created_at),
  reactions:message_reactions(message_id, user_id, emoji, created_at),
  reply:messages!reply_to_id(
    id,
    body,
    deleted_at,
    sender:profiles!messages_sender_id_fkey(id, display_name, username)
  )
`;

type ConversationRow = {
  id: string;
  kind: ConversationKind;
  title: string | null;
  created_by: string;
  updated_at: string;
  last_read_at: string;
  last_message_id: string | null;
  last_message_body: string | null;
  last_message_sender_id: string | null;
  last_message_at: string | null;
  last_message_deleted_at: string | null;
  last_message_sender_name: string | null;
  last_message_attachment_count: number | string | null;
  unread_count: number | string | null;
};

type RawMemberRow = {
  conversation_id: string;
  user_id: string;
  role: MemberRole;
  joined_at: string;
  last_read_at: string;
  profile: Profile | Profile[] | null;
};

function embeddedProfile(value: Profile | Profile[] | null | undefined): Profile | null {
  if (!value) return null;
  return Array.isArray(value) ? value[0] ?? null : value;
}

export function errorMessage(error: unknown, fallback = "Something went wrong. Please try again."): string {
  if (!error) return fallback;

  const raw =
    typeof error === "string"
      ? error
      : typeof error === "object" && error !== null && "message" in error
        ? String((error as { message: unknown }).message)
        : fallback;

  const code =
    typeof error === "object" && error !== null && "code" in error
      ? String((error as { code: unknown }).code)
      : "";

  if (code === "23505" || raw.toLowerCase().includes("profiles_username_lower_idx")) {
    return "That username is already taken. Try another one.";
  }
  if (raw.toLowerCase().includes("failed to fetch") || raw.toLowerCase().includes("networkerror")) {
    return "Network error. Check your connection and try again.";
  }
  if (raw.toLowerCase().includes("invalid login credentials")) {
    return "Email or password is not correct.";
  }
  if (raw.toLowerCase().includes("email not confirmed")) {
    return "Confirm your email first. Check your inbox for the 8-digit code.";
  }
  if (
    raw.toLowerCase().includes("token has expired") ||
    raw.toLowerCase().includes("invalid otp") ||
    code === "otp_expired"
  ) {
    return "That code is wrong or expired. Check the code or send a new one.";
  }
  if (raw.toLowerCase().includes("user already registered")) {
    return "An account with this email already exists. Sign in instead.";
  }
  if (raw.toLowerCase().includes("rate limit") || code === "429") {
    return "Too many attempts. Wait a moment and try again.";
  }

  return raw || fallback;
}

export async function getCurrentProfile(userId: string): Promise<Profile | null> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select(PROFILE_COLUMNS)
    .eq("id", userId)
    .maybeSingle();

  if (error) throw error;
  return (data as Profile | null) ?? null;
}

/**
 * Find people by username. There is no public list of users.
 * The server needs at least 3 characters and returns at most 8 matches.
 */
export async function searchProfiles(query: string): Promise<Profile[]> {
  const cleaned = query.trim().replace(/^@+/, "").toLowerCase();
  if (cleaned.length < 3) return [];

  const supabase = createClient();
  const { data, error } = await supabase.rpc("search_users", { p_query: cleaned });
  if (error) {
    const missing =
      error.code === "PGRST202" || error.message.toLowerCase().includes("search_users");
    if (missing) {
      throw new Error(
        "User search needs the latest Supabase SQL migration. Run it, then try again.",
      );
    }
    throw error;
  }
  return (data ?? []) as Profile[];
}

export async function getConversationSummaries(userId: string): Promise<Conversation[]> {
  const supabase = createClient();

  const { data: rowData, error: rowError } = await supabase.rpc("get_my_conversations");
  if (rowError) throw rowError;

  const rows = (rowData ?? []) as ConversationRow[];
  if (rows.length === 0) return [];

  const ids = rows.map((row) => row.id);
  const { data: memberData, error: memberError } = await supabase
    .from("conversation_members")
    .select(
      `conversation_id, user_id, role, joined_at, last_read_at, profile:profiles!conversation_members_user_id_fkey(${PROFILE_COLUMNS})`,
    )
    .in("conversation_id", ids);

  if (memberError) throw memberError;

  const membersByConversation = new Map<string, ConversationMember[]>();
  for (const raw of (memberData ?? []) as unknown as RawMemberRow[]) {
    const profile = embeddedProfile(raw.profile);
    if (!profile) continue;
    const member: ConversationMember = {
      conversation_id: raw.conversation_id,
      user_id: raw.user_id,
      role: raw.role,
      joined_at: raw.joined_at,
      last_read_at: raw.last_read_at,
      profile,
    };
    const list = membersByConversation.get(raw.conversation_id) ?? [];
    list.push(member);
    membersByConversation.set(raw.conversation_id, list);
  }

  return rows.map((row) => {
    const members = membersByConversation.get(row.id) ?? [];
    const other = members.find((member) => member.user_id !== userId);
    const title =
      row.kind === "group"
        ? row.title || "Group conversation"
        : other?.profile.display_name || "Direct message";

    return {
      id: row.id,
      kind: row.kind,
      title,
      createdBy: row.created_by,
      updatedAt: row.updated_at,
      lastReadAt: row.last_read_at,
      unreadCount: Number(row.unread_count ?? 0),
      members,
      lastMessage: row.last_message_id
        ? {
            id: row.last_message_id,
            body: row.last_message_body ?? "",
            senderId: row.last_message_sender_id ?? "",
            senderName:
              row.last_message_sender_name ||
              members.find((member) => member.user_id === row.last_message_sender_id)?.profile
                .display_name ||
              "Someone",
            createdAt: row.last_message_at ?? row.updated_at,
            deleted: Boolean(row.last_message_deleted_at),
            attachmentCount: Number(row.last_message_attachment_count ?? 0),
          }
        : null,
    } satisfies Conversation;
  });
}

export async function fetchMessagesPage(
  conversationId: string,
  before?: string,
): Promise<{ messages: Message[]; hasMore: boolean }> {
  const supabase = createClient();
  let query = supabase
    .from("messages")
    .select(MESSAGE_SELECT)
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: false })
    .limit(MESSAGE_PAGE_SIZE + 1);

  if (before) query = query.lt("created_at", before);

  const { data, error } = await query;
  if (error) throw error;

  const rows = (data ?? []) as unknown as Message[];
  const hasMore = rows.length > MESSAGE_PAGE_SIZE;
  const page = rows.slice(0, MESSAGE_PAGE_SIZE).map((row) => normalizeMessage(row));
  page.reverse();

  return { messages: page, hasMore };
}

export async function fetchMessageById(messageId: string): Promise<Message | null> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("messages")
    .select(MESSAGE_SELECT)
    .eq("id", messageId)
    .maybeSingle();

  if (error) throw error;
  if (!data) return null;
  return normalizeMessage(data as unknown as Message);
}

export async function createAttachmentSignedUrls(messages: Message[]): Promise<Record<string, string>> {
  const paths = Array.from(
    new Set(messages.flatMap((message) => message.attachments.map((attachment) => attachment.storage_path))),
  );
  return createSignedUrlsForPaths(paths);
}

export async function createSignedUrlsForPaths(paths: string[]): Promise<Record<string, string>> {
  if (paths.length === 0) return {};

  const supabase = createClient();
  const urls: Record<string, string> = {};

  // Keep each request small so large histories do not hit URL or payload limits.
  for (let i = 0; i < paths.length; i += 80) {
    const chunk = paths.slice(i, i + 80);
    const { data, error } = await supabase.storage
      .from("chat-attachments")
      .createSignedUrls(chunk, 60 * 60 * 24);

    if (error) throw error;

    for (const item of data ?? []) {
      if (item.path && item.signedUrl) urls[item.path] = item.signedUrl;
    }
  }

  return urls;
}

export async function markConversationRead(conversationId: string): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase.rpc("mark_conversation_read", {
    p_conversation_id: conversationId,
  });
  if (error) throw error;
}

export async function sendMessage(payload: {
  id: string;
  conversationId: string;
  clientId: string;
  body: string;
  replyToId: string | null;
  attachments: UploadedAttachment[];
}): Promise<string> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("send_message", {
    p_id: payload.id,
    p_conversation_id: payload.conversationId,
    p_client_id: payload.clientId,
    p_body: payload.body,
    p_reply_to_id: payload.replyToId,
    p_attachments: payload.attachments,
  });

  if (error) throw error;
  return data as string;
}

export async function logCall(payload: CallLogPayload): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase.rpc("log_call", {
    p_conversation_id: payload.conversationId,
    p_outcome: payload.outcome,
    p_video: payload.video,
    p_duration_seconds: payload.durationSeconds,
  });
  if (error) throw error;
}

export async function editMessage(messageId: string, body: string): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase.rpc("edit_message", {
    p_message_id: messageId,
    p_body: body,
  });
  if (error) throw error;
}

export async function deleteMessage(messageId: string): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase.rpc("delete_message", {
    p_message_id: messageId,
  });
  if (error) throw error;
}

export function buildAttachmentPath(
  conversationId: string,
  messageId: string,
  index: number,
  fileName: string,
): string {
  return `${conversationId}/${messageId}/${index}-${crypto.randomUUID().slice(0, 8)}-${sanitizeFilename(fileName)}`;
}

export async function uploadChatAttachment(
  conversationId: string,
  messageId: string,
  file: File,
  storagePath?: string,
): Promise<UploadedAttachment> {
  const supabase = createClient();
  const path = storagePath ?? buildAttachmentPath(conversationId, messageId, 0, file.name);
  const mimeType = file.type || "application/octet-stream";

  const { error } = await supabase.storage.from("chat-attachments").upload(path, file, {
    contentType: mimeType,
    cacheControl: "3600",
    upsert: false,
  });

  if (error) throw error;

  return {
    storage_path: path,
    file_name: file.name.slice(0, 255),
    mime_type: mimeType,
    size_bytes: file.size,
  };
}

export async function removeChatObjects(paths: string[]): Promise<void> {
  if (paths.length === 0) return;
  const supabase = createClient();
  await supabase.storage.from("chat-attachments").remove(paths);
}

function sanitizeFilename(name: string): string {
  const cleaned = name
    .normalize("NFKD")
    .replace(/[^\w.\-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(-80);
  return cleaned || "file";
}

export async function createDirectConversation(userId: string): Promise<string> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("create_direct_conversation", {
    p_user_id: userId,
  });
  if (error) throw error;
  return data as string;
}

export async function createGroupConversation(
  title: string,
  memberIds: string[],
): Promise<string> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("create_group_conversation", {
    p_title: title,
    p_member_ids: memberIds,
  });
  if (error) throw error;
  return data as string;
}

export async function addConversationMembers(
  conversationId: string,
  userIds: string[],
): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase.rpc("add_conversation_members", {
    p_conversation_id: conversationId,
    p_user_ids: userIds,
  });
  if (error) throw error;
}

export async function leaveConversation(conversationId: string): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase.rpc("leave_conversation", {
    p_conversation_id: conversationId,
  });
  if (error) throw error;
}

export async function addReaction(messageId: string, userId: string, emoji: string): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase.from("message_reactions").insert({
    message_id: messageId,
    user_id: userId,
    emoji,
  });
  if (error) throw error;
}

export async function removeReaction(messageId: string, userId: string, emoji: string): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase
    .from("message_reactions")
    .delete()
    .match({ message_id: messageId, user_id: userId, emoji });
  if (error) throw error;
}

export async function updateProfile(
  userId: string,
  patch: Pick<Profile, "display_name" | "username" | "bio" | "avatar_url">,
): Promise<Profile> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("profiles")
    .update(patch)
    .eq("id", userId)
    .select(PROFILE_COLUMNS)
    .single();

  if (error) throw error;
  return data as Profile;
}

export async function uploadAvatar(userId: string, file: File): Promise<string> {
  const supabase = createClient();
  const extension =
    file.type === "image/png"
      ? "png"
      : file.type === "image/webp"
        ? "webp"
        : file.type === "image/gif"
          ? "gif"
          : "jpg";
  const path = `${userId}/avatar-${Date.now()}.${extension}`;

  const { error } = await supabase.storage.from("avatars").upload(path, file, {
    contentType: file.type,
    cacheControl: "3600",
    upsert: false,
  });
  if (error) throw error;

  const { data } = supabase.storage.from("avatars").getPublicUrl(path);
  return data.publicUrl;
}

export async function touchLastSeen(userId: string): Promise<void> {
  const supabase = createClient();
  await supabase.from("profiles").update({ last_seen_at: new Date().toISOString() }).eq("id", userId);
}
