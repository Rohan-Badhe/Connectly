"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Eye, EyeOff, KeyRound, Loader2 } from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { fieldLabelClass, inputClass, primaryButtonClass } from "@/components/ui/styles";
import { errorMessage } from "@/lib/data";
import { createClient } from "@/lib/supabase/client";

export function ResetPasswordForm() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
      setError("Use at least 8 characters with a letter and a number.");
      return;
    }
    if (password !== confirm) {
      setError("The two passwords do not match.");
      return;
    }

    setPending(true);
    try {
      const supabase = createClient();
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) {
        setError(
          updateError.message.toLowerCase().includes("session")
            ? "Your reset link has expired. Request a new one."
            : errorMessage(updateError),
        );
        return;
      }

      router.replace("/chat");
      router.refresh();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="animate-rise">
      <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-brand">Almost there</p>
      <h1 className="mt-3 text-[32px] font-semibold leading-tight tracking-[-0.04em] text-ink sm:text-[38px]">
        Choose a new password
      </h1>
      <p className="mt-3 text-[15px] leading-relaxed text-ink/55">
        Make it something you have not used before. You will stay signed in after saving.
      </p>

      <form onSubmit={handleSubmit} className="mt-8 space-y-5" noValidate>
        {error && <FormAlert>{error}</FormAlert>}

        <div>
          <label htmlFor="reset-password" className={fieldLabelClass}>
            New password
          </label>
          <div className="relative">
            <input
              id="reset-password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              placeholder="At least 8 characters"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className={`${inputClass} pr-12`}
              required
            />
            <button
              type="button"
              onClick={() => setShowPassword((visible) => !visible)}
              className="absolute right-2 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-full text-ink/40 transition hover:bg-ink/[0.05] hover:text-ink focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/20"
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
        </div>

        <div>
          <label htmlFor="reset-confirm" className={fieldLabelClass}>
            Confirm new password
          </label>
          <input
            id="reset-confirm"
            name="confirm-password"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            placeholder="Type it again"
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
            className={inputClass}
            required
          />
        </div>

        <div className="flex items-start gap-2 rounded-2xl bg-paper/70 px-4 py-3 text-xs leading-relaxed text-ink/55">
          <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-emerald-500" />
          Use 8 or more characters, including at least one letter and one number.
        </div>

        <button type="submit" disabled={pending} className={`${primaryButtonClass} w-full`}>
          {pending ? <Loader2 size={17} className="animate-spin" /> : <KeyRound size={16} />}
          {pending ? "Saving password…" : "Save new password"}
        </button>
      </form>

      <p className="mt-7 text-center text-sm text-ink/55">
        Link expired?{" "}
        <Link
          href="/forgot-password"
          className="font-semibold text-ink underline decoration-brand/40 decoration-2 underline-offset-4 hover:decoration-brand"
        >
          Request a new one
        </Link>
      </p>
    </div>
  );
}
