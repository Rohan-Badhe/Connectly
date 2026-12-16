import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";

import { createClient } from "@/lib/supabase/server";
import { sanitizeNextPath } from "@/lib/utils";

const OTP_TYPES = new Set<EmailOtpType>([
  "signup",
  "invite",
  "magiclink",
  "recovery",
  "email_change",
  "email",
]);

function isOtpType(value: string | null): value is EmailOtpType {
  return value !== null && OTP_TYPES.has(value as EmailOtpType);
}

/**
 * Handles Supabase email links (signup confirmation, password recovery and
 * email-change). Accepts either a PKCE `code` or a `token_hash` + `type` pair.
 * The token hash path works in any browser, so a link opened from a mail app
 * still signs the member in. Then it sends the member to the requested page.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type");

  const defaultNext = type === "recovery" ? "/reset-password" : "/chat";
  const next = sanitizeNextPath(searchParams.get("next") ?? defaultNext);

  const hasCode = Boolean(code);
  const hasOtp = Boolean(tokenHash && isOtpType(type));

  if (!hasCode && !hasOtp) {
    return NextResponse.redirect(new URL("/login?error=callback", origin));
  }

  try {
    const supabase = await createClient();
    const { error } = hasCode
      ? await supabase.auth.exchangeCodeForSession(code!)
      : await supabase.auth.verifyOtp({
          token_hash: tokenHash!,
          type: type as EmailOtpType,
        });

    if (error) {
      return NextResponse.redirect(new URL("/login?error=callback", origin));
    }

    return NextResponse.redirect(new URL(next, origin));
  } catch {
    return NextResponse.redirect(new URL("/login?error=config", origin));
  }
}
