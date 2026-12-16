import Link from "next/link";
import { CloudOff } from "lucide-react";

import { Logo } from "@/components/ui/logo";

export const metadata = {
  title: "You are offline",
};

export default function OfflinePage() {
  return (
    <main className="grid min-h-dvh place-items-center bg-paper px-6">
      <div className="w-full max-w-sm rounded-[28px] border border-ink/[0.07] bg-surface p-8 text-center shadow-[0_30px_70px_-40px_rgba(23,20,47,0.4)]">
        <div className="flex justify-center">
          <Logo />
        </div>
        <span className="mx-auto mt-7 grid size-14 place-items-center rounded-2xl bg-card text-brand shadow-sm">
          <CloudOff size={24} />
        </span>
        <h1 className="mt-4 text-xl font-semibold tracking-[-0.025em] text-ink">
          You are offline
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-ink/55">
          Connectly needs a network connection to load your chats. Check your connection and
          try again.
        </p>
        <Link
          href="/chat"
          className="mt-6 inline-flex h-11 items-center justify-center rounded-2xl bg-contrast px-5 text-sm font-semibold text-on-contrast transition hover:bg-contrast/90"
        >
          Try again
        </Link>
      </div>
    </main>
  );
}
