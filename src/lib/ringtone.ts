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
  /** Add a soft second harmonic when true. */
  bright?: boolean;
};

// A warm melody in D major for incoming calls. A soft echo makes it feel
// like chimes in a quiet room. It rings for a few seconds, then rests.
const PATTERNS: Record<RingKind, { intervalMs: number; notes: Note[] }> = {
  incoming: {
    intervalMs: 4300,
    notes: [
      { freq: 587.33, at: 0, gain: 0.17, decay: 1.3, bright: true }, // D5
      { freq: 739.99, at: 0.2, gain: 0.14, decay: 1.15 }, // F#5
      { freq: 880, at: 0.4, gain: 0.13, decay: 1.05, bright: true }, // A5
      { freq: 1174.66, at: 0.6, gain: 0.11, decay: 1.5 }, // D6
      { freq: 987.77, at: 1.15, gain: 0.09, decay: 1.0 }, // B5
      { freq: 880, at: 1.35, gain: 0.08, decay: 1.1 }, // A5
      { freq: 739.99, at: 1.55, gain: 0.08, decay: 1.2, bright: true }, // F#5
      { freq: 880, at: 2.05, gain: 0.11, decay: 1.2 }, // A5
      { freq: 1174.66, at: 2.25, gain: 0.09, decay: 1.6, bright: true }, // D6
    ],
  },
  // A quiet "ring, ring" pulse while the other phone is being called.
  outgoing: {
    intervalMs: 3200,
    notes: [
      { freq: 440, at: 0, gain: 0.07, decay: 0.75 }, // A4
      { freq: 659.25, at: 0.2, gain: 0.055, decay: 0.65 }, // E5
      { freq: 440, at: 0.78, gain: 0.055, decay: 0.75 }, // A4
      { freq: 659.25, at: 0.98, gain: 0.045, decay: 0.65 }, // E5
    ],
  },
};

const MESSAGE_NOTES: Note[] = [
  { freq: 987.77, at: 0, gain: 0.09, decay: 0.55 }, // B5
  { freq: 1318.51, at: 0.1, gain: 0.065, decay: 0.8 }, // E6
];

const SOUND_KEY = "connectly:sound";
const VIBRATE_KEY = "connectly:vibrate";

function readFlag(key: string, fallback: boolean): boolean {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === "0") return false;
    if (raw === "1") return true;
  } catch {
    // Storage may be blocked in private mode.
  }
  return fallback;
}

function writeFlag(key: string, value: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, value ? "1" : "0");
  } catch {
    // Storage may be blocked in private mode.
  }
}

/** True when in-app ringtones and alert sounds are allowed on this device. */
export function isSoundEnabled(): boolean {
  return readFlag(SOUND_KEY, true);
}

export function setSoundEnabled(on: boolean): void {
  writeFlag(SOUND_KEY, on);
  if (!on) ringtone.stop();
}

export function isVibrateEnabled(): boolean {
  return readFlag(VIBRATE_KEY, true);
}

export function setVibrateEnabled(on: boolean): void {
  writeFlag(VIBRATE_KEY, on);
  if (!on) {
    try {
      navigator.vibrate?.(0);
    } catch {
      // Vibration is not supported here.
    }
  }
}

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

function playNote(ctx: AudioContext, dest: AudioNode, note: Note, startBase: number): void {
  const start = startBase + note.at;
  const end = start + note.decay + 0.08;

  // Main soft sine tone.
  const tone = ctx.createOscillator();
  tone.type = "sine";
  tone.frequency.setValueAtTime(note.freq, start);

  // A quiet triangle body gives the note a warm bell shape.
  const body = ctx.createOscillator();
  body.type = "triangle";
  body.frequency.setValueAtTime(note.freq, start);
  const bodyGain = ctx.createGain();
  bodyGain.gain.value = 0.22;

  const envelope = ctx.createGain();
  envelope.gain.setValueAtTime(0.0001, start);
  envelope.gain.exponentialRampToValueAtTime(note.gain, start + 0.035);
  envelope.gain.exponentialRampToValueAtTime(0.0001, start + note.decay);

  tone.connect(envelope);
  body.connect(bodyGain);
  bodyGain.connect(envelope);

  if (note.bright) {
    // Faint octave so the chime feels bright but stays gentle.
    const shimmer = ctx.createOscillator();
    shimmer.type = "sine";
    shimmer.frequency.setValueAtTime(note.freq * 2, start);
    const shimmerGain = ctx.createGain();
    shimmerGain.gain.value = 0.09;
    shimmer.connect(shimmerGain);
    shimmerGain.connect(envelope);
    shimmer.start(start);
    shimmer.stop(end);
  }

  envelope.connect(dest);
  tone.start(start);
  tone.stop(end);
  body.start(start);
  body.stop(end);
}

class Ringtone {
  private kind: RingKind | null = null;
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private nodes: AudioNode[] = [];
  private timer: number | null = null;
  private vibrateTimer: number | null = null;

  start(kind: RingKind) {
    if (typeof window === "undefined") return;
    if (!isSoundEnabled()) return;
    if (this.kind === kind && this.timer !== null) return;
    this.stop();

    const ctx = getAudioContext();
    if (!ctx) return;

    const master = ctx.createGain();
    master.gain.value = 1;

    // Soft echo on the master bus so each note rings out like a chime.
    const delay = ctx.createDelay(0.6);
    delay.delayTime.value = 0.26;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.26;
    const wet = ctx.createGain();
    wet.gain.value = 0.2;

    master.connect(ctx.destination);
    master.connect(delay);
    delay.connect(feedback);
    feedback.connect(delay);
    delay.connect(wet);
    wet.connect(ctx.destination);

    this.ctx = ctx;
    this.master = master;
    this.nodes = [master, delay, feedback, wet];
    this.kind = kind;

    // Browsers may hold the context until the user interacts with the page.
    void ctx.resume().catch(() => undefined);

    const pattern = PATTERNS[kind];
    const play = () => {
      if (this.ctx !== ctx || ctx.state === "closed") return;
      if (ctx.state === "suspended") void ctx.resume().catch(() => undefined);
      const startBase = ctx.currentTime + 0.03;
      for (const note of pattern.notes) playNote(ctx, master, note, startBase);
    };

    play();
    this.timer = window.setInterval(play, pattern.intervalMs);

    if (kind === "incoming") {
      const buzz = () => {
        if (!isVibrateEnabled()) return;
        try {
          navigator.vibrate?.([400, 200, 400, 200, 600]);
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
    const nodes = this.nodes;
    this.ctx = null;
    this.master = null;
    this.nodes = [];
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
      nodes.forEach((node) => {
        try {
          node.disconnect();
        } catch {
          // Already disconnected.
        }
      });
    }, 200);
  }
}

export const ringtone = new Ringtone();

/** A short, soft two-note chime for a new message while the app is open. */
export function playMessageChime(): void {
  if (typeof window === "undefined" || !isSoundEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  void ctx.resume().catch(() => undefined);

  const master = ctx.createGain();
  master.gain.value = 1;
  master.connect(ctx.destination);

  const startBase = ctx.currentTime + 0.02;
  for (const note of MESSAGE_NOTES) playNote(ctx, master, note, startBase);

  window.setTimeout(() => {
    try {
      master.disconnect();
    } catch {
      // Already disconnected.
    }
  }, 1500);
}
