"use client";

type RingKind = "incoming" | "outgoing";

type Note = {
  /** Frequency in hertz. */
  freq: number;
  /** Start offset in seconds from the start of the pattern. */
  at: number;
  /** Peak gain. Kept low so the tone stays soft. */
  gain: number;
  /** Decay time in seconds. */
  decay: number;
};

// A soft, warm chime in D major. Slow notes, long gaps, and low volume keep it
// present but not annoying. One pattern plays every few seconds.
const PATTERNS: Record<RingKind, { intervalMs: number; notes: Note[] }> = {
  incoming: {
    intervalMs: 2900,
    notes: [
      { freq: 587.33, at: 0, gain: 0.16, decay: 1.05 }, // D5
      { freq: 880, at: 0.22, gain: 0.1, decay: 0.95 }, // A5
      { freq: 1174.66, at: 0.44, gain: 0.045, decay: 0.8 }, // D6, faint shimmer
    ],
  },
  outgoing: {
    intervalMs: 3200,
    notes: [
      { freq: 440, at: 0, gain: 0.08, decay: 0.8 }, // A4
      { freq: 659.25, at: 0.26, gain: 0.05, decay: 0.7 }, // E5
    ],
  },
};

type AudioContextCtor = typeof AudioContext;

// One shared context. It is created or resumed on the first user gesture so
// later calls are allowed to play sound, even if the call starts after a click.
let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (sharedCtx && sharedCtx.state !== "closed") return sharedCtx;
  const w = window as typeof window & { webkitAudioContext?: AudioContextCtor };
  const Ctor = window.AudioContext ?? w.webkitAudioContext;
  if (!Ctor) return null;
  try {
    sharedCtx = new Ctor();
    return sharedCtx;
  } catch {
    return null;
  }
}

/** Call from a click or touch so the browser lets the ringtone play later. */
export function unlockRingtone(): void {
  const ctx = getAudioContext();
  if (ctx && ctx.state === "suspended") {
    void ctx.resume().catch(() => undefined);
  }
}

class Ringtone {
  private kind: RingKind | null = null;
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private timer: number | null = null;
  private vibrateTimer: number | null = null;

  start(kind: RingKind) {
    if (typeof window === "undefined") return;
    if (this.kind === kind && this.timer !== null) return;
    this.stop();

    const ctx = getAudioContext();
    if (!ctx) return;

    const master = ctx.createGain();
    master.gain.value = 1;
    master.connect(ctx.destination);

    this.ctx = ctx;
    this.master = master;
    this.kind = kind;

    // Browsers may hold the context until the user interacts with the page.
    void ctx.resume().catch(() => undefined);

    const pattern = PATTERNS[kind];
    const play = () => {
      if (this.ctx !== ctx || ctx.state === "closed") return;
      if (ctx.state === "suspended") void ctx.resume().catch(() => undefined);
      this.playPattern(kind, ctx, master);
    };

    play();
    this.timer = window.setInterval(play, pattern.intervalMs);

    if (kind === "incoming") {
      const buzz = () => {
        try {
          navigator.vibrate?.([90, 70, 90]);
        } catch {
          // Vibration is not supported here.
        }
      };
      buzz();
      this.vibrateTimer = window.setInterval(buzz, pattern.intervalMs);
    }
  }

  stop() {
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
    if (this.vibrateTimer !== null) {
      window.clearInterval(this.vibrateTimer);
      this.vibrateTimer = null;
    }

    const ctx = this.ctx;
    const master = this.master;
    this.ctx = null;
    this.master = null;
    this.kind = null;
    if (!ctx || !master) return;

    try {
      const now = ctx.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(Math.max(master.gain.value, 0.0001), now);
      master.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
    } catch {
      // The context may already be closing.
    }

    // Keep the shared context open so the next call can ring without a new gesture.
    window.setTimeout(() => {
      try {
        master.disconnect();
      } catch {
        // Already disconnected.
      }
    }, 150);
  }

  private playPattern(kind: RingKind, ctx: AudioContext, master: GainNode) {
    const startBase = ctx.currentTime + 0.03;
    for (const note of PATTERNS[kind].notes) {
      const start = startBase + note.at;

      // Main soft sine tone.
      const tone = ctx.createOscillator();
      tone.type = "sine";
      tone.frequency.setValueAtTime(note.freq, start);

      // Faint octave so the chime feels bright but stays gentle.
      const shimmer = ctx.createOscillator();
      shimmer.type = "sine";
      shimmer.frequency.setValueAtTime(note.freq * 2, start);
      const shimmerGain = ctx.createGain();
      shimmerGain.gain.value = 0.1;

      const envelope = ctx.createGain();
      envelope.gain.setValueAtTime(0.0001, start);
      envelope.gain.exponentialRampToValueAtTime(note.gain, start + 0.04);
      envelope.gain.exponentialRampToValueAtTime(0.0001, start + note.decay);

      tone.connect(envelope);
      shimmer.connect(shimmerGain);
      shimmerGain.connect(envelope);
      envelope.connect(master);

      const end = start + note.decay + 0.06;
      tone.start(start);
      tone.stop(end);
      shimmer.start(start);
      shimmer.stop(end);
    }
  }
}

export const ringtone = new Ringtone();
