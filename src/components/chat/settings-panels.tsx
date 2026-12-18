"use client";

import { useEffect, useState, type FormEvent } from "react";
import { BellOff, BellRing, Check, Download, Loader2, LockKeyhole, ShieldCheck, Smartphone } from "lucide-react";
import { toast } from "sonner";

import {
  disableLock,
  enableLock,
  isLockEnabled,
  isValidPin,
} from "@/lib/app-lock";
import { isIosDevice, isStandalone, promptInstall, useCanInstall } from "@/lib/pwa";
import {
  disableCallNotifications,
  enableCallNotifications,
  getCallNotificationState,
  sendTestNotification,
  type CallNotificationState,
} from "@/lib/push";
import {
  isSoundEnabled,
  isVibrateEnabled,
  ringtone,
  setSoundEnabled,
  setVibrateEnabled,
} from "@/lib/ringtone";
import { applyTheme, readStoredTheme, THEMES, type ThemeId } from "@/lib/theme";
import { cn } from "@/lib/utils";

export function AppearanceSettings() {
  const [theme, setTheme] = useState<ThemeId>(() => readStoredTheme());

  function choose(next: ThemeId) {
    setTheme(next);
    applyTheme(next);
  }

  return (
    <section aria-labelledby="appearance-heading">
      <h3 id="appearance-heading" className="text-[13px] font-semibold text-ink">
        Theme
      </h3>
      <p className="mt-0.5 text-xs leading-relaxed text-ink/45">
        Pick the mood that feels calm to you. It saves on this device.
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2.5">
        {THEMES.map((option) => {
          const active = option.id === theme;
          return (
            <button
              key={option.id}
              type="button"
              onClick={() => choose(option.id)}
              aria-pressed={active}
              className={cn(
                "rounded-[18px] border p-3 text-left transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/20",
                active
                  ? "border-brand/50 bg-brand/[0.06] shadow-[0_10px_24px_-18px_rgba(23,20,47,0.55)]"
                  : "border-ink/[0.08] bg-card hover:border-ink/20",
              )}
            >
              <span className="flex items-center gap-1.5">
                {option.swatch.map((color) => (
                  <span
                    key={color}
                    className="size-5 rounded-full border border-ink/10"
                    style={{ backgroundColor: color }}
                  />
                ))}
                <span className="ml-auto grid size-5 place-items-center">
                  {active && (
                    <span className="grid size-5 place-items-center rounded-full bg-brand text-white">
                      <Check size={12} strokeWidth={3} />
                    </span>
                  )}
                </span>
              </span>
              <span className="mt-2 block text-[13px] font-semibold text-ink">{option.name}</span>
              <span className="mt-0.5 block text-[11px] leading-snug text-ink/45">
                {option.note}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

export function PrivacyLockSettings({
  userId,
  onLockNow,
}: {
  userId: string;
  onLockNow: () => void;
}) {
  const [enabled, setEnabled] = useState(() => isLockEnabled(userId));
  const [setupOpen, setSetupOpen] = useState(false);
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleEnable(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (!isValidPin(pin)) {
      setError("Use 4 to 6 digits.");
      return;
    }
    if (pin !== confirmPin) {
      setError("The two PINs do not match.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await enableLock(userId, pin);
      setEnabled(true);
      setPin("");
      setConfirmPin("");
      setSetupOpen(false);
      toast.success("App lock is on");
    } catch {
      setError("Could not save the PIN on this device.");
    } finally {
      setBusy(false);
    }
  }

  function handleDisable() {
    disableLock(userId);
    setEnabled(false);
    setSetupOpen(false);
    setPin("");
    setConfirmPin("");
    setError(null);
    toast.success("App lock is off");
  }

  const digitsOnly = (value: string) => value.replace(/\D/g, "").slice(0, 6);

  return (
    <section aria-labelledby="privacy-heading">
      <h3 id="privacy-heading" className="flex items-center gap-1.5 text-[13px] font-semibold text-ink">
        <LockKeyhole size={14} className="text-brand" /> Privacy lock
      </h3>
      <p className="mt-0.5 text-xs leading-relaxed text-ink/45">
        Ask for a PIN before your chats open on this browser. The PIN stays on this device.
      </p>

      {enabled ? (
        <div className="mt-3 flex flex-col gap-2 rounded-[18px] border border-emerald-500/25 bg-emerald-500/[0.07] p-3.5 sm:flex-row sm:items-center sm:justify-between">
          <span className="flex items-center gap-2 text-[13px] font-medium text-ink">
            <ShieldCheck size={16} className="text-emerald-600" />
            App lock is on
          </span>
          <span className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onLockNow}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-contrast px-3 text-xs font-semibold text-on-contrast transition hover:bg-contrast/90 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/20"
            >
              <LockKeyhole size={13} /> Lock now
            </button>
            <button
              type="button"
              onClick={handleDisable}
              className="inline-flex h-9 items-center rounded-xl px-3 text-xs font-semibold text-ink/55 transition hover:bg-ink/[0.05] hover:text-ink focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/20"
            >
              Turn off
            </button>
          </span>
        </div>
      ) : setupOpen ? (
        <form
          onSubmit={handleEnable}
          className="mt-3 space-y-3 rounded-[18px] border border-ink/[0.08] bg-paper/60 p-3.5"
          noValidate
        >
          <div className="grid gap-2.5 sm:grid-cols-2">
            <div>
              <label htmlFor="lock-pin" className="mb-1 block text-[12px] font-medium text-ink/60">
                New PIN (4–6 digits)
              </label>
              <input
                id="lock-pin"
                type="password"
                inputMode="numeric"
                autoComplete="off"
                value={pin}
                onChange={(event) => {
                  setPin(digitsOnly(event.target.value));
                  if (error) setError(null);
                }}
                className="h-11 w-full rounded-xl border border-ink/10 bg-card px-3 tracking-[0.3em] text-ink outline-none transition focus:border-brand focus:ring-4 focus:ring-brand/12"
                placeholder="••••"
              />
            </div>
            <div>
              <label htmlFor="lock-pin-confirm" className="mb-1 block text-[12px] font-medium text-ink/60">
                Repeat PIN
              </label>
              <input
                id="lock-pin-confirm"
                type="password"
                inputMode="numeric"
                autoComplete="off"
                value={confirmPin}
                onChange={(event) => {
                  setConfirmPin(digitsOnly(event.target.value));
                  if (error) setError(null);
                }}
                className="h-11 w-full rounded-xl border border-ink/10 bg-card px-3 tracking-[0.3em] text-ink outline-none transition focus:border-brand focus:ring-4 focus:ring-brand/12"
                placeholder="••••"
              />
            </div>
          </div>
          {error && (
            <p role="alert" className="text-[12px] font-medium text-red-500">
              {error}
            </p>
          )}
          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={busy}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-contrast px-4 text-xs font-semibold text-on-contrast transition hover:bg-contrast/90 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/20 disabled:opacity-50"
            >
              {busy && <Loader2 size={13} className="animate-spin" />}
              Save PIN
            </button>
            <button
              type="button"
              onClick={() => {
                setSetupOpen(false);
                setPin("");
                setConfirmPin("");
                setError(null);
              }}
              className="inline-flex h-10 items-center rounded-xl px-3 text-xs font-semibold text-ink/55 transition hover:bg-ink/[0.05] hover:text-ink"
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <button
          type="button"
          onClick={() => setSetupOpen(true)}
          className="mt-3 inline-flex h-10 items-center gap-2 rounded-xl border border-ink/10 bg-card px-4 text-xs font-semibold text-ink transition hover:border-ink/20 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/20"
        >
          <LockKeyhole size={14} /> Set up app lock
        </button>
      )}
    </section>
  );
}

export function CallNotificationSettings() {
  const [state, setState] = useState<CallNotificationState | null>(null);
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  const [soundOn, setSoundOn] = useState(() => isSoundEnabled());
  const [vibrateOn, setVibrateOn] = useState(() => isVibrateEnabled());

  function toggleSound() {
    const next = !soundOn;
    setSoundOn(next);
    setSoundEnabled(next);
    if (!next) ringtone.stop();
  }

  function toggleVibrate() {
    const next = !vibrateOn;
    setVibrateOn(next);
    setVibrateEnabled(next);
  }

  useEffect(() => {
    let cancelled = false;
    void getCallNotificationState().then((next) => {
      if (!cancelled) setState(next);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleEnable() {
    if (busy) return;
    setBusy(true);
    try {
      const result = await enableCallNotifications();
      if (result.ok) {
        setState("on");
        toast.success("Call notifications are on");
      } else {
        toast.error(result.message ?? "Could not turn on call notifications.");
        setState(await getCallNotificationState());
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleDisable() {
    if (busy) return;
    setBusy(true);
    try {
      await disableCallNotifications();
      setState("off");
      toast.success("Notifications are off");
    } finally {
      setBusy(false);
    }
  }

  async function handleTest() {
    if (testing) return;
    setTesting(true);
    try {
      const result = await sendTestNotification();
      if (result.ok) toast.success(result.message);
      else toast.error(result.message);
    } finally {
      setTesting(false);
    }
  }

  return (
    <section aria-labelledby="call-notifications-heading">
      <h3
        id="call-notifications-heading"
        className="flex items-center gap-1.5 text-[13px] font-semibold text-ink"
      >
        <BellRing size={14} className="text-brand" /> Call and message notifications
      </h3>
      <p className="mt-0.5 text-xs leading-relaxed text-ink/45">
        Get an alert for calls and new messages, even when Connectly is closed. Calls ring with
        a warm chime inside the app. When the app is closed, your device plays its own
        notification sound. Turn this on for each phone or browser you use.
      </p>
      <p className="mt-1.5 text-[11.5px] leading-relaxed text-ink/45">
        Call alerts use high priority so they stay on screen. Message alerts use normal
        priority and group by chat.
      </p>

      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <button
          type="button"
          role="switch"
          aria-checked={soundOn}
          onClick={toggleSound}
          className="flex items-center justify-between gap-3 rounded-[16px] border border-ink/[0.08] bg-card px-3.5 py-2.5 text-left transition hover:border-ink/20 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/20"
        >
          <span>
            <span className="block text-[12.5px] font-semibold text-ink">Ringtone and sounds</span>
            <span className="block text-[11px] leading-snug text-ink/45">
              Call melody and message chime in the app
            </span>
          </span>
          <span
            className={cn(
              "relative h-5 w-9 shrink-0 rounded-full transition",
              soundOn ? "bg-brand" : "bg-ink/15",
            )}
          >
            <span
              className={cn(
                "absolute top-0.5 size-4 rounded-full bg-white shadow transition-all",
                soundOn ? "left-[18px]" : "left-0.5",
              )}
            />
          </span>
        </button>
        <button
          type="button"
          role="switch"
          aria-checked={vibrateOn}
          onClick={toggleVibrate}
          className="flex items-center justify-between gap-3 rounded-[16px] border border-ink/[0.08] bg-card px-3.5 py-2.5 text-left transition hover:border-ink/20 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/20"
        >
          <span>
            <span className="block text-[12.5px] font-semibold text-ink">Vibration</span>
            <span className="block text-[11px] leading-snug text-ink/45">
              Buzz on an incoming call in the app
            </span>
          </span>
          <span
            className={cn(
              "relative h-5 w-9 shrink-0 rounded-full transition",
              vibrateOn ? "bg-brand" : "bg-ink/15",
            )}
          >
            <span
              className={cn(
                "absolute top-0.5 size-4 rounded-full bg-white shadow transition-all",
                vibrateOn ? "left-[18px]" : "left-0.5",
              )}
            />
          </span>
        </button>
      </div>

      {state === null ? (
        <div className="mt-3 inline-flex h-10 items-center gap-2 rounded-xl border border-ink/10 bg-card px-4 text-xs font-medium text-ink/50">
          <Loader2 size={13} className="animate-spin" /> Checking this device…
        </div>
      ) : state === "unsupported" ? (
        <p className="mt-2 rounded-xl border border-ink/[0.08] bg-paper/60 px-3 py-2.5 text-xs leading-relaxed text-ink/60">
          This browser does not support notifications. On iPhone and iPad, add Connectly to your
          Home Screen first, then turn this on from the installed app.
        </p>
      ) : state === "unconfigured" ? (
        <p className="mt-2 rounded-xl border border-ink/[0.08] bg-paper/60 px-3 py-2.5 text-xs leading-relaxed text-ink/60">
          Notifications are not set up on this server yet. Calls still ring while Connectly is
          open.
        </p>
      ) : state === "blocked" ? (
        <p className="mt-2 rounded-xl border border-amber-500/25 bg-amber-500/[0.08] px-3 py-2.5 text-xs leading-relaxed text-ink/65">
          Notifications are blocked for this site. Open your browser site settings and allow
          notifications, then try again.
        </p>
      ) : state === "on" ? (
        <div className="mt-3 flex flex-col gap-2 rounded-[18px] border border-emerald-500/25 bg-emerald-500/[0.07] p-3.5 sm:flex-row sm:items-center sm:justify-between">
                    <span className="flex items-center gap-2 text-[13px] font-medium text-ink">
            <ShieldCheck size={16} className="text-emerald-600" /> Notifications are on for this device
          </span>
          <span className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void handleTest()}
              disabled={testing}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-contrast px-3 text-xs font-semibold text-on-contrast transition hover:bg-contrast/90 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/20 disabled:opacity-50"
            >
              {testing ? <Loader2 size={13} className="animate-spin" /> : <BellRing size={13} />}
              Send test
            </button>
            <button
              type="button"
              onClick={() => void handleDisable()}
              disabled={busy}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-ink/55 transition hover:bg-ink/[0.05] hover:text-ink focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/20 disabled:opacity-50"
            >
              {busy ? <Loader2 size={13} className="animate-spin" /> : <BellOff size={13} />}
              Turn off
            </button>
          </span>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => void handleEnable()}
          disabled={busy}
          className="mt-3 inline-flex h-10 items-center gap-2 rounded-xl bg-contrast px-4 text-xs font-semibold text-on-contrast transition hover:bg-contrast/90 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/20 disabled:opacity-50"
        >
          {busy ? <Loader2 size={14} className="animate-spin" /> : <BellRing size={14} />}
          Turn on notifications
        </button>
      )}
    </section>
  );
}

export function InstallAppSettings() {
  const canInstall = useCanInstall();
  const [installed, setInstalled] = useState(() => isStandalone());
  const [ios] = useState(() => isIosDevice());
  const [busy, setBusy] = useState(false);

  async function handleInstall() {
    if (busy) return;
    setBusy(true);
    try {
      const result = await promptInstall();
      if (result === "accepted") {
        toast.success("Connectly is installing");
        setInstalled(true);
      } else if (result === "unavailable") {
        toast.info("Use your browser menu → Install app or Add to Home Screen.");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="install-heading">
      <h3 id="install-heading" className="flex items-center gap-1.5 text-[13px] font-semibold text-ink">
        <Smartphone size={14} className="text-brand" /> Install as an app
      </h3>
      {installed ? (
        <p className="mt-1 text-xs leading-relaxed text-ink/45">
          Connectly is open as an app on this device. It has its own icon and no browser bar.
        </p>
      ) : (
        <>
          <p className="mt-0.5 text-xs leading-relaxed text-ink/45">
            Add Connectly to your phone or computer. It opens full screen from your home screen.
          </p>
          {canInstall ? (
            <button
              type="button"
              onClick={() => void handleInstall()}
              disabled={busy}
              className="mt-3 inline-flex h-10 items-center gap-2 rounded-xl bg-contrast px-4 text-xs font-semibold text-on-contrast transition hover:bg-contrast/90 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/20 disabled:opacity-50"
            >
              {busy ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
              Install app
            </button>
          ) : ios ? (
            <p className="mt-2 rounded-xl border border-ink/[0.08] bg-paper/60 px-3 py-2.5 text-xs leading-relaxed text-ink/60">
              On iPhone or iPad: open this site in Safari, tap <strong>Share</strong>, then{" "}
              <strong>Add to Home Screen</strong>.
            </p>
          ) : (
            <p className="mt-2 rounded-xl border border-ink/[0.08] bg-paper/60 px-3 py-2.5 text-xs leading-relaxed text-ink/60">
              Open your browser menu and choose <strong>Install app</strong> or{" "}
              <strong>Add to Home Screen</strong>. In Chrome and Edge on a computer, look for the
              install icon in the address bar.
            </p>
          )}
        </>
      )}
    </section>
  );
}
