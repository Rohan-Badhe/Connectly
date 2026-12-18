"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Loader2, LogOut, Search, UserPlus, UsersRound } from "lucide-react";
import { toast } from "sonner";

import { FormAlert } from "@/components/auth/form-alert";
import { Avatar, GroupAvatar } from "@/components/ui/avatar";
import { Modal } from "@/components/ui/modal";
import { inputClass } from "@/components/ui/styles";
import {
  addConversationMembers,
  errorMessage,
  leaveConversation,
  searchProfiles,
} from "@/lib/data";
import type { Conversation, ConversationMember, Profile } from "@/lib/types";
import { cn } from "@/lib/utils";

export function GroupDetailsModal({
  conversation,
  members,
  currentUserId,
  onlineIds,
  onClose,
  onRefresh,
  onLeft,
}: {
  conversation: Conversation;
  members: ConversationMember[];
  currentUserId: string;
  onlineIds: Set<string>;
  onClose: () => void;
  onRefresh: () => Promise<void>;
  onLeft: () => void;
}) {
  const [results, setResults] = useState<Profile[]>([]);
  const [searching, setSearching] = useState(false);
  const [searched, setSearched] = useState(false);
  const [query, setQuery] = useState("");
  const [selectedPeople, setSelectedPeople] = useState<Profile[]>([]);
  const [adding, setAdding] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const memberIds = useMemo(() => new Set(members.map((member) => member.user_id)), [members]);
  const term = query.trim().replace(/^@+/, "");
  const selectedIds = selectedPeople.map((person) => person.id);

  const candidates = useMemo(
    () => results.filter((person) => !memberIds.has(person.id)),
    [results, memberIds],
  );

  // Search by username on the server after a short pause in typing.
  useEffect(() => {
    let cancelled = false;

    if (term.length < 3) {
      const reset = window.setTimeout(() => {
        setResults([]);
        setSearching(false);
        setSearched(false);
      }, 0);
      return () => window.clearTimeout(reset);
    }

    const timer = window.setTimeout(() => {
      setSearching(true);
      searchProfiles(term)
        .then((list) => {
          if (cancelled) return;
          setResults(list);
          setSearched(true);
        })
        .catch((caught) => {
          if (cancelled) return;
          setResults([]);
          setSearched(false);
          setError(errorMessage(caught, "Could not search people. Please try again."));
        })
        .finally(() => {
          if (!cancelled) setSearching(false);
        });
    }, 250);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [term]);

  function toggle(person: Profile) {
    setSelectedPeople((current) =>
      current.some((item) => item.id === person.id)
        ? current.filter((item) => item.id !== person.id)
        : [...current, person],
    );
  }

  async function addSelected() {
    if (selectedIds.length === 0 || adding) return;
    setAdding(true);
    setError(null);
    try {
      await addConversationMembers(conversation.id, selectedIds);
      await onRefresh();
      toast.success(selectedIds.length === 1 ? "Person added to the group" : "People added to the group");
      setSelectedPeople([]);
      setQuery("");
    } catch (caught) {
      setError(errorMessage(caught, "Could not add those people."));
    } finally {
      setAdding(false);
    }
  }

  async function leaveGroup() {
    if (leaving) return;
    setLeaving(true);
    setError(null);
    try {
      await leaveConversation(conversation.id);
      toast.success("You left the group");
      onLeft();
    } catch (caught) {
      setError(errorMessage(caught, "Could not leave the group."));
      setLeaving(false);
      setConfirmLeave(false);
    }
  }

  const sortedMembers = useMemo(
    () =>
      [...members].sort((a, b) => {
        if (a.user_id === currentUserId) return -1;
        if (b.user_id === currentUserId) return 1;
        if (a.role === "owner" && b.role !== "owner") return -1;
        if (b.role === "owner" && a.role !== "owner") return 1;
        return a.profile.display_name.localeCompare(b.profile.display_name);
      }),
    [members, currentUserId],
  );

  return (
    <Modal
      open
      onClose={() => {
        if (!adding && !leaving) onClose();
      }}
      title="Group details"
      description="See who is here, add more people, or leave the conversation."
      size="md"
    >
      <div className="space-y-6">
        {error && <FormAlert>{error}</FormAlert>}

        <div className="flex items-center gap-4 rounded-[24px] border border-ink/[0.07] bg-paper/60 p-4">
          <GroupAvatar name={conversation.title} size="xl" />
          <div className="min-w-0">
            <h3 className="truncate text-lg font-semibold tracking-[-0.02em] text-ink">
              {conversation.title}
            </h3>
            <p className="mt-0.5 text-sm text-ink/45">
              {members.length} {members.length === 1 ? "member" : "members"} ·{" "}
              {members.filter((member) => onlineIds.has(member.user_id)).length} online
            </p>
          </div>
        </div>

        <section>
          <h4 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-ink/40">
            Members · {members.length}
          </h4>
          <ul className="mt-2.5 max-h-[220px] space-y-1 overflow-y-auto thin-scrollbar">
            {sortedMembers.map((member) => (
              <li key={member.user_id} className="flex items-center gap-3 rounded-2xl px-2 py-2">
                <Avatar
                  name={member.profile.display_name}
                  src={member.profile.avatar_url}
                  size="sm"
                  online={onlineIds.has(member.user_id)}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-ink">
                    {member.profile.display_name}
                    {member.user_id === currentUserId && (
                      <span className="ml-1.5 text-xs font-normal text-ink/40">(you)</span>
                    )}
                  </p>
                  <p className="truncate text-xs text-ink/40">@{member.profile.username}</p>
                </div>
                {member.role === "owner" && (
                  <span className="shrink-0 rounded-full bg-brand/10 px-2.5 py-1 text-[10.5px] font-semibold text-brand-strong">
                    Host
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>

        <section className="border-t border-ink/[0.06] pt-5">
          <h4 className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-ink/40">
            <UserPlus size={13} /> Add people
          </h4>

          <div className="relative mt-2.5">
            <Search
              size={15}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink/35"
            />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search by @username"
              aria-label="Search people by username to add"
              className={`${inputClass} h-11 pl-10 text-sm`}
            />
          </div>
          <p className="mt-2 text-[11.5px] leading-relaxed text-ink/45">
            Type at least 3 letters of a @username. There is no public list of users.
          </p>

          {selectedPeople.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {selectedPeople.map((person) => (
                <button
                  key={person.id}
                  type="button"
                  onClick={() => toggle(person)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-brand/10 py-1 pl-2.5 pr-2 text-xs font-semibold text-brand-strong transition hover:bg-brand/15"
                  aria-label={`Remove ${person.display_name}`}
                >
                  {person.display_name} <span className="text-base leading-none">×</span>
                </button>
              ))}
            </div>
          )}

          <div className="mt-2 max-h-[190px] overflow-y-auto thin-scrollbar">
            {searching && candidates.length === 0 ? (
              <div className="space-y-2 py-2" aria-label="Searching people">
                {Array.from({ length: 2 }).map((_, index) => (
                  <div key={index} className="flex items-center gap-3 p-2">
                    <div className="size-8 rounded-full skeleton-shimmer" />
                    <div className="h-3 w-1/3 rounded-full skeleton-shimmer" />
                  </div>
                ))}
              </div>
            ) : term.length < 3 ? (
              <p className="px-2 py-5 text-center text-[13px] leading-relaxed text-ink/45">
                Find someone by their @username to add them to this group.
              </p>
            ) : searched && candidates.length === 0 ? (
              <p className="px-2 py-5 text-center text-[13px] leading-relaxed text-ink/45">
                No one new matches that username.
              </p>
            ) : candidates.length === 0 ? null : (
              <ul className="space-y-0.5 py-1">
                {candidates.map((person) => {
                  const selected = selectedIds.includes(person.id);
                  return (
                    <li key={person.id}>
                      <button
                        type="button"
                        onClick={() => toggle(person)}
                        aria-pressed={selected}
                        className={cn(
                          "flex w-full items-center gap-3 rounded-2xl px-2 py-2 text-left transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/20",
                          selected ? "bg-brand/[0.07]" : "hover:bg-paper/80",
                        )}
                      >
                        <Avatar
                          name={person.display_name}
                          src={person.avatar_url}
                          size="sm"
                          online={onlineIds.has(person.id)}
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-ink">
                            {person.display_name}
                          </span>
                          <span className="block truncate text-xs text-ink/40">
                            @{person.username}
                          </span>
                        </span>
                        <span
                          className={cn(
                            "grid size-6 shrink-0 place-items-center rounded-lg border transition",
                            selected
                              ? "border-brand bg-brand text-white"
                              : "border-ink/15 bg-card text-transparent",
                          )}
                          aria-hidden="true"
                        >
                          <Check size={14} strokeWidth={2.6} />
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <button
            type="button"
            onClick={() => void addSelected()}
            disabled={adding || selectedIds.length === 0}
            className="mt-3 inline-flex h-11 w-full items-center justify-center gap-2 rounded-2xl bg-contrast px-4 text-sm font-semibold text-on-contrast transition hover:bg-contrast/90 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/25 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {adding ? <Loader2 size={16} className="animate-spin" /> : <UserPlus size={16} />}
            {adding
              ? "Adding…"
              : `Add to group${selectedIds.length > 0 ? ` · ${selectedIds.length}` : ""}`}
          </button>
        </section>

        <section className="border-t border-ink/[0.06] pt-5">
          {!confirmLeave ? (
            <button
              type="button"
              onClick={() => setConfirmLeave(true)}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 text-sm font-semibold text-red-600 transition hover:bg-red-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-red-200"
            >
              <LogOut size={16} /> Leave group
            </button>
          ) : (
            <div className="rounded-2xl border border-red-200 bg-red-50 p-4">
              <div className="flex items-start gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-card text-red-500">
                  <UsersRound size={17} />
                </span>
                <div>
                  <p className="text-sm font-semibold text-red-800">Leave {conversation.title}?</p>
                  <p className="mt-1 text-[13px] leading-relaxed text-red-700/75">
                    You will stop receiving new messages. If you are the host, another member
                    becomes the host.
                  </p>
                </div>
              </div>
              <div className="mt-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmLeave(false)}
                  disabled={leaving}
                  className="inline-flex h-9 items-center rounded-xl bg-card px-3.5 text-xs font-semibold text-ink/65 ring-1 ring-ink/[0.08] transition hover:text-ink disabled:opacity-50"
                >
                  Stay in group
                </button>
                <button
                  type="button"
                  onClick={() => void leaveGroup()}
                  disabled={leaving}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-red-600 px-3.5 text-xs font-semibold text-white transition hover:bg-red-700 disabled:opacity-50"
                >
                  {leaving && <Loader2 size={13} className="animate-spin" />}
                  {leaving ? "Leaving…" : "Leave conversation"}
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </Modal>
  );
}
