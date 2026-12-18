import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { sendNotification, setVapidDetails } from "web-push";

export const runtime = "nodejs";

type PushTarget = {
  endpoint: string;
  p256dh: string;
  auth_key: string;
};

function isUuid(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
  );
}

function pushStatus(error: unknown): number {
  if (typeof error === "object" && error !== null && "statusCode" in error) {
    return Number((error as { statusCode: unknown }).statusCode) || 0;
  }
  return 0;
}

/**
 * Send a Web Push alert for a new message to the other members' devices.
 * The sender sends their Supabase access token and the new message id.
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
  if (messageError || !message) {
    return NextResponse.json({ sent: 0 });
  }
  if (message.sender_id !== user.id || message.kind !== "text" || message.deleted_at) {
    return NextResponse.json({ sent: 0 });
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
      { sent: 0, error: missing ? "Run the 20261218000000 SQL migration." : "Lookup failed." },
      { status: missing ? 503 : 500 },
    );
  }

  const rows = (targets ?? []) as PushTarget[];
  if (rows.length === 0) {
    return NextResponse.json({ sent: 0 });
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
    conversationId: message.conversation_id,
    messageId,
    seq: Date.now(),
    title,
    body: preview,
    url: `/chat?conv=${message.conversation_id}`,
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
          { TTL: 86_400, urgency: "normal" },
        );
        sent += 1;
      } catch (caught) {
        failed += 1;
        console.error("Message push failed:", pushStatus(caught), (caught as Error)?.message);
      }
    }),
  );

  return NextResponse.json({ sent, failed });
}
