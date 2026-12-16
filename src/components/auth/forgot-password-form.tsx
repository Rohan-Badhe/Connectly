"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft, Loader2, MailCheck, Send } from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { fieldLabelClass, inputClass, primaryButtonClass } from "@/components/ui/styles";
import { errorMessage } from "@/lib/data";
import { getSiteUrl } from "@/lib/env";
import { createClient } from "@/lib/supabase/client";

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!email.trim()) {
      setError("Enter the email linked to your account.");
      return;
    }

    setPending(true);
    try {
      const supabase = createClient();
      const base = getSiteUrl() ?? window.location.origin;
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${base}/auth/callback?next=/reset-password`,
      });

      if (resetError) {
        setError(errorMessage(resetError));
        return;
      }

      setSent(true);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setPending(false);
    }
  }

  if (sent) {
    return (
      <div className="animate-rise text-center">
        <span className="mx-auto grid size-16 place-items-center rounded-3xl bg-brand/10 text-brand">
          <MailCheck size={28} />
        </span>
        <h1 className="mt-6 text-[30px] font-semibold tracking-[-0.04em] text-ink">Check your email</h1>
        <p className="mx-auto mt-3 max-w-sm text-[15px] leading-relaxed text-ink/55">
          If an account exists for <span className="font-semibold text-ink">{email.trim()}</span>, a
          password reset link is on its way. The link expires after a short time.
        </p>
        <Link href="/login" className={`${primaryButtonClass} mt-7 w-full`}>
          <ArrowLeft size={16} /> Back to sign in
        </Link>
        <button
          type="button"
          onClick={() => setSent(false)}
          className="mt-5 text-sm font-medium text-ink/50 underline decoration-ink/20 underline-offset-4 hover:text-ink"
        >
          Use a different email
        </button>
      </div>
    );
  }

  return (
    <div className="animate-rise">
      <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-brand">Account help</p>
      <h1 className="mt-3 text-[32px] font-semibold leading-tight tracking-[-0.04em] text-ink sm:text-[38px]">
        Reset your password
      </h1>
      <p className="mt-3 text-[15px] leading-relaxed text-ink/55">
        Enter your email and we will send you a secure link to choose a new password.
      </p>

      <form onSubmit={handleSubmit} className="mt-8 space-y-5" noValidate>
        {error && <FormAlert>{error}</FormAlert>}
        <div>
          <label htmlFor="forgot-email" className={fieldLabelClass}>
            Email address
          </label>
          <input
            id="forgot-email"
            name="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            placeholder="you@example.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className={inputClass}
            required
          />
        </div>
        <button type="submit" disabled={pending} className={`${primaryButtonClass} w-full`}>
          {pending ? <Loader2 size={17} className="animate-spin" /> : <Send size={16} />}
          {pending ? "Sending link…" : "Send reset link"}
        </button>
      </form>

      <p className="mt-7 text-center text-sm text-ink/55">
        Remembered it?{" "}
        <Link
          href="/login"
          className="font-semibold text-ink underline decoration-brand/40 decoration-2 underline-offset-4 hover:decoration-brand"
        >
          Back to sign in
        </Link>
      </p>
    </div>
  );
}
