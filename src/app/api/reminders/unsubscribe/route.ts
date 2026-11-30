import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { verifyUnsubscribe } from "@/lib/unsubscribe";

const params = z.object({ u: z.uuid(), t: z.string().min(10).max(100) });

/**
 * Turns off the weekly email for the user in a signed link. POST only, so
 * mail scanners that pre-fetch links (GET) can't unsubscribe anyone. Serves
 * both the /unsubscribe page and RFC 8058 one-click unsubscribe from mail apps.
 */
export async function POST(request: NextRequest) {
  const parsed = params.safeParse({
    u: request.nextUrl.searchParams.get("u"),
    t: request.nextUrl.searchParams.get("t"),
  });
  const secret = process.env.CRON_SECRET;
  if (!parsed.success || !secret || !verifyUnsubscribe(parsed.data.u, parsed.data.t, secret)) {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return NextResponse.json({ ok: false }, { status: 503 });

  // Service role: the person clicking isn't signed in. The signature limits this to one user's email setting.
  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await admin.from("email_reminders").update({ enabled: false }).eq("user_id", parsed.data.u);
  if (error) return NextResponse.json({ ok: false }, { status: 500 });
  return NextResponse.json({ ok: true });
}
