import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { WelcomeContent } from "../../welcome/WelcomeContent";
import { welcomeMetadata } from "@/lib/i18n/welcome-metadata";
import { isLocale } from "@/lib/i18n/locales";

/** /zh/welcome and /ja/welcome. The proxy sets the language from the URL prefix. */
export const dynamicParams = false;
export function generateStaticParams() {
  return [{ lang: "zh" }, { lang: "ja" }];
}

export async function generateMetadata({ params }: PageProps<"/[lang]/welcome">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? welcomeMetadata(lang) : {};
}

export default async function LocalizedWelcomePage({ params }: PageProps<"/[lang]/welcome">) {
  const { lang } = await params;
  if (!isLocale(lang) || lang === "en") notFound();
  return <WelcomeContent />;
}
