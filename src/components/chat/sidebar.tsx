"use client";

import { Loader2, MessageSquarePlus, Search, SquarePen, X } from "lucide-react";

import { Avatar, GroupAvatar } from "@/components/ui/avatar";
import { Logo } from "@/components/ui/logo";
import type { Conversation, Profile } from "@/lib/types";
import {
  cn,
  conversationTitle,
  formatListTime,
  messagePreviewText,
  otherMember,
} from "@/lib/utils";

export type ConnectionState = "connecting" | "connected" | "disconnected";

export function Sidebar({
  currentUser,
  conversations,
  loading,
  activeId,
  onlineIds,
  search,
  onSearchChange,
  onSelect,
  onNewChat,
  onOpenProfile,
  connectionState,
}: {
  currentUser: Profile;
  conversations: Conversation[];
  loading: boolean;
  activeId: string | null;
  onlineIds: Set<string>;
  search: string;
  onSearchChange: (value: string) => void;
  onSelect: (conversationId: string) => void;
  onNewChat: () => void;
  onOpenProfile: () => void;
  connectionState: ConnectionState;
}) {
  const query = search.trim().toLowerCase();
  const filtered = query
    ? conversations.filter((conversation) => {
        const title = conversationTitle(conversation, currentUser.id).toLowerCase();
        return (
          title.includes(query) ||
          conversation.members.some(
            (member) =>
              member.profile.display_name.toLowerCase().includes(query) ||
              member.profile.username.toLowerCase().includes(query),
          )
        );
      })
    : conversations;

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-[#fbf9f5]">
      <div className="flex items-center justify-between gap-3 px-5 pb-4 pt-5">
        <div className="min-w-0">
          <div className="lg:hidden">
            <Logo />
          </div>
          <div className="hidden lg:block">
            <h1 className="text-[22px] font-semibold tracking-[-0.035em] text-ink">Messages</h1>
            <p className="mt-0.5 text-[12.5px] text-ink/45">Your conversations, all in one place</p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onOpenProfile}
            className="rounded-full transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/20 lg:hidden"
            aria-label="Edit your profile"
          >
            <Avatar name={currentUser.display_name} src={currentUser.avatar_url} size="sm" online />
          </button>
          <button
            type="button"
            onClick={onNewChat}
            className="grid size-10 place-items-center rounded-2xl bg-contrast text-on-contrast shadow-[0_10px_22px_-12px_rgba(23,20,47,0.8)] transition hover:bg-contrast/90 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/25"
            aria-label="Start a new conversation"
            title="New conversation"
          >
            <SquarePen size={17} />
          </button>
        </div>
      </div>

      <div className="px-4">
        <div className="relative">
          <Search
            size={16}
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink/35"
          />
          <input
            type="search"
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Search conversations"
            aria-label="Search conversations"
            className="h-11 w-full rounded-2xl border border-ink/[0.07] bg-card pl-10 pr-9 text-sm text-ink outline-none transition placeholder:text-ink/35 focus:border-brand/50 focus:ring-4 focus:ring-brand/10"
          />
          {search && (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              className="absolute right-2.5 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-full text-ink/35 transition hover:bg-ink/[0.06] hover:text-ink"
              aria-label="Clear search"
            >
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      {connectionState !== "connected" && (
        <div className="mx-4 mt-3 flex items-center gap-2 rounded-xl border border-amber-200/70 bg-amber-50 px-3 py-2 text-[12px] font-medium text-amber-800">
          <Loader2 size={13} className="animate-spin" />
          {connectionState === "connecting" ? "Connecting to live updates…" : "Reconnecting to live updates…"}
        </div>
      )}

      <div className="mt-3 min-h-0 flex-1 overflow-y-auto px-3 pb-4 thin-scrollbar">
        {loading ? (
          <div className="space-y-2 px-1 pt-1" aria-label="Loading conversations">
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={index} className="flex items-center gap-3 rounded-[20px] p-3">
                <div className="size-12 shrink-0 rounded-full skeleton-shimmer" />
                <div className="flex-1 space-y-2">
                  <div className="h-3 w-2/5 rounded-full skeleton-shimmer" />
                  <div className="h-2.5 w-4/5 rounded-full skeleton-shimmer" />
                </div>
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center px-6 py-14 text-center">
            <span className="grid size-14 place-items-center rounded-2xl bg-card text-ink/35 shadow-sm">
              {query ? <Search size={22} /> : <MessageSquarePlus size={23} />}
            </span>
            <p className="mt-4 text-sm font-semibold text-ink">
              {query ? "No chats match your search" : "No conversations yet"}
            </p>
            <p className="mt-1.5 max-w-[220px] text-[13px] leading-relaxed text-ink/45">
              {query
                ? "Try a different name or clear the search."
                : "Find someone in the directory and send the first message."}
            </p>
            {query ? (
              <button
                type="button"
                onClick={() => onSearchChange("")}
                className="mt-4 text-[13px] font-semibold text-brand underline decoration-brand/30 underline-offset-4"
              >
                Clear search
              </button>
            ) : (
              <button
                type="button"
                onClick={onNewChat}
                className="mt-5 inline-flex h-10 items-center gap-2 rounded-full bg-contrast px-4 text-[13px] font-semibold text-on-contrast transition hover:bg-contrast/90"
              >
                <SquarePen size={14} /> Start a chat
              </button>
            )}
          </div>
        ) : (
          <ul className="space-y-1" aria-label="Conversations">
            {filtered.map((conversation) => {
              const active = conversation.id === activeId;
              const title = conversationTitle(conversation, currentUser.id);
              const preview = messagePreviewText(conversation, currentUser.id);
              const other = otherMember(conversation, currentUser.id);
              const unread = active ? 0 : conversation.unreadCount;
              const time = conversation.lastMessage?.createdAt ?? conversation.updatedAt;

              return (
                <li key={conversation.id}>
                  <button
                    type="button"
                    onClick={() => onSelect(conversation.id)}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "group flex w-full items-center gap-3 rounded-[20px] px-3 py-2.5 text-left transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/20",
                      active
                        ? "bg-contrast text-on-contrast shadow-[0_16px_30px_-20px_rgba(23,20,47,0.9)]"
                        : "hover:bg-card",
                    )}
                  >
                    {conversation.kind === "group" ? (
                      <GroupAvatar name={title} size="lg" />
                    ) : (
                      <Avatar
                        name={title}
                        src={other?.profile.avatar_url}
                        size="lg"
                        online={other ? onlineIds.has(other.user_id) : undefined}
                      />
                    )}

                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-2">
                        <span
                          className={cn(
                            "truncate text-[14px] tracking-[-0.01em]",
                            active ? "font-semibold text-on-contrast" : "font-semibold text-ink",
                          )}
                        >
                          {title}
                        </span>
                        <span
                          className={cn(
                            "shrink-0 text-[10.5px] font-medium",
                            active ? "text-on-contrast/55" : "text-ink/35",
                          )}
                        >
                          {formatListTime(time)}
                        </span>
                      </span>
                      <span className="mt-0.5 flex items-center justify-between gap-2">
                        <span
                          className={cn(
                            "truncate text-[12.5px]",
                            active
                              ? "text-on-contrast/65"
                              : unread > 0
                                ? "font-medium text-ink/75"
                                : "text-ink/45",
                          )}
                        >
                          {preview}
                        </span>
                        {unread > 0 && (
                          <span
                            className={cn(
                              "grid h-5 min-w-5 shrink-0 place-items-center rounded-full px-1.5 text-[10px] font-bold",
                              active ? "bg-on-contrast text-contrast" : "bg-brand text-white",
                            )}
                            aria-label={`${unread} unread ${unread === 1 ? "message" : "messages"}`}
                          >
                            {unread > 99 ? "99+" : unread}
                          </span>
                        )}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
