"use client";

import { createClient } from "@/lib/supabase/client";

export type CallNotificationPayload = {
  callId: string;
  conversationId: string;
  fromUserId: string;
  fromName: string;
  fromAvatarUrl: string | null;
  video: boolean;
};

export type CallNotificationState = "unsupported" | "unconfigured" | "off" | "blocked" | "on";

export function pushSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

export function getVapidPublicKey(): string | null {
  return process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() || null;
}

export function hasPushConfig(): boolean {
  return Boolean(getVapidPublicKey());
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  const buffer = new ArrayBuffer(raw.length);
  const output = new Uint8Array(buffer);
  for (let i = 0; i < raw.length; i += 1) {
    output[i] = raw.charCodeAt(i);
  }
  return output;
}

/** Register the service worker. In development it skips asset caching. */
export async function ensureServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return null;
  try {
    const scriptUrl = process.env.NODE_ENV === "production" ? "/sw.js" : "/sw.js?dev=1";
    const existing = await navigator.serviceWorker.getRegistration("/");
    if (existing?.active) return existing;
    await navigator.serviceWorker.register(scriptUrl);
    return await navigator.serviceWorker.ready;
  } catch {
    return null;
  }
}

function usesServerKey(subscription: PushSubscription, key: Uint8Array<ArrayBuffer>): boolean {
  const current = subscription.options?.applicationServerKey;
  if (!current) return false;
  const bytes = new Uint8Array(current);
  if (bytes.length !== key.length) return false;
  for (let i = 0; i < key.length; i += 1) {
    if (bytes[i] !== key[i]) return false;
  }
  return true;
}

export async function getCallNotificationState(): Promise<CallNotificationState> {
  if (!pushSupported()) return "unsupported";
  if (!hasPushConfig()) return "unconfigured";
  if (Notification.permission === "denied") return "blocked";
  if (Notification.permission !== "granted") return "off";
  try {
    const registration = await navigator.serviceWorker.getRegistration("/");
    const subscription = await registration?.pushManager.getSubscription();
    if (!subscription) return "off";
    const key = getVapidPublicKey();
    if (key && !usesServerKey(subscription, urlBase64ToUint8Array(key))) return "off";
    return "on";
  } catch {
    return "off";
  }
}

async function saveSubscription(
  subscription: PushSubscription,
): Promise<{ ok: boolean; message?: string }> {
  const json = subscription.toJSON();
  if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
    return { ok: false, message: "Could not create a push subscription." };
  }
  const supabase = createClient();
  const { error } = await supabase.rpc("save_push_subscription", {
    p_endpoint: json.endpoint,
    p_p256dh: json.keys.p256dh,
    p_auth_key: json.keys.auth,
    p_user_agent: navigator.userAgent.slice(0, 300),
  });
  if (error) {
    const missing =
      error.code === "PGRST202" || error.message.toLowerCase().includes("save_push_subscription");
    return {
      ok: false,
      message: missing
        ? "Run the latest Supabase SQL migration to turn on notifications."
        : "Could not save this device. Please try again.",
    };
  }
  return { ok: true };
}

/**
 * Keep this device subscribed while notification permission is granted.
 * Runs when the app opens, so a lost or expired subscription repairs itself.
 */
export async function syncPushSubscription(): Promise<void> {
  if (!pushSupported() || !hasPushConfig()) return;
  if (Notification.permission !== "granted") return;
  try {
    const key = getVapidPublicKey();
    if (!key) return;
    const keyBytes = urlBase64ToUint8Array(key);
    const registration = await ensureServiceWorker();
    if (!registration) return;

    let subscription = await registration.pushManager.getSubscription();
    if (subscription && !usesServerKey(subscription, keyBytes)) {
      await subscription.unsubscribe().catch(() => false);
      subscription = null;
    }
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: keyBytes,
      });
    }
    await saveSubscription(subscription);
  } catch {
    // The user can still turn notifications on from Profile settings.
  }
}

export async function enableCallNotifications(): Promise<{ ok: boolean; message?: string }> {
  if (!pushSupported()) {
    return { ok: false, message: "This browser does not support call notifications." };
  }
  const key = getVapidPublicKey();
  if (!key) {
    return { ok: false, message: "Call notifications are not set up on this server yet." };
  }

  let permission: NotificationPermission;
  try {
    permission = await Notification.requestPermission();
  } catch {
    return { ok: false, message: "Could not ask for notification permission." };
  }
  if (permission === "denied") {
    return { ok: false, message: "Notifications are blocked. Allow them in your browser settings." };
  }
  if (permission !== "granted") {
    return { ok: false, message: "Notifications were not allowed." };
  }

  const registration = await ensureServiceWorker();
  if (!registration) {
    return { ok: false, message: "Could not start the notification service." };
  }

  try {
    const keyBytes = urlBase64ToUint8Array(key);
    let existing = await registration.pushManager.getSubscription();
    // An old subscription made with a different server key can never receive pushes.
    if (existing && !usesServerKey(existing, keyBytes)) {
      await existing.unsubscribe().catch(() => false);
      existing = null;
    }
    const subscription =
      existing ??
      (await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: keyBytes,
      }));
    return await saveSubscription(subscription);
  } catch {
    return {
      ok: false,
      message: "Could not turn on notifications. Check that your browser allows them for this site.",
    };
  }
}

