"use client";

import { useCallback, useEffect, useRef } from "react";

/**
 * Cloudflare Turnstile, used to get a captcha token for the auth calls that
 * Supabase protects (anonymous sign-in, sending a sign-in code).
 *
 * Runs in "interaction-only" mode: most people never see anything; a
 * challenge box appears only when Cloudflare finds the visitor suspicious.
 * Without NEXT_PUBLIC_TURNSTILE_SITE_KEY it is switched off and getToken()
 * resolves to undefined, so local dev and tests need no Cloudflare account.
 */
const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";
const SCRIPT_URL = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
const TOKEN_TIMEOUT_MS = 20_000;

type TurnstileApi = {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string;
  execute: (id: string) => void;
  reset: (id: string) => void;
  remove: (id: string) => void;
};
declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let scriptPromise: Promise<TurnstileApi> | null = null;
function loadScript(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  scriptPromise ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT_URL;
    script.async = true;
    script.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error("turnstile missing")));
    script.onerror = () => {
      scriptPromise = null;
      reject(new Error("turnstile failed to load"));
    };
    document.head.appendChild(script);
  });
  return scriptPromise;
}

export const isTurnstileEnabled = Boolean(SITE_KEY);

export function useTurnstile(): {
  /** Callback ref for an empty element; the challenge box renders there when needed. */
  mountChallenge: (el: HTMLElement | null) => void;
  /** A fresh single-use token, or undefined when Turnstile is off or failed. */
  getToken: () => Promise<string | undefined>;
} {
  const container = useRef<HTMLElement | null>(null);
  const widgetId = useRef<string | null>(null);
  const pending = useRef<((token: string | undefined) => void) | null>(null);

  const settle = (token: string | undefined) => {
    pending.current?.(token);
    pending.current = null;
  };

  const ensureWidget = useCallback(async (): Promise<string | null> => {
    if (widgetId.current) return widgetId.current;
    if (!container.current) return null;
    const api = await loadScript();
    widgetId.current = api.render(container.current, {
      sitekey: SITE_KEY,
      appearance: "interaction-only",
      execution: "execute",
      callback: (token: string) => settle(token),
      "error-callback": () => settle(undefined),
      "expired-callback": () => settle(undefined),
    });
    return widgetId.current;
  }, []);

  const getToken = useCallback(async (): Promise<string | undefined> => {
    if (!SITE_KEY) return undefined;
    try {
      const id = await ensureWidget();
      const api = window.turnstile;
      if (!id || !api) return undefined;
      settle(undefined); // drop any earlier request still waiting
      const token = new Promise<string | undefined>((resolve) => {
        pending.current = resolve;
        window.setTimeout(() => settle(undefined), TOKEN_TIMEOUT_MS);
      });
      api.reset(id); // tokens are single-use: start from a clean widget each time
      api.execute(id);
      return await token;
    } catch {
      return undefined;
    }
  }, [ensureWidget]);

  useEffect(
    () => () => {
      if (widgetId.current) window.turnstile?.remove(widgetId.current);
      widgetId.current = null;
    },
    [],
  );

  const mountChallenge = useCallback((el: HTMLElement | null) => {
    container.current = el;
  }, []);

  return { mountChallenge, getToken };
}
