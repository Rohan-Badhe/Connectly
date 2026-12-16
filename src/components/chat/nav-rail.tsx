"use client";

import { Loader2, LogOut, MessageCircle, Settings, SquarePen } from "lucide-react";

import { Avatar } from "@/components/ui/avatar";
import { LogoMark } from "@/components/ui/logo";
import type { Profile } from "@/lib/types";
import { cn } from "@/lib/utils";

export function NavRail({
  profile,
  onNewChat,
  onOpenProfile,
  onSignOut,
  signingOut,
}: {
  profile: Profile;
  onNewChat: () => void;
  onOpenProfile: () => void;
  onSignOut: () => void;
  signingOut: boolean;
}) {
  const railButton =
    "grid size-11 place-items-center rounded-2xl transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/20";

  return (
    <aside className="hidden w-[78px] shrink-0 flex-col items-center bg-rail py-5 text-white lg:flex">
      <span className="grid size-11 place-items-center rounded-2xl bg-white/[0.06]">
        <LogoMark />
      </span>

      <nav className="mt-8 flex flex-col items-center gap-2" aria-label="Workspace">
        <span
          className={cn(railButton, "bg-white/[0.12] text-white")}
          aria-label="Messages"
          aria-current="page"
        >
          <MessageCircle size={20} />
        </span>
        <button
          type="button"
          onClick={onNewChat}
          className={cn(railButton, "text-white/50 hover:bg-white/[0.08] hover:text-white")}
          aria-label="Start a new conversation"
          title="New conversation"
        >
          <SquarePen size={20} />
        </button>
      </nav>

      <div className="mt-auto flex flex-col items-center gap-2">
        <button
          type="button"
          onClick={onOpenProfile}
          className="rounded-full transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/25"
          aria-label="Edit your profile"
          title="Edit profile"
        >
          <Avatar
            name={profile.display_name}
            src={profile.avatar_url}
            size="md"
            online
            ringClass="ring-white/15"
          />
        </button>
        <button
          type="button"
          onClick={onOpenProfile}
          className={cn(railButton, "text-white/45 hover:bg-white/[0.08] hover:text-white")}
          aria-label="Profile settings"
          title="Profile settings"
        >
          <Settings size={19} />
        </button>
        <button
          type="button"
          onClick={onSignOut}
          disabled={signingOut}
          className={cn(railButton, "text-white/45 hover:bg-white/[0.08] hover:text-white")}
          aria-label="Sign out"
          title="Sign out"
        >
          {signingOut ? <Loader2 size={19} className="animate-spin" /> : <LogOut size={19} />}
        </button>
      </div>
    </aside>
  );
}
