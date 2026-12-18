"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  CheckCheck,
  Clock3,
  FileText,
  ImageIcon,
  Pencil,
  Phone,
  PhoneMissed,
  Reply,
  SmilePlus,
  Trash2,
  Video,
} from "lucide-react";

import { Avatar } from "@/components/ui/avatar";
import { REACTION_EMOJIS } from "@/lib/constants";
import type { Attachment, Message } from "@/lib/types";
import {
  cn,
  formatClock,
  formatDayLabel,
  formatFileSize,
  isImageMime,
  summarizeReactions,
} from "@/lib/utils";

export function DateSeparator({ iso }: { iso: string }) {
  return (
    <div className="flex items-center gap-3 py-4" role="separator">
      <span className="h-px flex-1 bg-ink/[0.06]" />
      <span className="rounded-full border border-ink/[0.05] bg-card/80 px-3 py-1 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink/40 backdrop-blur">
        {formatDayLabel(iso)}
      </span>
      <span className="h-px flex-1 bg-ink/[0.06]" />
    </div>
  );
}

function renderLinkedText(text: string, isOwn: boolean) {
  const parts = text.split(/(https?:\/\/[^\s]+)/g);
  return parts.map((part, index) => {
    if (/^https?:\/\//.test(part)) {
      return (
        <a
          key={index}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(
            "break-all underline underline-offset-2",
            isOwn
              ? "text-white decoration-white/40 hover:decoration-white"
              : "text-brand decoration-brand/40 hover:decoration-brand",
          )}
        >
          {part}
        </a>
      );
    }
    return <span key={index}>{part}</span>;
  });
}

function AttachmentView({
  attachment,
  url,
  isOwn,
  onOpenImage,
}: {
  attachment: Attachment;
  url?: string;
  isOwn: boolean;
  onOpenImage: (url: string, name: string) => void;
}) {
  if (isImageMime(attachment.mime_type)) {
    return (
      <button
        type="button"
        disabled={!url}
        onClick={() => {
          if (url) onOpenImage(url, attachment.file_name);
        }}
        className="group/image relative block w-full overflow-hidden rounded-[16px] bg-ink/[0.06] text-left focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/30 disabled:cursor-default"
        aria-label={`Open image ${attachment.file_name}`}
      >
        {url ? (
          <img
            src={url}
            alt={attachment.file_name}
            className="max-h-[300px] w-full object-cover transition duration-300 group-hover/image:scale-[1.015]"
            loading="lazy"
          />
        ) : (
          <span className="flex aspect-[4/3] w-full items-center justify-center skeleton-shimmer text-ink/25">
            <ImageIcon size={22} />
          </span>
        )}
      </button>
    );
  }

  const cardClass = cn(
    "flex w-full items-center gap-2.5 rounded-[16px] border px-3 py-2.5 text-left transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/30",
    isOwn
      ? "border-white/10 bg-white/[0.08] hover:bg-white/[0.13]"
      : "border-ink/[0.06] bg-paper/80 hover:bg-paper",
  );

  const content = (
    <>
      <span
        className={cn(
          "grid size-9 shrink-0 place-items-center rounded-xl",
          isOwn ? "bg-white/10 text-white" : "bg-card text-brand shadow-sm",
        )}
      >
        <FileText size={17} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[12.5px] font-semibold">{attachment.file_name}</span>
        <span className={cn("block text-[10.5px]", isOwn ? "text-white/45" : "text-ink/40")}>
          {formatFileSize(attachment.size_bytes)}
        </span>
      </span>
    </>
  );

  if (!url) {
    return <span className={cn(cardClass, "opacity-70")}>{content}</span>;
  }

  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      download={attachment.file_name}
      className={cardClass}
    >
      {content}
    </a>
  );
}

function ActionButton({
  label,
  onClick,
  children,
  danger = false,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      className={cn(
        "grid size-7 place-items-center rounded-full text-ink/50 transition hover:bg-ink/[0.07] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30",
        danger && "hover:bg-red-50 hover:text-red-600",
      )}
    >
      {children}
    </button>
  );
}

