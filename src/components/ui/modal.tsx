"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

import { cn } from "@/lib/utils";

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  size = "md",
  bodyClassName,
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  description?: string;
  children: ReactNode;
  size?: "sm" | "md" | "lg";
  bodyClassName?: string;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const sizes = {
    sm: "max-w-md",
    md: "max-w-lg",
    lg: "max-w-2xl",
  };

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current) onClose();
      }}
      aria-labelledby={title ? titleId : undefined}
      className={cn(
        "m-auto w-[calc(100%-2rem)] overflow-visible rounded-[28px] bg-surface p-0 text-ink shadow-[0_32px_80px_-24px_rgba(23,20,47,0.55)] open:animate-pop",
        sizes[size],
      )}
    >
      {open && (
        <div
          className="flex max-h-[min(86dvh,780px)] flex-col overflow-hidden rounded-[28px]"
          onClick={(event) => event.stopPropagation()}
        >
          <div className="flex items-start justify-between gap-4 px-6 pb-2 pt-6">
            <div className="min-w-0">
              {title && (
                <h2 id={titleId} className="text-xl font-semibold tracking-[-0.025em] text-ink">
                  {title}
                </h2>
              )}
              {description && <p className="mt-1 text-sm leading-relaxed text-ink/55">{description}</p>}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="-mr-1 -mt-1 grid size-9 shrink-0 place-items-center rounded-full text-ink/45 transition hover:bg-ink/[0.06] hover:text-ink focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/20"
              aria-label="Close dialog"
            >
              <X size={18} />
            </button>
          </div>
          <div className={cn("min-h-0 flex-1 overflow-y-auto px-6 pb-6 pt-3 thin-scrollbar", bodyClassName)}>
            {children}
          </div>
        </div>
      )}
    </dialog>
  );
}
