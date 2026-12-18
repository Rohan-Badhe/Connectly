import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { sendNotification, setVapidDetails } from "web-push";

export const runtime = "nodejs";

type PushTarget = {
  endpoint: string;
  p256dh: string;
  auth_key: string;
};

function pushStatus(error: unknown): number {
  if (typeof error === "object" && error !== null && "statusCode" in error) {
    return Number((error as { statusCode: unknown }).statusCode) || 0;
  }
  return 0;
}

/**
 * Send a test Web Push to the signed-in user's own saved devices.
 * The response explains success or failure so the settings screen can show it.
 */
export async function POST(request: Request) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  const subject = process.env.VAPID_SUBJECT?.trim() || "mailto:connectly@example.com";

  if (!supabaseUrl || !supabaseKey || !publicKey || !privateKey) {
    return NextResponse.json(
      { sent: 0, failed: 0, targets: 0, detail: "The server is missing push keys. Add the VAPID keys on Vercel and redeploy." },
      { status: 503 },
    );
  }

  const authHeader = request.headers.get("authorization") ?? "";
  const token = authHeader.toLowerCase().startsWith("bearer ") ? authHeader.slice(7).trim() : "";
  if (!token) {
    return NextResponse.json({ error: "Not authenticated", detail: "Sign in again." }, { status: 401 });
  }

  const supabase = createClient(supabaseUrl, supabaseKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser(token);
  if (userError || !user) {
    return NextResponse.json({ error: "Not authenticated", detail: "Sign in again." }, { status: 401 });
  }

  const { data: targets, error: targetError } = await supabase.rpc("get_my_push_targets");
  if (targetError) {
    const missing =
      targetError.code === "PGRST202" ||
      targetError.message.toLowerCase().includes("get_my_push_targets");
    return NextResponse.json(
      {
        sent: 0,
        failed: 0,
        targets: 0,
        detail: missing
          ? "Run the latest Supabase SQL migration first."
          : "Could not read this device from the database.",
      },
      { status: missing ? 503 : 500 },
    );
  }

  const rows = (targets ?? []) as PushTarget[];
  if (rows.length === 0) {
    return NextResponse.json({ sent: 0, failed: 0, targets: 0 });
  }

  const payload = JSON.stringify({
    type: "test",
    seq: Date.now(),
    title: "Connectly notifications work",
    body: "You will get alerts for calls and new messages on this device.",
    url: "/chat",
  });

  setVapidDetails(subject, publicKey, privateKey);

  let sent = 0;
  const statuses: number[] = [];
  await Promise.all(
    rows.map(async (row) => {
      try {
        await sendNotification(
          {
            endpoint: row.endpoint,
            keys: { p256dh: row.p256dh, auth: row.auth_key },
          },
          payload,
          { TTL: 120, urgency: "high" },
        );
        sent += 1;
      } catch (caught) {
        const status = pushStatus(caught);
        statuses.push(status);
        console.error("Test push failed:", status, (caught as Error)?.message);
      }
    }),
  );

  let detail: string | undefined;
  if (sent === 0) {
    if (statuses.includes(403) || statuses.includes(401)) {
      detail = "The push service rejected the keys. Check that the VAPID public and private keys on Vercel are one matching pair.";
    } else if (statuses.includes(404) || statuses.includes(410)) {
      detail = "This device subscription has expired. Turn notifications off and on again.";
    } else if (statuses.length > 0) {
      detail = `Push failed with status ${statuses.join(", ")}.`;
    }
  }

  return NextResponse.json({ targets: rows.length, sent, failed: statuses.length, detail });
}
