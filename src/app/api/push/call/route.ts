import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

import {
  pruneDeadTargets,
  pushFailureDetail,
  readVapidConfig,
  sendPushToTargets,
  type PushTarget,
} from "@/lib/push-server";

export const runtime = "nodejs";

type CallPushBody = {
  calleeId?: unknown;
  callId?: unknown;
  conversationId?: unknown;
  video?: unknown;
  action?: unknown;
};

function isUuid(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
  );
}

const NO_KEYS =
  "Push is not set up on this server. Add the VAPID keys on Vercel and redeploy.";

/**
 * Send a Web Push call alert to a callee's devices.
 * The caller sends their Supabase access token. The database RPC checks that
 * the caller and callee share a direct chat before it returns any targets.
 * action "cancel" sends a silent push so a closed phone clears the ring alert.
 */
export async function POST(request: Request) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  const vapid = readVapidConfig();

  if (!supabaseUrl || !supabaseKey || !vapid) {
    return NextResponse.json(
      { sent: 0, failed: 0, targets: 0, error: NO_KEYS },
      { status: 503 },
    );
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
  const cancel = body.action === "cancel";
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

  const { data: targets, error: targetError } = await supabase.rpc("get_call_push_targets", {
    p_callee_id: calleeId,
  });
  if (targetError) {
    const missing =
      targetError.code === "PGRST202" ||
      targetError.message.toLowerCase().includes("get_call_push_targets");
    return NextResponse.json(
      {
        sent: 0,
        failed: 0,
        targets: 0,
        error: missing
          ? "Run the Supabase SQL migration that adds call push."
          : "Could not read the other person's devices.",
      },
      { status: missing ? 503 : 500 },
    );
  }

  const rows = (targets ?? []) as PushTarget[];
  if (rows.length === 0) {
    return NextResponse.json({ sent: 0, failed: 0, targets: 0 });
  }

  // A stable topic per call (max 32 URL-safe characters).
  const callTopic = `call${callId.replace(/-/g, "").slice(0, 28)}`;

  if (cancel) {
    const result = await sendPushToTargets(
      vapid,
      rows,
      JSON.stringify({ type: "call-cancel", callId, priority: "high", seq: Date.now() }),
      { TTL: 60, urgency: "high", topic: callTopic },
    );
    await pruneDeadTargets(supabase, result.deadEndpoints);
    if (result.failed > 0) {
      console.error("Call cancel push failed:", result.statuses.join(","), result.error ?? "");
    }
    return NextResponse.json({
      sent: result.sent,
      failed: result.failed,
      targets: rows.length,
      detail: result.error,
    });
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("display_name, avatar_url")
    .eq("id", user.id)
    .maybeSingle();
  if (profileError || !profile) {
    return NextResponse.json(
      { sent: 0, failed: 0, targets: rows.length, error: "Could not read your profile." },
      { status: 500 },
    );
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
    kind: "call",
    priority: "high",
    callId,
    seq: Date.now(),
    title: `${callerName} is calling`,
    body: video ? "Incoming video call" : "Incoming voice call",
    url: `/chat?${params.toString()}`,
  });

  // High priority: the push service delivers the ring alert right away.
  const result = await sendPushToTargets(vapid, rows, payload, {
    TTL: 40,
    urgency: "high",
    topic: callTopic,
  });
  await pruneDeadTargets(supabase, result.deadEndpoints);

  if (result.failed > 0) {
    console.error("Call push failed:", result.statuses.join(","), result.error ?? "");
  }

  return NextResponse.json({
    sent: result.sent,
    failed: result.failed,
    targets: rows.length,
    error: result.error,
    detail: pushFailureDetail(result),
  });
}