export function MessageBubble({
  message,
  currentUserId,
  showAvatar,
  showSenderName,
  signedUrls,
  receipt,
  highlighted,
  onReply,
  onEdit,
  onDelete,
  onReact,
  onOpenImage,
  onJumpToMessage,
}: {
  message: Message;
  currentUserId: string;
  showAvatar: boolean;
  showSenderName: boolean;
  signedUrls: Record<string, string>;
  receipt?: { read: boolean; label: string; pending?: boolean } | null;
  highlighted?: boolean;
  onReply: (message: Message) => void;
  onEdit: (messageId: string, body: string) => Promise<boolean>;
  onDelete: (message: Message) => Promise<void>;
  onReact: (messageId: string, emoji: string) => void;
  onOpenImage: (url: string, name: string) => void;
  onJumpToMessage: (messageId: string) => void;
}) {
  const isOwn = message.sender_id === currentUserId;
  const isDeleted = Boolean(message.deleted_at);
  const senderName = message.sender?.display_name || "Someone";

  const [pickerOpen, setPickerOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(message.body);
  const [savingEdit, setSavingEdit] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const pickerRef = useRef<HTMLDivElement>(null);
  const editRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!pickerOpen) return;
    function handlePointerDown(event: PointerEvent) {
      if (pickerRef.current && !pickerRef.current.contains(event.target as Node)) {
        setPickerOpen(false);
      }
    }
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [pickerOpen]);

  useEffect(() => {
    if (editing && editRef.current) {
      editRef.current.focus();
      editRef.current.setSelectionRange(editRef.current.value.length, editRef.current.value.length);
    }
  }, [editing]);

  const reactions = useMemo(
    () => summarizeReactions(message.reactions, currentUserId),
    [message.reactions, currentUserId],
  );

  const imageAttachments = message.attachments.filter((attachment) =>
    isImageMime(attachment.mime_type),
  );
  const fileAttachments = message.attachments.filter(
    (attachment) => !isImageMime(attachment.mime_type),
  );

  if (message.kind === "call") {
    const outcome = message.call_outcome ?? "missed";
    const video = Boolean(message.call_video);
    const answered = outcome === "answered";
    const seconds = Math.max(0, message.call_duration_seconds ?? 0);
    const duration = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
    let label: string;
    if (answered) {
      label = `${video ? "Video call" : "Voice call"} · ${duration}`;
    } else if (outcome === "declined") {
      label = isOwn ? "Call declined" : "Declined call";
    } else if (outcome === "canceled") {
      label = isOwn ? "Call canceled" : "Missed call";
    } else {
      label = isOwn ? "No answer" : "Missed call";
    }
    const Icon = !answered ? PhoneMissed : video ? Video : Phone;

    return (
      <div
        id={`message-${message.id}`}
        className={cn("flex w-full justify-center pt-3.5", highlighted && "rounded-2xl")}
      >
        <div
          className={cn(
            "inline-flex items-center gap-2 rounded-full border border-ink/[0.06] bg-card/90 px-3.5 py-1.5 text-[12px] font-medium text-ink/60 shadow-[0_2px_8px_-4px_rgba(23,20,47,0.12)]",
            !answered && outcome !== "missed" && "text-ink/50",
            highlighted && "ring-4 ring-brand/35 ring-offset-2 ring-offset-canvas",
          )}
        >
          <Icon size={13} className={answered ? "text-brand" : "text-ink/40"} />
          <span>{label}</span>
          <span className="text-ink/30">·</span>
          <span className="tabular-nums text-ink/35">{formatClock(message.created_at)}</span>
        </div>
      </div>
    );
  }

  function startEditing() {
    setDraft(message.body);
    setPickerOpen(false);
    setEditing(true);
  }

  async function saveEdit() {
    const next = draft.trim();
    if (!next) return;
    if (next === message.body) {
      setEditing(false);
      return;
    }
    setSavingEdit(true);
    const ok = await onEdit(message.id, next);
    setSavingEdit(false);
    if (ok) setEditing(false);
  }

  async function confirmDelete() {
    setDeleting(true);
    await onDelete(message);
    setDeleting(false);
    setConfirmingDelete(false);
  }

  const showActions = !isDeleted && !editing;
  const bubbleTone = isOwn
    ? "bubble-own text-white"
    : "border border-ink/[0.06] bg-card text-ink";
  const metaTone = isOwn ? "text-white/45" : "text-ink/35";

  return (
    <div
      id={`message-${message.id}`}
      className={cn("group flex w-full items-start gap-2.5 pt-3.5", isOwn && "justify-end")}
    >
      {!isOwn &&
        (showAvatar ? (
          <Avatar
            name={senderName}
            src={message.sender?.avatar_url}
            size="sm"
            className="mt-1"
          />
        ) : (
          <span className="size-8 shrink-0" aria-hidden="true" />
        ))}

      <div
        className={cn(
          "relative flex min-w-0 max-w-[min(86%,600px)] flex-col",
          isOwn ? "items-end" : "items-start",
        )}
      >
        {showSenderName && !isDeleted && (
          <p className="mb-1 ml-1 text-[11.5px] font-semibold text-ink/45">{senderName}</p>
        )}

        <div className="relative max-w-full">
          {showActions && (
            <div
              ref={pickerRef}
              className={cn(
                "absolute -top-4 z-20 flex items-center gap-0.5 rounded-full border border-ink/[0.08] bg-card p-1 shadow-[0_10px_24px_-14px_rgba(23,20,47,0.45)] transition-opacity max-md:opacity-100 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100",
                isOwn ? "right-2" : "left-2",
              )}
            >
              <ActionButton
                label="Add reaction"
                onClick={() => setPickerOpen((open) => !open)}
              >
                <SmilePlus size={14} />
              </ActionButton>
              <ActionButton label="Reply to message" onClick={() => onReply(message)}>
                <Reply size={14} />
              </ActionButton>
              {isOwn && (
                <>
                  <ActionButton label="Edit message" onClick={startEditing}>
                    <Pencil size={13} />
                  </ActionButton>
                  <ActionButton
                    label="Delete message"
                    danger
                    onClick={() => setConfirmingDelete(true)}
                  >
                    <Trash2 size={13} />
                  </ActionButton>
                </>
              )}

              {pickerOpen && (
                <div
                  className={cn(
                    "absolute top-9 z-30 grid w-[228px] grid-cols-6 gap-0.5 rounded-[22px] border border-ink/[0.08] bg-card p-1.5 shadow-[0_14px_34px_-16px_rgba(23,20,47,0.5)]",
                    isOwn ? "right-0" : "left-0",
                  )}
                  role="menu"
                  aria-label="Choose a reaction"
                >
                  {REACTION_EMOJIS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onReact(message.id, emoji);
                        setPickerOpen(false);
                      }}
                      className="grid size-8 place-items-center rounded-full text-[17px] transition hover:scale-110 hover:bg-ink/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30"
                      aria-label={`React with ${emoji}`}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <div
            className={cn(
              "relative max-w-full rounded-[22px] px-4 py-2.5 text-[14.5px] leading-relaxed shadow-[0_2px_8px_-4px_rgba(23,20,47,0.12)] transition-shadow",
              isOwn ? "rounded-br-md" : "rounded-bl-md",
              bubbleTone,
              highlighted && "ring-4 ring-brand/35 ring-offset-2 ring-offset-canvas",
            )}
          >
            {editing ? (
              <div className="w-[min(72vw,400px)]">
                <textarea
                  ref={editRef}
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Escape") {
                      setEditing(false);
                      setDraft(message.body);
                    }
                    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
                      event.preventDefault();
                      void saveEdit();
                    }
                  }}
                  rows={3}
                  maxLength={4000}
                  className="w-full resize-none rounded-xl border-0 bg-card p-3 text-sm leading-relaxed text-ink outline-none ring-0 placeholder:text-ink/35 focus:ring-2 focus:ring-brand/40"
                  aria-label="Edit message"
                />
                <div className="mt-2 flex items-center justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setEditing(false);
                      setDraft(message.body);
                    }}
                    disabled={savingEdit}
                    className="rounded-full px-3 py-1.5 text-xs font-semibold text-white/65 transition hover:bg-white/10 hover:text-white disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => void saveEdit()}
                    disabled={savingEdit || !draft.trim()}
                    className="rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-[#17142f] transition hover:bg-white/90 disabled:opacity-50"
                  >
                    {savingEdit ? "Saving…" : "Save"}
                  </button>
                </div>
              </div>
            ) : isDeleted ? (
              <>
                <p className={cn("text-[13.5px] italic", isOwn ? "text-white/55" : "text-ink/40")}>
                  This message was deleted
                </p>
                <div className={cn("mt-1 flex items-center justify-end gap-1 text-[10.5px]", metaTone)}>
                  <span>{formatClock(message.created_at)}</span>
                </div>
              </>
            ) : (
              <>
                {message.reply && (
                  <button
                    type="button"
                    onClick={() => onJumpToMessage(message.reply!.id)}
                    className={cn(
                      "mb-2 flex w-full items-start gap-2 rounded-xl border-l-2 px-2.5 py-1.5 text-left transition",
                      isOwn
                        ? "border-white/40 bg-white/[0.08] hover:bg-white/[0.12]"
                        : "border-brand/60 bg-brand/[0.06] hover:bg-brand/[0.1]",
                    )}
                    aria-label="Jump to replied message"
                  >
                    <span className="min-w-0 flex-1">
                      <span
                        className={cn(
                          "block text-[11px] font-semibold",
                          isOwn ? "text-white/80" : "text-brand-strong",
                        )}
                      >
                        {message.reply.sender?.display_name || "Someone"}
                      </span>
                      <span
                        className={cn(
                          "block truncate text-[12px]",
                          isOwn ? "text-white/55" : "text-ink/50",
                        )}
                      >
                        {message.reply.deleted_at
                          ? "Message deleted"
                          : message.reply.body || "Attachment"}
                      </span>
                    </span>
                  </button>
                )}

                {message.body && (
                  <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                    {renderLinkedText(message.body, isOwn)}
                  </p>
                )}

                {message.attachments.length > 0 && (
                  <div className={cn("space-y-1.5", message.body && "mt-2")}>
                    {imageAttachments.length > 0 && (
                      <div
                        className={cn(
                          "grid gap-1.5",
                          imageAttachments.length === 1 ? "grid-cols-1" : "grid-cols-2",
                        )}
                      >
                        {imageAttachments.map((attachment) => (
                          <AttachmentView
                            key={attachment.id}
                            attachment={attachment}
                            url={signedUrls[attachment.storage_path] ?? attachment.localUrl}
                            isOwn={isOwn}
                            onOpenImage={onOpenImage}
                          />
                        ))}
                      </div>
                    )}
                    {fileAttachments.length > 0 && (
                      <div className="space-y-1.5">
                        {fileAttachments.map((attachment) => (
                          <AttachmentView
                            key={attachment.id}
                            attachment={attachment}
                            url={signedUrls[attachment.storage_path] ?? attachment.localUrl}
                            isOwn={isOwn}
                            onOpenImage={onOpenImage}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <div className={cn("mt-1 flex items-center justify-end gap-1 text-[10.5px]", metaTone)}>
                  {message.edited_at && <span>edited</span>}
                  {message.pending ? (
                    <span className="inline-flex items-center gap-1">
                      <Clock3 size={11} /> Sending…
                    </span>
                  ) : (
                    <span>{formatClock(message.created_at)}</span>
                  )}
                </div>
              </>
            )}

            {confirmingDelete && isOwn && (
              <div className="mt-2 flex flex-wrap items-center justify-end gap-2 rounded-xl border border-white/10 bg-white/[0.08] px-3 py-2 text-[11.5px] text-white/75">
                <span>Delete this message for everyone?</span>
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(false)}
                  disabled={deleting}
                  className="rounded-full px-2.5 py-1 font-semibold text-white/65 transition hover:bg-white/10 hover:text-white disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void confirmDelete()}
                  disabled={deleting}
                  className="rounded-full bg-red-500 px-2.5 py-1 font-semibold text-white transition hover:bg-red-400 disabled:opacity-50"
                >
                  {deleting ? "Deleting…" : "Delete"}
                </button>
              </div>
            )}
          </div>
        </div>

        {reactions.length > 0 && (
          <div
            className={cn("mt-1.5 flex flex-wrap gap-1", isOwn ? "justify-end" : "justify-start")}
          >
            {reactions.map((reaction) => (
              <button
                key={reaction.emoji}
                type="button"
                onClick={() => onReact(message.id, reaction.emoji)}
                aria-label={`${reaction.reacted ? "Remove" : "Add"} ${reaction.emoji} reaction. ${reaction.count} ${reaction.count === 1 ? "person" : "people"}.`}
                aria-pressed={reaction.reacted}
                className={cn(
                  "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11.5px] font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30",
                  reaction.reacted
                    ? "border-brand/25 bg-brand/10 text-brand-strong"
                    : "border-ink/[0.07] bg-card/80 text-ink/55 hover:bg-card",
                )}
              >
                <span className="text-[13px] leading-none">{reaction.emoji}</span>
                <span>{reaction.count}</span>
              </button>
            ))}
          </div>
        )}

        {receipt && (
          <div
            className={cn(
              "mt-1 flex items-center gap-1 pr-1 text-[10.5px] font-medium",
              receipt.read ? "text-emerald-600" : "text-ink/35",
            )}
          >
            {receipt.pending ? (
              <Clock3 size={12} />
            ) : receipt.read ? (
              <CheckCheck size={13} />
            ) : (
              <Check size={12} />
            )}
            <span>{receipt.label}</span>
          </div>
        )}
      </div>
    </div>
  );
}
