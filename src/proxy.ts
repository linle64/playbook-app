import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseEnv } from "@/lib/supabase/env";
import { isAdmin } from "@/lib/admin";
import { LOCALE_COOKIE, LOCALE_HEADER, isLocale, localeFromPath, matchLocale } from "@/lib/i18n/locales";

/**
 * Refreshes the Supabase auth cookie on every page request so server actions
 * always see a valid session. This is not an authorization layer: row level
 * security in Postgres is.
 */
export async function proxy(request: NextRequest) {
  // Language for this request: /ja/… or /zh/… prefix, then the saved choice, then the browser's.
  const cookieLocale = request.cookies.get(LOCALE_COOKIE)?.value;
  const locale =
    localeFromPath(request.nextUrl.pathname) ??
    (isLocale(cookieLocale) ? cookieLocale : matchLocale(request.headers.get("accept-language")));
  request.headers.set(LOCALE_HEADER, locale);

  let response = NextResponse.next({ request });
  const { url, key } = supabaseEnv();

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options);
      },
    },
  });

  // Touching the user refreshes an expired access token. Do not remove.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Arriving on /zh/welcome or /ja/welcome: keep that language for the app too.
  const pathLocale = localeFromPath(request.nextUrl.pathname);
  if (pathLocale && cookieLocale !== pathLocale) {
    response.cookies.set(LOCALE_COOKIE, pathLocale, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  }

  // Admin pages don't exist for anyone else: a plain 404, not a login prompt.
  const path = request.nextUrl.pathname;
  if ((path.startsWith("/admin") || path.startsWith("/api/admin")) && !isAdmin(user)) {
    return new NextResponse("Not found", { status: 404, headers: { "content-type": "text/plain" } });
  }

  return response;
}

export const config = {
  matcher: ["/((?!api/mcp|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|webmanifest)$).*)"],
};
