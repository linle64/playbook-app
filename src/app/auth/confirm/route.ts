import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { getServerSupabase } from "@/lib/supabase/server";
import { track } from "@/lib/events";

const OTP_TYPES: EmailOtpType[] = ["magiclink", "email", "email_change", "signup", "invite", "recovery"];

/**
 * Landing point for every email link (magic link sign-in and "add email to
 * this anonymous account"). Supports both link styles:
 *  - token_hash + type (recommended, works when the link opens in another browser)
 *  - code (PKCE default; must open in the browser that requested it)
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const code = searchParams.get("code");

  const supabase = await getServerSupabase();
  let ok = false;

  if (tokenHash && type && OTP_TYPES.includes(type)) {
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
    ok = !error;
  } else if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    ok = !error;
  }

  if (ok && type === "email_change") await track(supabase, "email_linked");

  // Only ever redirect inside this app.
  return NextResponse.redirect(new URL(ok ? "/?linked=1" : "/login?error=link", origin));
}
