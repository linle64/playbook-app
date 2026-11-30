"use client";

import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { getBrowserSupabase } from "@/lib/supabase/browser";

export type SessionState =
  | { status: "loading" }
  | { status: "signed-out" }
  | { status: "error" }
  | { status: "ready"; user: User; isAnonymous: boolean; email: string | null };

function toState(user: User): SessionState {
  return { status: "ready", user, isAnonymous: user.is_anonymous ?? false, email: user.email ?? null };
}

/**
 * Starts an anonymous session on first visit so the user can write their
 * first entry without signing up. Requires "Allow anonymous sign-ins" in the
 * Supabase Auth settings.
 */
export function useSession({
  createAnonymous = true,
  getCaptchaToken,
}: {
  createAnonymous?: boolean;
  /** Turnstile token for Supabase's captcha protection; must be stable (useCallback). */
  getCaptchaToken?: () => Promise<string | undefined>;
} = {}): SessionState {
  const [state, setState] = useState<SessionState>({ status: "loading" });

  useEffect(() => {
    const supabase = getBrowserSupabase();
    let cancelled = false;

    (async () => {
      const { data } = await supabase.auth.getUser();
      if (cancelled) return;
      if (data.user) {
        setState(toState(data.user));
        return;
      }
      if (!createAnonymous) {
        setState({ status: "signed-out" });
        return;
      }
      const captchaToken = await getCaptchaToken?.();
      if (cancelled) return;
      const { data: anon, error } = await supabase.auth.signInAnonymously(
        captchaToken ? { options: { captchaToken } } : undefined,
      );
      if (cancelled) return;
      setState(anon.user && !error ? toState(anon.user) : { status: "error" });
    })();

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!cancelled && session?.user) setState(toState(session.user));
    });

    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, [createAnonymous, getCaptchaToken]);

  return state;
}
