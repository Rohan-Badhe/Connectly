"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Loader2, LockKeyhole, LogOut } from "lucide-react";

import { Avatar } from "@/components/ui/avatar";
import { verifyPin } from "@/lib/app-lock";
import type { Profile } from "@/lib/types";

export function AppLockScreen({
  profile,
  onUnlock,
  onSignOut,
  signingOut,
}: {
  profile: Profile;
  onUnlock: () => void;
  onSignOut: () => void;
  signingOut: boolean;
}) {
  const [pin, setPin] = useState("");
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (checking) return;
    if (pin.length < 4) {
      setError("Enter your full PIN.");
      return;
    }
    setChecking(true);
    setError(null);
    const ok = await verifyPin(profile.id, pin);
    setChecking(false);
    if (ok) {
      onUnlock();
    } else {
      setPin("");
      setError("That PIN is not correct. Try again.");
      inputRef.current?.focus();
    }
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-paper px-5 py-10 text-ink">
      <div className="w-full max-w-sm text-center">
        <Avatar
          name={profile.display_name}
          src={profile.avatar_url}
          size="2xl"
          className="mx-auto"
          ringClass="ring-card"
        />
        <h1 className="mt-5 text-[22px] font-semibold tracking-[-0.03em] text-ink">
          Chats are locked
        </h1>
        <p className="mt-1.5 text-sm leading-relaxed text-ink/50">
          Enter your PIN to open Connectly, {profile.display_name.split(" ")[0]}.
        </p>

        <form onSubmit={handleSubmit} className="mt-7" noValidate>
          <div className="rounded-[26px] border border-ink/[0.07] bg-surface p-5 shadow-[0_24px_60px_-38px_rgba(23,20,47,0.45)]">
            <span className="mx-auto grid size-11 place-items-center rounded-2xl bg-brand/10 text-brand">
              <LockKeyhole size={19} />
            </span>
            <label htmlFor="app-lock-pin" className="sr-only">
              PIN
            </label>
            <input
              ref={inputRef}
              id="app-lock-pin"
              type="password"
              inputMode="numeric"
              autoComplete="off"
              pattern="[0-9]*"
              maxLength={6}
              value={pin}
              onChange={(event) => {
                setPin(event.target.value.replace(/\D/g, "").slice(0, 6));
                if (error) setError(null);
              }}
              placeholder="••••"
              className="mt-4 h-14 w-full rounded-2xl border border-ink/10 bg-card text-center text-2xl tracking-[0.5em] text-ink outline-none transition placeholder:text-ink/20 focus:border-brand focus:ring-4 focus:ring-brand/15"
            />
            {error && (
              <p role="alert" className="mt-3 text-[12.5px] font-medium text-red-500">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={checking || pin.length < 4}
              className="mt-4 inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-contrast text-sm font-semibold text-on-contrast transition hover:bg-contrast/90 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/25 active:scale-[0.99] disabled:opacity-50"
            >
              {checking ? <Loader2 size={17} className="animate-spin" /> : <LockKeyhole size={16} />}
              {checking ? "Checking…" : "Unlock"}
            </button>
          </div>
        </form>

        <p className="mt-5 text-[12px] leading-relaxed text-ink/40">
          The PIN stays on this device. Forgot it? Sign out, then sign in again.
        </p>
        <button
          type="button"
          onClick={onSignOut}
          disabled={signingOut}
          className="mt-2 inline-flex h-10 items-center gap-2 rounded-full px-4 text-[12.5px] font-semibold text-ink/55 transition hover:bg-ink/[0.05] hover:text-ink disabled:opacity-50"
        >
          {signingOut ? <Loader2 size={14} className="animate-spin" /> : <LogOut size={14} />}
          Sign out
        </button>
      </div>
    </main>
  );
}
