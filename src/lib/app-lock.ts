"use client";

/**
 * Optional screen lock for the chat workspace. The PIN stays on this device:
 * only a salted hash is saved in localStorage. This is privacy from people who
 * use the same browser; it is not encryption of the stored messages.
 */

export type LockConfig = {
  enabled: boolean;
  salt: string;
  hash: string;
};

const lockKey = (userId: string) => `connectly:lock:${userId}`;
const sessionKey = (userId: string) => `connectly:unlocked:${userId}`;

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

function fallbackHash(value: string): string {
  // Used only where SubtleCrypto is not available (plain http on a LAN).
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < value.length; i += 1) {
    const ch = value.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, "0") + (h1 >>> 0).toString(16).padStart(8, "0");
}

async function hashPin(pin: string, salt: string): Promise<string> {
  const value = `${salt}:${pin}`;
  try {
    if (typeof crypto !== "undefined" && crypto.subtle) {
      const encoded = new TextEncoder().encode(value);
      const digest = await crypto.subtle.digest("SHA-256", encoded);
      return toHex(digest);
    }
  } catch {
    // Fall through to the small hash below.
  }
  return fallbackHash(value);
}

export function isValidPin(pin: string): boolean {
  return /^\d{4,6}$/.test(pin);
}

export function readLock(userId: string): LockConfig | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(lockKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LockConfig>;
    if (!parsed.enabled || !parsed.salt || !parsed.hash) return null;
    return { enabled: true, salt: parsed.salt, hash: parsed.hash };
  } catch {
    return null;
  }
}

export function isLockEnabled(userId: string): boolean {
  return readLock(userId) !== null;
}

export function isUnlockedThisSession(userId: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.sessionStorage.getItem(sessionKey(userId)) === "1";
  } catch {
    return false;
  }
}

export function markUnlocked(userId: string) {
  try {
    window.sessionStorage.setItem(sessionKey(userId), "1");
  } catch {
    // Without sessionStorage the lock still works for this page view.
  }
}

export function clearUnlocked(userId: string) {
  try {
    window.sessionStorage.removeItem(sessionKey(userId));
  } catch {
    // Nothing to clear.
  }
}

export async function enableLock(userId: string, pin: string): Promise<void> {
  const salt = crypto.randomUUID();
  const hash = await hashPin(pin, salt);
  const config: LockConfig = { enabled: true, salt, hash };
  window.localStorage.setItem(lockKey(userId), JSON.stringify(config));
  markUnlocked(userId);
}

export function disableLock(userId: string) {
  try {
    window.localStorage.removeItem(lockKey(userId));
    window.sessionStorage.removeItem(sessionKey(userId));
  } catch {
    // Ignore storage errors.
  }
}

export async function verifyPin(userId: string, pin: string): Promise<boolean> {
  const config = readLock(userId);
  if (!config) return false;
  const hash = await hashPin(pin, config.salt);
  return hash === config.hash;
}
