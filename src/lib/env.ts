export type PublicSupabaseEnv = {
  url: string | null;
  anonKey: string | null;
  configured: boolean;
};

/**
 * Reads the public Supabase settings. Returns `configured: false` instead of
 * throwing so pages can render a setup checklist when the env is missing.
 */
export function getPublicSupabaseEnv(): PublicSupabaseEnv {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || null;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() || null;

  return {
    url,
    anonKey,
    configured: Boolean(url && anonKey),
  };
}

export function requirePublicSupabaseEnv(): { url: string; anonKey: string } {
  const env = getPublicSupabaseEnv();

  if (!env.url || !env.anonKey) {
    throw new Error(
      "Supabase is not configured. Copy .env.example to .env.local and add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.",
    );
  }

  return { url: env.url, anonKey: env.anonKey };
}

export function getSiteUrl(): string | null {
  return process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/+$/, "") || null;
}
