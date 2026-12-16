"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Loader2, LogIn } from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { fieldLabelClass, inputClass, primaryButtonClass } from "@/components/ui/styles";
import { errorMessage } from "@/lib/data";
import { createClient } from "@/lib/supabase/client";
import { sanitizeNextPath } from "@/lib/utils";

const ERROR_COPY: Record<string, string> = {
  callback: "That sign-in link is invalid or has expired. Request a new one and try again.",
  config: "Supabase is not configured. Add your project settings to .env.local first.",
  missing: "Enter your email and password to continue.",
};

export function LoginForm({
  nextPath,
  initialError,
}: {
  nextPath?: string;
  initialError?: string;
}) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(
    initialError ? ERROR_COPY[initialError] ?? ERROR_COPY.callback : null,
  );
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!email.trim() || !password) {
      setError("Enter your email and password.");
      return;
    }

    setPending(true);
    try {
      const supabase = createClient();
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (signInError) {
        setError(errorMessage(signInError));
        return;
      }

      router.replace(sanitizeNextPath(nextPath));
      router.refresh();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="animate-rise">
      <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-brand">Welcome back</p>
      <h1 className="mt-3 text-[32px] font-semibold leading-tight tracking-[-0.04em] text-ink sm:text-[38px]">
        Sign in to Connectly
      </h1>
      <p className="mt-3 text-[15px] leading-relaxed text-ink/55">
        Your chats, groups, and shared files are waiting.
      </p>

      <form onSubmit={handleSubmit} className="mt-8 space-y-5" noValidate>
        {error && <FormAlert>{error}</FormAlert>}

        <div>
          <label htmlFor="login-email" className={fieldLabelClass}>
            Email address
          </label>
          <input
            id="login-email"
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

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label htmlFor="login-password" className="text-[13px] font-medium text-ink/70">
              Password
            </label>
            <Link
              href="/forgot-password"
              className="text-[13px] font-medium text-brand transition hover:text-brand-strong"
            >
              Forgot password?
            </Link>
          </div>
          <div className="relative">
            <input
              id="login-password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              placeholder="Enter your password"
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

        <button type="submit" disabled={pending} className={`${primaryButtonClass} w-full`}>
          {pending ? <Loader2 size={17} className="animate-spin" /> : <LogIn size={17} />}
          {pending ? "Signing in…" : "Sign in"}
        </button>
      </form>

      <p className="mt-7 text-center text-sm text-ink/55">
        New to Connectly?{" "}
        <Link
          href="/signup"
          className="font-semibold text-ink underline decoration-brand/40 decoration-2 underline-offset-4 transition hover:decoration-brand"
        >
          Create a free account
        </Link>
      </p>
    </div>
  );
}
