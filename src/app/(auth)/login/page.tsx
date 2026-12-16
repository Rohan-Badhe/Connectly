import type { Metadata } from "next";

import { AuthShell } from "@/components/auth/auth-shell";
import { LoginForm } from "@/components/auth/login-form";
import { SetupRequired } from "@/components/auth/setup-required";
import { getPublicSupabaseEnv } from "@/lib/env";

export const metadata: Metadata = {
  title: "Sign in",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const params = await searchParams;
  const { configured } = getPublicSupabaseEnv();

  return (
    <AuthShell>
      {configured ? (
        <LoginForm nextPath={params.next} initialError={params.error} />
      ) : (
        <SetupRequired compact />
      )}
    </AuthShell>
  );
}
