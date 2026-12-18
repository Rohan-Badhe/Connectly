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

function isUuid(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
  );
}

/**
 * Send a Web Push alert for a new message to the other members' devices.
 * The sender sends their Supabase access token and the new message id.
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
        error: "Push is not set up on this server. Add the VAPID keys on Vercel and redeploy.",
      },
      { status: 503 },
    );
  }

  const authHeader = request.headers.get("authorization") ?? "";
  const token = authHeader.toLowerCase().startsWith("bearer ") ? authHeader.slice(7).trim() : "";
  if (!token) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  let messageId: unknown;
  try {
    const body = (await request.json()) as { messageId?: unknown };
    messageId = body.messageId;
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }
  if (!isUuid(messageId)) {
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

  const { data: message, error: messageError } = await supabase
    .from("messages")
    .select("id, conversation_id, sender_id, body, kind, deleted_at")
    .eq("id", messageId)
    .maybeSingle();
  if (messageError) {
    const missingColumn =
      messageError.code === "42703" || messageError.message.toLowerCase().includes("kind");
    return NextResponse.json(
      {
        sent: 0,
        failed: 0,
        targets: 0,
        error: missingColumn
          ? "Run the latest Supabase SQL migration to turn on message notifications."
          : "Could not read the new message.",
      },
      { status: 503 },
    );
  }
  if (!message) {
    return NextResponse.json({ sent: 0, failed: 0, targets: 0 });
  }
  if (message.sender_id !== user.id || message.kind !== "text" || message.deleted_at) {
    return NextResponse.json({ sent: 0, failed: 0, targets: 0 });
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("display_name")
    .eq("id", user.id)
    .maybeSingle();

  const { data: conversation } = await supabase
    .from("conversations")
    .select("id, kind, title")
    .eq("id", message.conversation_id)
    .maybeSingle();

  const { count: attachmentCount } = await supabase
    .from("attachments")
    .select("id", { count: "exact", head: true })
    .eq("message_id", messageId);

  const { data: targets, error: targetError } = await supabase.rpc("get_push_targets", {
    p_conversation_id: message.conversation_id,
  });
  if (targetError) {
    const missing =
      targetError.code === "PGRST202" ||
      targetError.message.toLowerCase().includes("get_push_targets");
    return NextResponse.json(
      {
        sent: 0,
        failed: 0,
        targets: 0,
        error: missing
          ? "Run the 20261218000000 SQL migration."
          : "Could not read the other members' devices.",
      },
      { status: missing ? 503 : 500 },
    );
  }

  const rows = (targets ?? []) as PushTarget[];
  if (rows.length === 0) {
    return NextResponse.json({ sent: 0, failed: 0, targets: 0 });
  }

  const senderName = profile?.display_name || "Someone";
  const isGroup = conversation?.kind === "group";
  const title =
    isGroup && conversation?.title ? `${senderName} in ${conversation.title}` : senderName;

  const raw = String(message.body ?? "")
    .replace(/\s+/g, " ")
    .trim();
  let preview = raw.length > 140 ? `${raw.slice(0, 137).trimEnd()}…` : raw;
  if (!preview) {
    preview = (attachmentCount ?? 0) > 0 ? "Sent an attachment" : "New message";
  }

  const payload = JSON.stringify({
    type: "message",
    kind: "message",
    priority: "normal",
    conversationId: message.conversation_id,
    messageId,
    seq: Date.now(),
    title,
    body: preview,
    url: `/chat?conv=${message.conversation_id}`,
  });

  // One topic per chat so a burst of new messages replaces an undelivered
  // push instead of flooding the phone.
  const messageTopic = `msg${message.conversation_id.replace(/-/g, "").slice(0, 28)}`;
  const result = await sendPushToTargets(vapid, rows, payload, {
    TTL: 86_400,
    urgency: "normal",
    topic: messageTopic,
  });
  await pruneDeadTargets(supabase, result.deadEndpoints);

  if (result.failed > 0) {
    console.error("Message push failed:", result.statuses.join(","), result.error ?? "");
  }

  return NextResponse.json({
    sent: result.sent,
    failed: result.failed,
    targets: rows.length,
    error: result.error,
    detail: pushFailureDetail(result),
  });
}
