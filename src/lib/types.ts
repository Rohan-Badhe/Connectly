export type ConversationKind = "direct" | "group";
export type MemberRole = "owner" | "admin" | "member";

export type Profile = {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  bio: string;
  last_seen_at: string | null;
  created_at?: string;
  updated_at?: string;
};

export type ConversationMember = {
  conversation_id: string;
  user_id: string;
  role: MemberRole;
  joined_at: string;
  last_read_at: string;
  profile: Profile;
};

export type Attachment = {
  id: string;
  message_id: string;
  uploader_id?: string;
  storage_path: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  created_at?: string;
  /** Local blob URL used only while an optimistic message is being sent. */
  localUrl?: string;
};

export type Reaction = {
  message_id: string;
  user_id: string;
  emoji: string;
  created_at?: string;
};

export type ReplyPreview = {
  id: string;
  body: string;
  deleted_at: string | null;
  sender: Pick<Profile, "id" | "display_name" | "username"> | null;
};

export type MessageKind = "text" | "call";
export type CallOutcome = "answered" | "missed" | "declined" | "canceled";

export type Message = {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string;
  reply_to_id: string | null;
  client_id: string;
  created_at: string;
  edited_at: string | null;
  deleted_at: string | null;
  sender: Profile | null;
  attachments: Attachment[];
  reactions: Reaction[];
  reply: ReplyPreview | null;
  kind: MessageKind;
  call_video: boolean | null;
  call_outcome: CallOutcome | null;
  call_duration_seconds: number | null;
  /** UI-only flags for optimistic messages. */
  pending?: boolean;
  failed?: boolean;
};

export type MessagePreview = {
  id: string;
  body: string;
  senderId: string;
  senderName: string;
  createdAt: string;
  deleted: boolean;
  attachmentCount: number;
};

export type Conversation = {
  id: string;
  kind: ConversationKind;
  title: string;
  createdBy: string;
  updatedAt: string;
  lastReadAt: string;
  lastMessage: MessagePreview | null;
  unreadCount: number;
  members: ConversationMember[];
};

export type CallLogPayload = {
  conversationId: string;
  outcome: CallOutcome;
  video: boolean;
  durationSeconds: number;
};

export type UploadedAttachment = {
  storage_path: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
};

export type ReactionSummary = {
  emoji: string;
  count: number;
  reacted: boolean;
  users: string[];
};
