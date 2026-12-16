"use client";

import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { FileText, Loader2, Paperclip, Send, X } from "lucide-react";
import { toast } from "sonner";

import {
  ATTACHMENT_ACCEPT,
  ATTACHMENT_MIME_TYPES,
  MAX_FILES_PER_MESSAGE,
  MAX_FILE_BYTES,
  MAX_MESSAGE_LENGTH,
} from "@/lib/constants";
import type { Message } from "@/lib/types";
import { cn, formatFileSize, isImageMime } from "@/lib/utils";

export type PendingFile = {
  id: string;
  file: File;
  previewUrl?: string;
};

export type ComposerPayload = {
  body: string;
  files: PendingFile[];
  replyToId: string | null;
};

export function MessageComposer({
  replyingTo,
  onCancelReply,
  onSend,
  onTyping,
  disabled = false,
}: {
  replyingTo: Message | null;
  onCancelReply: () => void;
  onSend: (payload: ComposerPayload) => Promise<boolean>;
  onTyping: (typing: boolean) => void;
  disabled?: boolean;
}) {
  const [body, setBody] = useState("");
  const [files, setFiles] = useState<PendingFile[]>([]);
  const [sending, setSending] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const filesRef = useRef<PendingFile[]>([]);

  useEffect(() => {
    return () => {
      filesRef.current.forEach((item) => {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      });
    };
  }, []);

  useEffect(() => {
    if (replyingTo) textareaRef.current?.focus();
  }, [replyingTo]);

  function replaceFiles(next: PendingFile[]) {
    filesRef.current = next;
    setFiles(next);
  }

  function resizeTextarea(element: HTMLTextAreaElement | null) {
    if (!element) return;
    element.style.height = "auto";
    element.style.height = `${Math.min(element.scrollHeight, 144)}px`;
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const incoming = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (incoming.length === 0) return;

    const next = [...filesRef.current];
    for (const file of incoming) {
      if (next.length >= MAX_FILES_PER_MESSAGE) {
        toast.error(`You can attach up to ${MAX_FILES_PER_MESSAGE} files per message.`);
        break;
      }
      if (!(ATTACHMENT_MIME_TYPES as readonly string[]).includes(file.type)) {
        toast.error(`${file.name} has a file type that is not supported.`);
        continue;
      }
      if (file.size === 0) {
        toast.error(`${file.name} is empty.`);
        continue;
      }
      if (file.size > MAX_FILE_BYTES) {
        toast.error(`${file.name} is larger than 10 MB.`);
        continue;
      }
      next.push({
        id: crypto.randomUUID(),
        file,
        previewUrl: isImageMime(file.type) ? URL.createObjectURL(file) : undefined,
      });
    }

    replaceFiles(next);
  }

  function removeFile(id: string) {
    const target = filesRef.current.find((item) => item.id === id);
    if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
    replaceFiles(filesRef.current.filter((item) => item.id !== id));
  }

  function handleBodyChange(value: string) {
    setBody(value);
    resizeTextarea(textareaRef.current);
    onTyping(Boolean(value.trim()));
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending || disabled) return;

    const trimmed = body.trim();
    const outboundFiles = [...filesRef.current];
    if (!trimmed && outboundFiles.length === 0) return;

    setSending(true);
    onTyping(false);

    try {
      const sent = await onSend({
        body: trimmed,
        files: outboundFiles,
        replyToId: replyingTo?.id ?? null,
      });

      if (sent) {
        const oldFiles = filesRef.current;
        replaceFiles([]);
        oldFiles.forEach((item) => {
          if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
        });
        setBody("");
        if (textareaRef.current) {
          textareaRef.current.style.height = "auto";
          textareaRef.current.focus();
        }
        onCancelReply();
      }
    } catch {
      toast.error("Message was not sent. Check your connection and try again.");
    } finally {
      setSending(false);
    }
  }

  const canSend = !sending && !disabled && (body.trim().length > 0 || files.length > 0);

  return (
    <div className="shrink-0 border-t border-ink/[0.06] bg-surface/95 px-3 pb-3 pt-3 backdrop-blur sm:px-5 sm:pb-4">
      <form
        onSubmit={handleSubmit}
        className="rounded-[26px] border border-ink/[0.09] bg-card p-2 shadow-[0_10px_30px_-22px_rgba(23,20,47,0.45)] transition focus-within:border-brand/40 focus-within:ring-4 focus-within:ring-brand/10"
      >
        {replyingTo && (
          <div className="mb-2 flex items-center gap-2.5 rounded-2xl bg-paper/80 px-3 py-2">
            <span className="h-8 w-1 shrink-0 rounded-full bg-brand" />
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-semibold text-brand">
                Replying to {replyingTo.sender?.display_name ?? "message"}
              </p>
              <p className="truncate text-xs text-ink/50">
                {replyingTo.deleted_at
                  ? "Message deleted"
                  : replyingTo.body || "Attachment"}
              </p>
            </div>
            <button
              type="button"
              onClick={onCancelReply}
              className="grid size-7 shrink-0 place-items-center rounded-full text-ink/40 transition hover:bg-ink/[0.06] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30"
              aria-label="Cancel reply"
            >
              <X size={15} />
            </button>
          </div>
        )}

        {files.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-2 px-1 pt-1">
            {files.map((item) => (
              <div
                key={item.id}
                className="relative flex items-center gap-2 rounded-2xl border border-ink/[0.07] bg-paper/70 p-1.5 pr-3"
              >
                {item.previewUrl ? (
                  <img
                    src={item.previewUrl}
                    alt={item.file.name}
                    className="size-12 rounded-xl object-cover"
                  />
                ) : (
                  <span className="grid size-12 place-items-center rounded-xl bg-card text-brand">
                    <FileText size={18} />
                  </span>
                )}
                <div className="max-w-[120px]">
                  <p className="truncate text-[12px] font-medium text-ink">{item.file.name}</p>
                  <p className="text-[10.5px] text-ink/40">{formatFileSize(item.file.size)}</p>
                </div>
                <button
                  type="button"
                  onClick={() => removeFile(item.id)}
                  className="absolute -right-1.5 -top-1.5 grid size-5 place-items-center rounded-full bg-contrast text-on-contrast shadow transition hover:bg-contrast/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
                  aria-label={`Remove ${item.file.name}`}
                >
                  <X size={11} strokeWidth={2.5} />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="flex items-end gap-1.5">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept={ATTACHMENT_ACCEPT}
            onChange={handleFileChange}
            className="hidden"
            aria-label="Attach files"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={sending || disabled || files.length >= MAX_FILES_PER_MESSAGE}
            className="grid size-10 shrink-0 place-items-center rounded-full text-ink/40 transition hover:bg-paper hover:text-ink focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/20 disabled:cursor-not-allowed disabled:opacity-35"
            aria-label="Attach files"
            title="Attach photos or files (up to 4, 10 MB each)"
          >
            <Paperclip size={19} />
          </button>

          <textarea
            ref={textareaRef}
            value={body}
            onChange={(event) => handleBodyChange(event.target.value)}
            onKeyDown={handleKeyDown}
            rows={1}
            maxLength={MAX_MESSAGE_LENGTH}
            placeholder="Write a message…"
            aria-label="Message"
            className="min-h-[42px] max-h-[144px] flex-1 resize-none bg-transparent px-1.5 py-2.5 text-[15px] leading-relaxed text-ink outline-none placeholder:text-ink/35"
            disabled={sending || disabled}
          />

          <button
            type="submit"
            disabled={!canSend}
            className={cn(
              "grid size-10 shrink-0 place-items-center rounded-full transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/25",
              canSend
                ? "bg-contrast text-on-contrast shadow-[0_10px_22px_-12px_rgba(23,20,47,0.9)] hover:bg-contrast/90 active:scale-95"
                : "bg-ink/[0.07] text-ink/25",
            )}
            aria-label="Send message"
          >
            {sending ? (
              <Loader2 size={17} className="animate-spin" />
            ) : (
              <Send size={17} />
            )}
          </button>
        </div>
      </form>

      <p className="mt-2 hidden text-center text-[11px] text-ink/35 sm:block">
        Enter to send · Shift + Enter for a new line · Up to 4 files, 10 MB each
      </p>
    </div>
  );
}
