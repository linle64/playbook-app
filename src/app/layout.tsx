import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import "./globals.css";
import { Providers } from "./providers";
import { getCopy, INTL_LOCALE } from "@/lib/i18n/locales";
import { getRequestLocale } from "@/lib/i18n/server";
import {
  COLOR_MODE_COOKIE,
  DEFAULT_COLOR_MODE,
  THEME_COLOR,
  THEME_COLOR_MEDIA,
  isColorMode,
  type ColorMode,
} from "@/lib/appearance";

async function getRequestColorMode(): Promise<ColorMode> {
  const value = (await cookies()).get(COLOR_MODE_COOKIE)?.value;
  return isColorMode(value) ? value : DEFAULT_COLOR_MODE;
}

export async function generateMetadata(): Promise<Metadata> {
  const copy = getCopy(await getRequestLocale());
  return { title: copy.appName, description: copy.tagline };
}

export async function generateViewport(): Promise<Viewport> {
  const mode = await getRequestColorMode();
  return {
    width: "device-width",
    initialScale: 1,
    // Following the system: one tag per scheme, and the browser picks.
    themeColor:
      mode === "system"
        ? [
            { media: THEME_COLOR_MEDIA.light, color: THEME_COLOR.light },
            { media: THEME_COLOR_MEDIA.dark, color: THEME_COLOR.dark },
          ]
        : THEME_COLOR[mode],
    colorScheme: mode === "system" ? "light dark" : mode,
  };
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const [locale, mode] = await Promise.all([getRequestLocale(), getRequestColorMode()]);
  return (
    // data-theme here makes the first paint match a saved day/night choice; <Theme> keeps it in sync after.
    // Without one (system), the attribute is left off and the theme's light-dark() tokens follow the OS.
    <html lang={INTL_LOCALE[locale]} data-theme={mode === "system" ? undefined : mode}>
      <body>
        <Providers locale={locale} initialMode={mode}>
          {children}
        </Providers>
      </body>
    </html>
  );
}
