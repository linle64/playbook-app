import type { Metadata } from "next";
import { getCopy, INTL_LOCALE, type Locale } from "./locales";

/** Landing page metadata, with hreflang links between the three language versions. */
export function welcomeMetadata(locale: Locale): Metadata {
  const copy = getCopy(locale);
  const title = `${copy.appName}: ${copy.welcome.title}`;
  return {
    title,
    description: copy.welcome.subtitle,
    openGraph: { title, description: copy.welcome.subtitle, type: "website", locale: INTL_LOCALE[locale].replace("-", "_") },
    alternates: {
      canonical: locale === "en" ? "/welcome" : `/${locale}/welcome`,
      languages: { "en-US": "/welcome", "zh-CN": "/zh/welcome", "ja-JP": "/ja/welcome", "x-default": "/welcome" },
    },
  };
}
