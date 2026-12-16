"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Loader2, MailCheck, UserPlus } from "lucide-react";
import { z } from "zod";

import { FormAlert } from "@/components/auth/form-alert";
import { fieldLabelClass, inputClass, primaryButtonClass } from "@/components/ui/styles";
import { errorMessage } from "@/lib/data";
import { getSiteUrl } from "@/lib/env";
import { createClient } from "@/lib/supabase/client";

const signupSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(2, "Display name must be at least 2 characters.")
    .max(60, "Display name must be 60 characters or fewer."),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_]{3,24}$/, "Username must be 3–24 characters: lowercase letters, numbers, or underscores."),
  email: z.email("Enter a valid email address.").trim(),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .regex(/[A-Za-z]/, "Password must include a letter.")
    .regex(/[0-9]/, "Password must include a number."),
});

type FieldErrors = Partial<Record<"displayName" | "username" | "email" | "password", string>>;

export function SignupForm() {
  const router = useRouter();
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [needsConfirmation, setNeedsConfirmation] = useState(false);
  const [resendState, setResendState] = useState<"idle" | "sending" | "sent">("idle");

  function redirectUrl(): string {
    const base = getSiteUrl() ?? window.location.origin;
    return `${base}/auth/callback?next=/chat`;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setFieldErrors({});

    const parsed = signupSchema.safeParse({ displayName, username, email, password });
    if (!parsed.success) {
      const nextErrors: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof FieldErrors;
        if (!nextErrors[key]) nextErrors[key] = issue.message;
      }
      setFieldErrors(nextErrors);
      return;
    }

    setPending(true);
    try {
      const supabase = createClient();
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: parsed.data.email,
        password: parsed.data.password,
        options: {
          emailRedirectTo: redirectUrl(),
          data: {
            display_name: parsed.data.displayName,
            username: parsed.data.username,
          },
        },
      });

      if (signUpError) {
        setError(errorMessage(signUpError));
        return;
      }

      if (data.session) {
        router.replace("/chat");
        router.refresh();
        return;
      }

      setNeedsConfirmation(true);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setPending(false);
    }
  }

  async function resendEmail() {
    setResendState("sending");
    try {
      const supabase = createClient();
      const { error: resendError } = await supabase.auth.resend({
        type: "signup",
        email: email.trim(),
        options: { emailRedirectTo: redirectUrl() },
      });
      if (resendError) {
        setError(errorMessage(resendError));
        setResendState("idle");
        return;
      }
      setResendState("sent");
    } catch (caught) {
      setError(errorMessage(caught));
      setResendState("idle");
    }
  }

  if (needsConfirmation) {
    return (
      <div className="animate-rise text-center">
        <span className="mx-auto grid size-16 place-items-center rounded-3xl bg-brand/10 text-brand">
          <MailCheck size={28} />
        </span>
        <h1 className="mt-6 text-[30px] font-semibold tracking-[-0.04em] text-ink">
          Check your inbox
        </h1>
        <p className="mx-auto mt-3 max-w-sm text-[15px] leading-relaxed text-ink/55">
          We sent a confirmation link to <span className="font-semibold text-ink">{email.trim()}</span>.
          Open it to activate your account and jump into Connectly.
        </p>
        {error && (
          <div className="mt-5 text-left">
            <FormAlert>{error}</FormAlert>
          </div>
        )}
        <button
          type="button"
          onClick={resendEmail}
          disabled={resendState === "sending"}
          className={`${primaryButtonClass} mt-7 w-full`}
        >
          {resendState === "sending" && <Loader2 size={17} className="animate-spin" />}
          {resendState === "sent" ? "Email sent again" : resendState === "sending" ? "Sending…" : "Resend confirmation email"}
        </button>
        <p className="mt-6 text-sm text-ink/55">
          Wrong address?{" "}
          <button
            type="button"
            onClick={() => {
              setNeedsConfirmation(false);
              setResendState("idle");
              setError(null);
            }}
            className="font-semibold text-ink underline decoration-brand/40 underline-offset-4"
          >
            Edit your details
          </button>
        </p>
      </div>
    );
  }

  return (
    <div className="animate-rise">
      <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-brand">Get started free</p>
      <h1 className="mt-3 text-[32px] font-semibold leading-tight tracking-[-0.04em] text-ink sm:text-[38px]">
        Create your account
      </h1>
      <p className="mt-3 text-[15px] leading-relaxed text-ink/55">
        No credit card. Just pick a name and start talking.
      </p>

      <form onSubmit={handleSubmit} className="mt-7 space-y-4" noValidate>
        {error && <FormAlert>{error}</FormAlert>}

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="signup-name" className={fieldLabelClass}>
              Display name
            </label>
            <input
              id="signup-name"
              name="name"
              type="text"
              autoComplete="name"
              placeholder="Maya Chen"
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              className={inputClass}
              aria-invalid={Boolean(fieldErrors.displayName)}
              required
            />
            {fieldErrors.displayName && (
              <p className="mt-1.5 text-xs text-red-600">{fieldErrors.displayName}</p>
            )}
          </div>
          <div>
            <label htmlFor="signup-username" className={fieldLabelClass}>
              Username
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[15px] text-ink/35">
                @
              </span>
              <input
                id="signup-username"
                name="username"
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="mayachen"
                value={username}
                onChange={(event) => setUsername(event.target.value.toLowerCase().replace(/\s+/g, ""))}
                className={`${inputClass} pl-8`}
                aria-invalid={Boolean(fieldErrors.username)}
                maxLength={24}
                required
              />
            </div>
            {fieldErrors.username && (
              <p className="mt-1.5 text-xs text-red-600">{fieldErrors.username}</p>
            )}
          </div>
        </div>

        <div>
          <label htmlFor="signup-email" className={fieldLabelClass}>
            Email address
          </label>
          <input
            id="signup-email"
            name="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            placeholder="you@example.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className={inputClass}
            aria-invalid={Boolean(fieldErrors.email)}
            required
          />
          {fieldErrors.email && <p className="mt-1.5 text-xs text-red-600">{fieldErrors.email}</p>}
        </div>

        <div>
          <label htmlFor="signup-password" className={fieldLabelClass}>
            Password
          </label>
          <div className="relative">
            <input
              id="signup-password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              placeholder="At least 8 characters"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className={`${inputClass} pr-12`}
              aria-invalid={Boolean(fieldErrors.password)}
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
          {fieldErrors.password ? (
            <p className="mt-1.5 text-xs text-red-600">{fieldErrors.password}</p>
          ) : (
            <p className="mt-1.5 text-xs text-ink/40">Use 8+ characters with a letter and a number.</p>
          )}
        </div>

        <button type="submit" disabled={pending} className={`${primaryButtonClass} mt-1 w-full`}>
          {pending ? <Loader2 size={17} className="animate-spin" /> : <UserPlus size={17} />}
          {pending ? "Creating your account…" : "Create free account"}
        </button>
      </form>

      <p className="mt-6 text-center text-xs leading-relaxed text-ink/40">
        By joining, you agree to keep conversations respectful. Your profile name and username are
        visible to other signed-in members.
      </p>

      <p className="mt-5 text-center text-sm text-ink/55">
        Already have an account?{" "}
        <Link
          href="/login"
          className="font-semibold text-ink underline decoration-brand/40 decoration-2 underline-offset-4 transition hover:decoration-brand"
        >
          Sign in
        </Link>
      </p>
    </div>
  );
}
