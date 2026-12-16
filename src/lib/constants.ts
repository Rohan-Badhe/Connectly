export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_FILES_PER_MESSAGE = 4;
export const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
export const MESSAGE_PAGE_SIZE = 50;
export const MAX_MESSAGE_LENGTH = 4000;

export const AVATAR_MIME_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;

export const ATTACHMENT_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "application/pdf",
  "text/plain",
  "application/zip",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
] as const;

export const ATTACHMENT_ACCEPT = ATTACHMENT_MIME_TYPES.join(",");
export const AVATAR_ACCEPT = AVATAR_MIME_TYPES.join(",");

export const REACTION_EMOJIS = [
  "👍",
  "❤️",
  "😂",
  "🎉",
  "😮",
  "🙏",
  "🔥",
  "😢",
  "👏",
  "✨",
  "💯",
  "🙌",
] as const;

export const PROFILE_COLUMNS = "id, username, display_name, avatar_url, bio, last_seen_at, created_at, updated_at";
