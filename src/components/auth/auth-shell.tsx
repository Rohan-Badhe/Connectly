import Link from "next/link";
import type { ReactNode } from "react";
import { CheckCheck, LockKeyhole, Sparkles } from "lucide-react";

import { Logo } from "@/components/ui/logo";

export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <main className="min-h-dvh bg-paper p-2.5 pt-[max(0.625rem,env(safe-area-inset-top))] pb-[max(0.625rem,env(safe-area-inset-bottom))] pl-[max(0.625rem,env(safe-area-inset-left))] pr-[max(0.625rem,env(safe-area-inset-right))] sm:p-4 lg:p-5">
      <div className="mx-auto grid min-h-[calc(100dvh-1.25rem)] max-w-[1280px] overflow-hidden rounded-[28px] border border-ink/[0.06] bg-surface shadow-[0_30px_80px_-40px_rgba(23,20,47,0.35)] sm:rounded-[34px] lg:grid-cols-[1.02fr_0.98fr]">
        <aside className="relative hidden overflow-hidden bg-rail p-11 text-white lg:flex lg:flex-col xl:p-14">
          <div className="pointer-events-none absolute -left-24 top-24 size-[420px] rounded-full bg-[#6c5ce7]/35 blur-[110px]" />
          <div className="pointer-events-none absolute -bottom-24 -right-16 size-[380px] rounded-full bg-[#ff7a59]/25 blur-[110px]" />
          <div
            className="pointer-events-none absolute inset-0 opacity-[0.07]"
            style={{
              backgroundImage: "radial-gradient(#fff 1px, transparent 1px)",
              backgroundSize: "24px 24px",
            }}
          />

          <div className="relative">
            <Link href="/" className="inline-flex" aria-label="Connectly home">
              <Logo tone="light" />
            </Link>
          </div>

          <div className="relative my-auto py-12">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.07] px-3 py-1.5 text-xs font-medium text-white/75">
              <Sparkles size={13} className="text-[#ffb39f]" /> Conversations, without the clutter
            </span>
            <h2 className="mt-6 max-w-[470px] font-display text-[52px] leading-[1.02] tracking-[-0.02em] text-white xl:text-[62px]">
              The people you love are only a message away.
            </h2>
            <p className="mt-5 max-w-[400px] text-[15px] leading-relaxed text-white/55">
              Direct chats, group plans, photos, and quick reactions. Everything arrives the
              instant you press send.
            </p>

            <div className="relative mt-10 max-w-[410px]">
              <div className="animate-float rounded-[24px] rounded-bl-md border border-white/10 bg-white/[0.08] p-4 backdrop-blur-md">
                <div className="flex items-center gap-3">
                  <span className="grid size-9 place-items-center rounded-full bg-gradient-to-br from-[#ff7a59] to-[#ffb199] text-xs font-semibold">
                    M
                  </span>
                  <div>
                    <p className="text-sm font-medium">Maya</p>
                    <p className="text-[11px] text-emerald-300">Online now</p>
                  </div>
                </div>
                <p className="mt-3 text-[15px] leading-relaxed text-white/90">
                  Weekend trip is booked! Who is bringing snacks?
                </p>
              </div>

              <div className="ml-auto mt-3 w-[88%] animate-float-slow rounded-[24px] rounded-br-md bg-[linear-gradient(135deg,#7666ff,#5a49e8)] p-4 shadow-[0_20px_44px_-22px_rgba(108,92,231,0.9)]">
                <p className="text-[15px] leading-relaxed text-white">Me. Obviously. 🥨</p>
                <div className="mt-2 flex items-center justify-end gap-1 text-[11px] text-white/65">
                  10:42 AM <CheckCheck size={14} className="text-emerald-300" />
                </div>
              </div>

              <div className="mt-3 inline-flex items-center gap-2 rounded-full border border-white/10 bg-rail/70 px-3 py-2 text-xs text-white/65 backdrop-blur">
                <span className="flex gap-1">
                  <span className="size-1.5 animate-bounce-dot rounded-full bg-white/80" />
                  <span className="size-1.5 animate-bounce-dot rounded-full bg-white/80 [animation-delay:150ms]" />
                  <span className="size-1.5 animate-bounce-dot rounded-full bg-white/80 [animation-delay:300ms]" />
                </span>
                Maya is typing
              </div>
            </div>
          </div>

          <div className="relative flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-white/45">
            <span className="inline-flex items-center gap-2">
              <LockKeyhole size={14} /> Private by default
            </span>
            <span>Realtime messages</span>
            <span>Free to start</span>
          </div>
        </aside>

        <section className="flex min-w-0 flex-col px-6 py-7 sm:px-12 sm:py-10 xl:px-20">
          <div className="flex items-center justify-between lg:hidden">
            <Link href="/" className="inline-flex" aria-label="Connectly home">
              <Logo />
            </Link>
            <Link
              href="/"
              className="text-sm font-medium text-ink/55 transition hover:text-ink"
            >
              Home
            </Link>
          </div>
          <div className="mx-auto flex w-full max-w-[430px] flex-1 flex-col justify-center py-10">
            {children}
          </div>
        </section>
      </div>
    </main>
  );
}
