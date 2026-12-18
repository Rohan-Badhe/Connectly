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

/**
 * Send a test Web Push to the signed-in user's own saved devices.
 * The response explains success or failure so the settings screen can show it.
 */
export async function POST(request: Request) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  const vapid = readVapidConfig();

  if (!supabaseUrl || !supabaseKey || !vapid) {
    return NextResponse.json(
      {
        sent: 0,
        failed: 0,
        targets: 0,
        detail: "The server is missing push keys. Add the VAPID keys on Vercel and redeploy.",
      },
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
    kind: "test",
    priority: "high",
    seq: Date.now(),
    title: "Connectly notifications work",
    body: "You will get alerts for calls and new messages on this device.",
    url: "/chat",
  });

  const result = await sendPushToTargets(vapid, rows, payload, {
    TTL: 120,
    urgency: "high",
    topic: `test-${(Date.now() % 1_000_000_000).toString(36)}`,
  });
  await pruneDeadTargets(supabase, result.deadEndpoints);

  if (result.failed > 0) {
    console.error("Test push failed:", result.statuses.join(","), result.error ?? "");
  }

  const detail = result.sent > 0 ? result.error : pushFailureDetail(result);
  return NextResponse.json({
    targets: rows.length,
    sent: result.sent,
    failed: result.failed,
    detail,
  });
}
