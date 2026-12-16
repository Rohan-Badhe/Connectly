"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

import { requirePublicSupabaseEnv } from "@/lib/env";

let browserClient: SupabaseClient | undefined;

/**
 * One browser client per tab. It stores the session in cookies through
 * @supabase/ssr so Next.js route handlers and the proxy can read it.
 */
export function createClient(): SupabaseClient {
  if (!browserClient) {
    const { url, anonKey } = requirePublicSupabaseEnv();
    browserClient = createBrowserClient(url, anonKey);
  }

  return browserClient;
}
