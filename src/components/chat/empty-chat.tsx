import { ArrowRight, LockKeyhole, MessagesSquare, Sparkles } from "lucide-react";

export function EmptyChat({ onNewChat }: { onNewChat: () => void }) {
  return (
    <div className="chat-canvas relative flex h-full min-h-0 flex-1 flex-col items-center justify-center px-6 py-12 text-center">
      <div className="pointer-events-none absolute left-1/2 top-1/2 size-[420px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-brand/20 blur-[90px]" />

      <div className="relative">
        <div className="relative mx-auto grid size-24 place-items-center rounded-[32px] border border-card/70 bg-card/80 text-brand shadow-[0_24px_50px_-28px_rgba(23,20,47,0.45)] backdrop-blur">
          <MessagesSquare size={36} strokeWidth={1.7} />
          <span className="absolute -right-2 -top-2 grid size-9 place-items-center rounded-2xl bg-[linear-gradient(135deg,#ff7a59,#ffb199)] text-white shadow-lg">
            <Sparkles size={16} />
          </span>
        </div>
        <p className="mt-7 text-[11px] font-semibold uppercase tracking-[0.22em] text-brand">
          Your space to talk
        </p>
        <h2 className="mx-auto mt-3 max-w-[400px] font-display text-[40px] leading-[1.02] tracking-[-0.02em] text-ink sm:text-[46px]">
          Pick up where you left off.
        </h2>
        <p className="mx-auto mt-4 max-w-[380px] text-[14.5px] leading-relaxed text-ink/50">
          Choose a conversation from the list, or start a new one with someone you want to talk to.
        </p>
        <button
          type="button"
          onClick={onNewChat}
          className="group mt-7 inline-flex h-12 items-center gap-2 rounded-full bg-contrast px-5 text-sm font-semibold text-on-contrast shadow-[0_16px_30px_-18px_rgba(23,20,47,0.9)] transition hover:bg-contrast/90 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/25"
        >
          Start a new chat
          <ArrowRight size={16} className="transition group-hover:translate-x-0.5" />
        </button>
        <p className="mt-6 inline-flex items-center gap-1.5 text-xs text-ink/35">
          <LockKeyhole size={13} /> Only conversation members can read your messages.
        </p>
      </div>
    </div>
  );
}
