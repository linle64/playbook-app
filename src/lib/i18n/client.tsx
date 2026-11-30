"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { InternationalizationProvider } from "@astryxdesign/core/i18n";
import zhCN from "@astryxdesign/core/locales/zh-CN.generated.js";
import jaJP from "@astryxdesign/core/locales/ja-JP.generated.js";
import { INTL_LOCALE, LOCALE_COOKIE, getCopy, type Locale } from "./locales";
import type { Copy } from "./en";
import { formatDate } from "@/lib/format";

type LocaleContextValue = { locale: Locale; copy: Copy; setLocale: (l: Locale) => void };
const LocaleContext = createContext<LocaleContextValue | null>(null);

/** Astryx's own component strings (Optional, Required, Close…) follow the app language. */
const ASTRYX_MESSAGES = { "zh-CN": zhCN, "ja-JP": jaJP };

export function LocaleProvider({ initialLocale, children }: { initialLocale: Locale; children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(initialLocale);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    // A year; read by the proxy so the server renders the same language next time.
    document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
    document.documentElement.lang = INTL_LOCALE[next];
  }, []);

  const value = useMemo(() => ({ locale, copy: getCopy(locale), setLocale }), [locale, setLocale]);
  return (
    <LocaleContext.Provider value={value}>
      <InternationalizationProvider locale={INTL_LOCALE[locale]} messages={ASTRYX_MESSAGES}>
        {children}
      </InternationalizationProvider>
    </LocaleContext.Provider>
  );
}

function useLocaleContext(): LocaleContextValue {
  const ctx = useContext(LocaleContext);
  if (!ctx) throw new Error("useCopy must be used inside <LocaleProvider>");
  return ctx;
}

/** All user-facing text for the active language. */
export function useCopy(): Copy {
  return useLocaleContext().copy;
}

/** formatDate bound to the active language. */
export function useFormatDate(): (iso: string) => string {
  const { locale } = useLocaleContext();
  return useCallback((iso: string) => formatDate(iso, new Date(), INTL_LOCALE[locale]), [locale]);
}

export function useLocale(): { locale: Locale; intl: string; setLocale: (l: Locale) => void } {
  const { locale, setLocale } = useLocaleContext();
  return { locale, intl: INTL_LOCALE[locale], setLocale };
}
