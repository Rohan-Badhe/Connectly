"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Loader2, Search, UserRound, UsersRound } from "lucide-react";
import { toast } from "sonner";

import { FormAlert } from "@/components/auth/form-alert";
import { Avatar } from "@/components/ui/avatar";
import { Modal } from "@/components/ui/modal";
import { fieldLabelClass, inputClass, primaryButtonClass } from "@/components/ui/styles";
import { createDirectConversation, createGroupConversation, errorMessage, searchProfiles } from "@/lib/data";
import type { Profile } from "@/lib/types";
import { cn } from "@/lib/utils";

export function NewChatModal({
  currentUser,
  onlineIds,
  onClose,
  onCreated,
}: {
  currentUser: Profile;
  onlineIds: Set<string>;
  onClose: () => void;
  onCreated: (conversationId: string) => void | Promise<void>;
}) {
  const [mode, setMode] = useState<"direct" | "group">("direct");
  const [results, setResults] = useState<Profile[]>([]);
  const [searching, setSearching] = useState(false);
  const [searched, setSearched] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [groupTitle, setGroupTitle] = useState("");
  const [selectedPeople, setSelectedPeople] = useState<Profile[]>([]);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const term = query.trim().replace(/^@+/, "");
  const selectedIds = selectedPeople.map((person) => person.id);

  // Find people by username on the server after a short pause in typing.
  // There is no public user list: an empty query returns nothing.
  useEffect(() => {
    let cancelled = false;

    if (term.length < 3) {
      const reset = window.setTimeout(() => {
        setResults([]);
        setSearching(false);
        setSearched(false);
        setSearchError(null);
      }, 0);
      return () => window.clearTimeout(reset);
    }

    const timer = window.setTimeout(() => {
      setSearching(true);
      setSearchError(null);
      searchProfiles(term)
        .then((list) => {
          if (cancelled) return;
          setResults(list.filter((person) => person.id !== currentUser.id));
          setSearched(true);
        })
        .catch((caught) => {
          if (cancelled) return;
          setResults([]);
          setSearched(false);
          setSearchError(errorMessage(caught, "Could not search people. Please try again."));
        })
        .finally(() => {
          if (!cancelled) setSearching(false);
        });
    }, 250);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [term, currentUser.id]);

  const filtered = useMemo(() => results, [results]);

  function toggleSelected(person: Profile) {
    setSelectedPeople((current) =>
      current.some((item) => item.id === person.id)
        ? current.filter((item) => item.id !== person.id)
        : [...current, person],
    );
  }

  async function startDirect(person: Profile) {
    if (pendingId || creating) return;
    setError(null);
    setPendingId(person.id);
    try {
      const conversationId = await createDirectConversation(person.id);
      await onCreated(conversationId);
    } catch (caught) {
      setError(errorMessage(caught, "Could not start that conversation."));
      setPendingId(null);
    }
  }

  async function createGroup() {
    if (creating || pendingId) return;
    setError(null);
    const title = groupTitle.trim();
    if (!title) {
      setError("Give the group a name.");
      return;
    }
    if (selectedIds.length === 0) {
      setError("Choose at least one person for the group.");
      return;
    }

    setCreating(true);
    try {
      const conversationId = await createGroupConversation(title, selectedIds);
      toast.success("Group created");
      await onCreated(conversationId);
    } catch (caught) {
      setError(errorMessage(caught, "Could not create the group."));
      setCreating(false);
    }
  }

  const busy = Boolean(pendingId) || creating;

  return (
    <Modal
      open
      onClose={() => {
        if (!busy) onClose();
      }}
      title="New conversation"
      description="Find someone by username for a direct chat, or gather a few people into a group."
      size="md"
    >
      <div className="grid grid-cols-2 gap-1 rounded-2xl bg-paper p-1">
        <button
          type="button"
          onClick={() => {
            setMode("direct");
            setError(null);
          }}
          className={cn(
            "inline-flex h-10 items-center justify-center gap-2 rounded-xl text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/20",
            mode === "direct" ? "bg-card text-ink shadow-sm" : "text-ink/50 hover:text-ink",
          )}
        >
          <UserRound size={15} /> Direct message
        </button>
        <button
          type="button"
          onClick={() => {
            setMode("group");
            setError(null);
          }}
          className={cn(
            "inline-flex h-10 items-center justify-center gap-2 rounded-xl text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/20",
            mode === "group" ? "bg-card text-ink shadow-sm" : "text-ink/50 hover:text-ink",
          )}
        >
          <UsersRound size={15} /> New group
        </button>
      </div>

      {error && (
        <div className="mt-4">
          <FormAlert>{error}</FormAlert>
        </div>
      )}

      {mode === "group" && (
        <div className="mt-4">
          <label htmlFor="group-title" className={fieldLabelClass}>
            Group name
          </label>
          <input
            id="group-title"
            type="text"
            value={groupTitle}
            onChange={(event) => setGroupTitle(event.target.value)}
            placeholder="Weekend crew"
            maxLength={80}
            className={inputClass}
          />
        </div>
      )}

      <div className="relative mt-4">
        <Search
          size={16}
          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink/35"
        />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search by @username"
          aria-label="Search people by username"
          className={`${inputClass} pl-10`}
          autoFocus
        />
      </div>
      <p className="mt-2 text-[11.5px] leading-relaxed text-ink/45">
        Type at least 3 letters of a @username. There is no public list of users, so you only see
        people you search for.
      </p>

      {mode === "group" && selectedPeople.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {selectedPeople.map((person) => (
            <button
              key={person.id}
              type="button"
              onClick={() => toggleSelected(person)}
              className="inline-flex items-center gap-1.5 rounded-full bg-brand/10 py-1 pl-2.5 pr-2 text-xs font-semibold text-brand-strong transition hover:bg-brand/15"
              aria-label={`Remove ${person.display_name} from group`}
            >
              {person.display_name} <span className="text-base leading-none">×</span>
            </button>
          ))}
        </div>
      )}

      <div className="mt-3 max-h-[330px] min-h-[160px] overflow-y-auto thin-scrollbar">
        {term.length > 0 && term.length < 3 ? (
          <div className="flex flex-col items-center py-10 text-center">
            <span className="grid size-12 place-items-center rounded-2xl bg-paper text-ink/35">
              <UserRound size={20} />
            </span>
            <p className="mt-3 text-sm font-semibold text-ink">Type a full username</p>
            <p className="mt-1 max-w-[260px] text-[13px] leading-relaxed text-ink/45">
              Use at least 3 letters of the @username to search.
            </p>
          </div>
        ) : searching && filtered.length === 0 ? (
          <div className="space-y-2 py-1" aria-label="Searching people">
            {Array.from({ length: 3 }).map((_, index) => (
              <div key={index} className="flex items-center gap-3 rounded-2xl p-3">
                <div className="size-10 rounded-full skeleton-shimmer" />
                <div className="flex-1 space-y-2">
                  <div className="h-3 w-1/3 rounded-full skeleton-shimmer" />
                  <div className="h-2.5 w-1/2 rounded-full skeleton-shimmer" />
                </div>
              </div>
            ))}
          </div>
        ) : searchError ? (
          <div className="py-8 text-center">
            <p className="text-sm text-ink/55">{searchError}</p>
          </div>
        ) : term.length === 0 ? (
          <div className="flex flex-col items-center py-10 text-center">
            <span className="grid size-12 place-items-center rounded-2xl bg-paper text-ink/35">
              <Search size={20} />
            </span>
            <p className="mt-3 text-sm font-semibold text-ink">Find someone by username</p>
            <p className="mt-1 max-w-[270px] text-[13px] leading-relaxed text-ink/45">
              Ask the person for their @username, then type it here to start a chat.
            </p>
          </div>
        ) : filtered.length === 0 && searched ? (
          <div className="flex flex-col items-center py-10 text-center">
            <span className="grid size-12 place-items-center rounded-2xl bg-paper text-ink/35">
              <UserRound size={20} />
            </span>
            <p className="mt-3 text-sm font-semibold text-ink">No one matches that username</p>
            <p className="mt-1 max-w-[260px] text-[13px] leading-relaxed text-ink/45">
              Check the spelling of the @username and try again.
            </p>
          </div>
        ) : filtered.length === 0 ? null : (
          <ul className="space-y-1" aria-label="People">
            {filtered.map((person) => {
              const selected = selectedIds.includes(person.id);
              const isPending = pendingId === person.id;
              return (
                <li key={person.id}>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      if (mode === "direct") void startDirect(person);
                      else toggleSelected(person);
                    }}
                    aria-pressed={mode === "group" ? selected : undefined}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/20 disabled:cursor-not-allowed disabled:opacity-60",
                      selected ? "bg-brand/[0.07]" : "hover:bg-paper/80",
                    )}
                  >
                    <Avatar
                      name={person.display_name}
                      src={person.avatar_url}
                      size="md"
                      online={onlineIds.has(person.id)}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-ink">
                        {person.display_name}
                      </span>
                      <span className="block truncate text-xs text-ink/45">@{person.username}</span>
                    </span>
                    {mode === "group" ? (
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
                    ) : isPending ? (
                      <Loader2 size={17} className="shrink-0 animate-spin text-brand" />
                    ) : (
                      <span className="shrink-0 text-xs font-semibold text-brand">Message</span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {mode === "group" && (
        <button
          type="button"
          onClick={createGroup}
          disabled={busy || selectedIds.length === 0 || !groupTitle.trim()}
          className={`${primaryButtonClass} mt-4 w-full`}
        >
          {creating ? <Loader2 size={17} className="animate-spin" /> : <UsersRound size={17} />}
          {creating
            ? "Creating group…"
            : `Create group${selectedIds.length > 0 ? ` · ${selectedIds.length} ${selectedIds.length === 1 ? "person" : "people"}` : ""}`}
        </button>
      )}
    </Modal>
  );
}
