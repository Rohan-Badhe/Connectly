import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { SetupRequired } from "@/components/auth/setup-required";
import { ChatApp } from "@/components/chat/chat-app";
import { getPublicSupabaseEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Messages",
};

export default async function ChatPage() {
  const { configured } = getPublicSupabaseEnv();

  if (!configured) {
    return (
      <main className="min-h-dvh bg-paper px-5 py-12 sm:px-8 sm:py-16">
        <SetupRequired />
      </main>
    );
  }

  // The proxy already checks this. Keep a server-side check as a second guard
  // so the page never renders the workspace without a verified session.
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?next=/chat");
  }

  return <ChatApp />;
}
