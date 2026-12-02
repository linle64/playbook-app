"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { Theme } from "@astryxdesign/core/theme";
import { LinkProvider } from "@astryxdesign/core/Link";
import { LayerProvider } from "@astryxdesign/core/Layer";
import { themes, defaultThemeSlug } from "../astryx-themes";
import { LocaleProvider } from "@/lib/i18n/client";
import { MotionConfig } from "motion/react";
import type { Locale } from "@/lib/i18n/locales";
import { COLOR_MODE_COOKIE, THEME_COLOR, THEME_COLOR_MEDIA, type ColorMode, type ResolvedColorMode } from "@/lib/appearance";

/**
 * Browser chrome color after a switch. Following the system, the page may have one tag per
 * scheme (each keeps its own color) or a single tag from an earlier choice (takes the OS
 * scheme now). A day/night choice paints every tag the same.
 */
function syncThemeColor(mode: ColorMode) {
  const systemMode: ResolvedColorMode = window.matchMedia(THEME_COLOR_MEDIA.dark).matches ? "dark" : "light";
  for (const meta of document.querySelectorAll('meta[name="theme-color"]')) {
    const media = meta.getAttribute("media");
    const resolved: ResolvedColorMode =
      mode !== "system" ? mode : media === THEME_COLOR_MEDIA.dark ? "dark" : media === THEME_COLOR_MEDIA.light ? "light" : systemMode;
    meta.setAttribute("content", THEME_COLOR[resolved]);
  }
}

type ColorModeContextValue = { mode: ColorMode; setMode: (m: ColorMode) => void };
const ColorModeContext = createContext<ColorModeContextValue | null>(null);

/** Day/night switch for the whole app. */
export function useColorMode(): ColorModeContextValue {
  const ctx = useContext(ColorModeContext);
  if (!ctx) throw new Error("useColorMode must be used inside <Providers>");
  return ctx;
}

export function Providers({ children, locale, initialMode }: { children: ReactNode; locale: Locale; initialMode: ColorMode }) {
  const [mode, setModeState] = useState<ColorMode>(initialMode);
  const setMode = useCallback((next: ColorMode) => {
    setModeState(next);
    // A year; read by the root layout so the next page load paints in the same mode.
    document.cookie = `${COLOR_MODE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
    syncThemeColor(next);
  }, []);
  const colorMode = useMemo(() => ({ mode, setMode }), [mode, setMode]);

  // Service worker: offline shell + weekly reminder. Production only, so dev
  // never serves stale cached chunks.
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
    }
  }, []);

  return (
    <ColorModeContext.Provider value={colorMode}>
      <Theme theme={themes[defaultThemeSlug]} mode={mode}>
        <LocaleProvider initialLocale={locale}>
          <LinkProvider component={Link}>
            {/* Animations turn into instant changes when the OS asks for reduced motion. */}
            <MotionConfig reducedMotion="user">
              <LayerProvider toast={{ position: "topEnd" }}>{children}</LayerProvider>
            </MotionConfig>
          </LinkProvider>
        </LocaleProvider>
      </Theme>
    </ColorModeContext.Provider>
  );
}