export async function disableCallNotifications(): Promise<void> {
  if (!pushSupported()) return;
  try {
    const registration = await navigator.serviceWorker.getRegistration("/");
    const subscription = await registration?.pushManager.getSubscription();
    if (!subscription) return;
    const endpoint = subscription.endpoint;
    try {
      const supabase = createClient();
      await supabase.rpc("delete_push_subscription", { p_endpoint: endpoint });
    } catch {
      // Still remove it locally so this browser stops receiving pushes.
    }
    await subscription.unsubscribe().catch(() => false);
  } catch {
    // Nothing to turn off.
  }
}

function callUrl(data: CallNotificationPayload): string {
  const params = new URLSearchParams({
    call: data.callId,
    from: data.fromUserId,
    name: data.fromName,
    conv: data.conversationId,
    video: data.video ? "1" : "0",
  });
  if (data.fromAvatarUrl) params.set("avatar", data.fromAvatarUrl);
  return `/chat?${params.toString()}`;
}

/** System notification for a call that arrives while the tab is in the background. */
export async function showIncomingCallNotification(data: CallNotificationPayload): Promise<void> {
  if (!pushSupported() || Notification.permission !== "granted") return;
  const title = `${data.fromName} is calling`;
  const body = data.video ? "Incoming video call" : "Incoming voice call";
  const url = callUrl(data);

  try {
    const registration = await navigator.serviceWorker.getRegistration("/");
    if (registration) {
      const options = {
        body,
        icon: "/icons/icon-192.png",
        badge: "/icons/icon-192.png",
        tag: `call-${data.callId}`,
        renotify: true,
        requireInteraction: true,
        vibrate: [400, 200, 400, 200, 600],
        data: { url, kind: "call", priority: "high" },
      } as NotificationOptions;
      await registration.showNotification(title, options);
      return;
    }
    const notification = new Notification(title, {
      body,
      icon: "/icons/icon-192.png",
      tag: `call-${data.callId}`,
    });
    notification.onclick = () => {
      window.focus();
      notification.close();
    };
  } catch {
    // The in-app overlay and ringtone still work.
  }
}

/** Close the system call notification for a call that was answered or ended. */
export async function closeCallNotification(callId: string): Promise<void> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  try {
    const registration = await navigator.serviceWorker.getRegistration("/");
    if (!registration) return;
    const notifications = await registration.getNotifications({ tag: `call-${callId}` });
    notifications.forEach((notification) => notification.close());
    // Some browsers ignore the tag filter, so clear any leftover call notifications.
    const all = await registration.getNotifications();
    all
      .filter((notification) => notification.tag.startsWith("call-"))
      .forEach((notification) => notification.close());
  } catch {
    // Notifications may not be supported here.
  }
}

/** Ask the server to push a new message alert to the other members' devices. */
export async function sendMessagePush(messageId: string): Promise<void> {
  try {
    const supabase = createClient();
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return;
    await fetch("/api/push/message", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ messageId }),
      keepalive: true,
    });
  } catch {
    // Realtime still delivers the message to open tabs.
  }
}

export type CallAlertResult = {
  sent: number;
  failed: number;
  targets: number;
  message?: string;
};

async function postCallAlert(
  body: Record<string, unknown>,
  keepalive: boolean,
): Promise<CallAlertResult> {
  const empty: CallAlertResult = { sent: 0, failed: 0, targets: 0 };
  try {
    const supabase = createClient();
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return empty;
    const response = await fetch("/api/push/call", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
      keepalive,
    });
    const answer = (await response.json().catch(() => ({}))) as {
      sent?: number;
      failed?: number;
      targets?: number;
      error?: string;
      detail?: string;
    };
    return {
      sent: Number(answer.sent) || 0,
      failed: Number(answer.failed) || 0,
      targets: Number(answer.targets) || 0,
      message: answer.error || answer.detail || undefined,
    };
  } catch {
    return empty;
  }
}

/** Wake the other person's phone for an incoming call. */
export async function sendCallAlert(
  calleeId: string,
  call: { callId: string; conversationId: string; video: boolean },
  keepalive = true,
): Promise<CallAlertResult> {
  return postCallAlert(
    {
      calleeId,
      callId: call.callId,
      conversationId: call.conversationId,
      video: call.video,
    },
    keepalive,
  );
}

/** Clear the ring alert on the other person's phone when the call ends. */
export async function sendCallCancelAlert(
  calleeId: string,
  callId: string,
  conversationId: string,
): Promise<void> {
  await postCallAlert({ calleeId, callId, conversationId, action: "cancel" }, true);
}

/** Send a test push to this account's saved devices and explain the result. */
export async function sendTestNotification(): Promise<{ ok: boolean; message: string }> {
  try {
    const supabase = createClient();
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return { ok: false, message: "Sign in again to test notifications." };
    const response = await fetch("/api/push/test", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
    const body = (await response.json().catch(() => ({}))) as {
      sent?: number;
      failed?: number;
      targets?: number;
      detail?: string;
      error?: string;
    };
    if (!response.ok) {
      return { ok: false, message: body.detail || body.error || "The test failed. Try again." };
    }
    if ((body.targets ?? 0) === 0) {
      return {
        ok: false,
        message: "This device is not saved yet. Turn notifications off and on again.",
      };
    }
    if ((body.sent ?? 0) > 0) {
      return { ok: true, message: "Test notification sent. Check your notification bar." };
    }
    return {
      ok: false,
      message: body.detail || "The push service did not accept the message.",
    };
  } catch {
    return { ok: false, message: "Could not reach the server. Check your connection." };
  }
}
