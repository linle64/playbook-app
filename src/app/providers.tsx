"use client";

import { useEffect, type ReactNode } from "react";
import Link from "next/link";
import { Theme } from "@astryxdesign/core/theme";
import { LinkProvider } from "@astryxdesign/core/Link";
import { LayerProvider } from "@astryxdesign/core/Layer";
import { themes, defaultThemeSlug, themeModes } from "../astryx-themes";
import { LocaleProvider } from "@/lib/i18n/client";
import { MotionConfig } from "motion/react";
import type { Locale } from "@/lib/i18n/locales";

export function Providers({ children, locale }: { children: ReactNode; locale: Locale }) {
  // Service worker: offline shell + weekly reminder. Production only, so dev
  // never serves stale cached chunks.
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
    }
  }, []);

  return (
    <Theme theme={themes[defaultThemeSlug]} mode={themeModes[defaultThemeSlug] ?? "system"}>
      <LocaleProvider initialLocale={locale}>
        <LinkProvider component={Link}>
          {/* Animations turn into instant changes when the OS asks for reduced motion. */}
          <MotionConfig reducedMotion="user">
            <LayerProvider toast={{ position: "topEnd" }}>{children}</LayerProvider>
          </MotionConfig>
        </LinkProvider>
      </LocaleProvider>
    </Theme>
  );
}
