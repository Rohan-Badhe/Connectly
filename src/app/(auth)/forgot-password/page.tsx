import type { Metadata } from "next";

import { AuthShell } from "@/components/auth/auth-shell";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";
import { SetupRequired } from "@/components/auth/setup-required";
import { getPublicSupabaseEnv } from "@/lib/env";

export const metadata: Metadata = {
  title: "Reset password",
};

export default function ForgotPasswordPage() {
  const { configured } = getPublicSupabaseEnv();

  return (
    <AuthShell>
      {configured ? <ForgotPasswordForm /> : <SetupRequired compact />}
    </AuthShell>
  );
}
