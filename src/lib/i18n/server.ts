import "server-only";
import { cookies, headers } from "next/headers";
import { LOCALE_COOKIE, LOCALE_HEADER, getCopy, isLocale, matchLocale, type Locale } from "./locales";
import type { Copy } from "./en";

/** Active locale for this request: proxy header, then cookie, then Accept-Language. */
export async function getRequestLocale(): Promise<Locale> {
  const h = await headers();
  const fromProxy = h.get(LOCALE_HEADER);
  if (isLocale(fromProxy)) return fromProxy;
  const fromCookie = (await cookies()).get(LOCALE_COOKIE)?.value;
  if (isLocale(fromCookie)) return fromCookie;
  return matchLocale(h.get("accept-language"));
}

export async function getServerCopy(): Promise<Copy> {
  return getCopy(await getRequestLocale());
}
