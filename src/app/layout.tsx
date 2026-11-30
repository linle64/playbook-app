import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Providers } from "./providers";
import { getCopy, INTL_LOCALE } from "@/lib/i18n/locales";
import { getRequestLocale } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const copy = getCopy(await getRequestLocale());
  return { title: copy.appName, description: copy.tagline };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#111111" },
  ],
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const locale = await getRequestLocale();
  return (
    <html lang={INTL_LOCALE[locale]}>
      <body>
        <Providers locale={locale}>{children}</Providers>
      </body>
    </html>
  );
}
