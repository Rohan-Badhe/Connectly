import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { sendNotification, setVapidDetails } from "web-push";

export const runtime = "nodejs";

type PushTarget = {
  endpoint: string;
  p256dh: string;
  auth_key: string;
};

type CallPushBody = {
  calleeId?: unknown;
  callId?: unknown;
  conversationId?: unknown;
  video?: unknown;
};

function isUuid(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
  );
}

/**
 * Send a Web Push call alert to a callee's devices.
 * The caller sends their Supabase access token. The database RPC checks that
 * the caller and callee share a direct chat before it returns any targets.
 */
export async function POST(request: Request) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  const subject = process.env.VAPID_SUBJECT?.trim() || "mailto:connectly@example.com";

  if (!supabaseUrl || !supabaseKey || !publicKey || !privateKey) {
    return NextResponse.json({ sent: 0, skipped: "not-configured" });
  }

  const authHeader = request.headers.get("authorization") ?? "";
  const token = authHeader.toLowerCase().startsWith("bearer ") ? authHeader.slice(7).trim() : "";
  if (!token) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  let body: CallPushBody;
  try {
    body = (await request.json()) as CallPushBody;
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }

  const { calleeId, callId, conversationId } = body;
  const video = Boolean(body.video);
  if (!isUuid(calleeId) || !isUuid(callId) || !isUuid(conversationId)) {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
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
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("display_name, avatar_url")
    .eq("id", user.id)
    .maybeSingle();
  if (profileError || !profile) {
    return NextResponse.json({ sent: 0 });
  }

  const { data: targets, error: targetError } = await supabase.rpc("get_call_push_targets", {
    p_callee_id: calleeId,
  });
  if (targetError) {
    const missing =
      targetError.code === "PGRST202" ||
      targetError.message.toLowerCase().includes("get_call_push_targets");
    return NextResponse.json(
      { sent: 0, error: missing ? "Run the call push SQL migration." : "Lookup failed." },
      { status: missing ? 503 : 500 },
    );
  }

  const rows = (targets ?? []) as PushTarget[];
  if (rows.length === 0) {
    return NextResponse.json({ sent: 0 });
  }

  const callerName = profile.display_name || "Someone";
  const params = new URLSearchParams({
    call: callId,
    from: user.id,
    name: callerName,
    conv: conversationId,
    video: video ? "1" : "0",
  });
  if (profile.avatar_url) params.set("avatar", profile.avatar_url);

  const payload = JSON.stringify({
    type: "call",
    callId,
    seq: Date.now(),
    title: `${callerName} is calling`,
    body: video ? "Incoming video call" : "Incoming voice call",
    url: `/chat?${params.toString()}`,
  });

  setVapidDetails(subject, publicKey, privateKey);

  let sent = 0;
  let failed = 0;
  await Promise.all(
    rows.map(async (row) => {
      try {
        await sendNotification(
          {
            endpoint: row.endpoint,
            keys: { p256dh: row.p256dh, auth: row.auth_key },
          },
          payload,
          { TTL: 40, urgency: "high" },
        );
        sent += 1;
      } catch (caught) {
        // Expired or blocked subscriptions are skipped. Realtime still rings open tabs.
        failed += 1;
        const status =
          typeof caught === "object" && caught !== null && "statusCode" in caught
            ? Number((caught as { statusCode: unknown }).statusCode) || 0
            : 0;
        console.error("Call push failed:", status, (caught as Error)?.message);
      }
    }),
  );

  return NextResponse.json({ sent, failed });
}
