import type { Metadata } from "next";

import { AuthShell } from "@/components/auth/auth-shell";
import { SetupRequired } from "@/components/auth/setup-required";
import { SignupForm } from "@/components/auth/signup-form";
import { getPublicSupabaseEnv } from "@/lib/env";

export const metadata: Metadata = {
  title: "Create account",
};

export default function SignupPage() {
  const { configured } = getPublicSupabaseEnv();

  return (
    <AuthShell>
      {configured ? <SignupForm /> : <SetupRequired compact />}
    </AuthShell>
  );
}
