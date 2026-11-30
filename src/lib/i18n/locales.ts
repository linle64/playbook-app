import { en, type Copy } from "./en";
import { zh } from "./zh";
import { ja } from "./ja";

export const LOCALES = ["en", "zh", "ja"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "en";
export const LOCALE_COOKIE = "pb_locale";
/** Set by the proxy on every request so server code knows the active language. */
export const LOCALE_HEADER = "x-pb-locale";

const DICTIONARIES: Record<Locale, Copy> = { en, zh, ja };

export function getCopy(locale: Locale): Copy {
  return DICTIONARIES[locale] ?? en;
}

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (LOCALES as readonly string[]).includes(value);
}

/** BCP 47 tag for Intl formatting and <html lang>. */
export const INTL_LOCALE: Record<Locale, string> = { en: "en-US", zh: "zh-CN", ja: "ja-JP" };

/**
 * Best match for an Accept-Language header (or navigator.languages joined).
 * Any Chinese variant maps to Simplified Chinese for now.
 */
export function matchLocale(acceptLanguage: string | null | undefined): Locale {
  if (!acceptLanguage) return DEFAULT_LOCALE;
  const ranked = acceptLanguage
    .split(",")
    .map((part) => {
      const [tag, q] = part.trim().split(";q=");
      return { tag: tag.toLowerCase(), q: q ? Number(q) : 1 };
    })
    .filter((x) => x.tag && !Number.isNaN(x.q))
    .sort((a, b) => b.q - a.q);
  for (const { tag } of ranked) {
    const base = tag.split("-")[0];
    if (isLocale(base)) return base;
  }
  return DEFAULT_LOCALE;
}

/** Locale from a URL prefix like /ja/welcome, or null. */
export function localeFromPath(pathname: string): Locale | null {
  const first = pathname.split("/")[1];
  return isLocale(first) && first !== DEFAULT_LOCALE ? first : null;
}
