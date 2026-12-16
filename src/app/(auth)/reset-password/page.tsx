import type { Metadata } from "next";

import { AuthShell } from "@/components/auth/auth-shell";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";
import { SetupRequired } from "@/components/auth/setup-required";
import { getPublicSupabaseEnv } from "@/lib/env";

export const metadata: Metadata = {
  title: "Choose a new password",
};

export default function ResetPasswordPage() {
  const { configured } = getPublicSupabaseEnv();

  return (
    <AuthShell>
      {configured ? <ResetPasswordForm /> : <SetupRequired compact />}
    </AuthShell>
  );
}
