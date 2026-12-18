import { sendNotification, setVapidDetails } from "web-push";
import type { SupabaseClient } from "@supabase/supabase-js";

export type PushTarget = {
  endpoint: string;
  p256dh: string;
  auth_key: string;
};

export type VapidConfig = {
  publicKey: string;
  privateKey: string;
  subject: string;
};

function cleanEnv(value: string | undefined): string {
  return (value ?? "")
    .trim()
    .replace(/^["']+|["']+$/g, "")
    .trim();
}

/** Read the Web Push keys from the environment and fix the subject format. */
export function readVapidConfig(): VapidConfig | null {
  const publicKey = cleanEnv(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY);
  const privateKey = cleanEnv(process.env.VAPID_PRIVATE_KEY);
  if (!publicKey || !privateKey) return null;
  let subject = cleanEnv(process.env.VAPID_SUBJECT) || "mailto:connectly@example.com";
  // web-push throws when the subject is not a mailto: or https: URL.
  if (!/^(mailto:|https?:\/\/)/i.test(subject)) subject = `mailto:${subject}`;
  return { publicKey, privateKey, subject };
}

export function pushStatus(error: unknown): number {
  if (typeof error === "object" && error !== null && "statusCode" in error) {
    return Number((error as { statusCode: unknown }).statusCode) || 0;
  }
  return 0;
}

export type PushSendResult = {
  sent: number;
  failed: number;
  statuses: number[];
  deadEndpoints: string[];
  error?: string;
};

/**
 * Send one payload to many push subscriptions.
 * Expired subscriptions (404/410) are reported so the caller can remove them.
 * A bad key pair returns an error message instead of crashing the route.
 */
export async function sendPushToTargets(
  vapid: VapidConfig,
  targets: PushTarget[],
  payload: string,
  options: {
    TTL: number;
    urgency: "very-low" | "low" | "normal" | "high";
    /** Up to 32 URL-safe characters. A newer push with the same topic replaces an undelivered one. */
    topic?: string;
  },
): Promise<PushSendResult> {
  const result: PushSendResult = { sent: 0, failed: 0, statuses: [], deadEndpoints: [] };

  try {
    setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey);
  } catch {
    result.failed = targets.length;
    result.error =
      "The Web Push keys on the server are not valid. Check that the VAPID public and private keys on Vercel are one matching pair.";
    return result;
  }

  await Promise.all(
    targets.map(async (target) => {
      try {
        await sendNotification(
          { endpoint: target.endpoint, keys: { p256dh: target.p256dh, auth: target.auth_key } },
          payload,
          options,
        );
        result.sent += 1;
      } catch (caught) {
        result.failed += 1;
        const status = pushStatus(caught);
        result.statuses.push(status);
        if (status === 404 || status === 410) result.deadEndpoints.push(target.endpoint);
      }
    }),
  );

  return result;
}

/** Explain a failed push in plain words for the settings screen and the caller. */
export function pushFailureDetail(result: PushSendResult): string | undefined {
  if (result.sent > 0) return undefined;
  if (result.error) return result.error;
  if (result.statuses.some((status) => status === 401 || status === 403)) {
    return "The push service rejected the keys. Check that the VAPID public and private keys on Vercel are one matching pair.";
  }
  if (result.statuses.some((status) => status === 404 || status === 410)) {
    return "This device subscription has expired. Turn notifications off and on again.";
  }
  if (result.statuses.length > 0) {
    return `Push failed with status ${result.statuses.join(", ")}.`;
  }
  return undefined;
}

/** Remove subscriptions that the push service says no longer exist. */
export async function pruneDeadTargets(
  supabase: SupabaseClient,
  endpoints: string[],
): Promise<void> {
  for (const endpoint of endpoints) {
    try {
      await supabase.rpc("prune_push_subscription", { p_endpoint: endpoint });
    } catch {
      // The migration with prune_push_subscription may not have run yet.
    }
  }
}
