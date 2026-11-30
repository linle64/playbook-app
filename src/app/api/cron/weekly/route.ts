import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import * as webpush from "web-push";
import { isDue } from "@/lib/reminders";
import { getCopy, isLocale, type Locale } from "@/lib/i18n/locales";
import { reminderEmail, sendEmail } from "@/lib/email";
import { unsubscribeUrl } from "@/lib/unsubscribe";

/**
 * Sends the weekly "What did you figure out this week?" reminder, by web push
 * and by email. Called once an hour by a Supabase pg_cron job (see supabase/cron.sql) with
 * `Authorization: Bearer <CRON_SECRET>`. Each subscription is due at its own
 * weekday and hour in its own time zone.
 */
export async function POST(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const given = request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  if (!secret || given.length !== secret.length || !timingSafeEqual(Buffer.from(given), Buffer.from(secret))) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return NextResponse.json({ error: "not configured" }, { status: 503 });

  // Service role: reads every user's reminder settings. Never exposed to the browser.
  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const now = new Date();
  const [push, email] = await Promise.all([sendPush(admin, now), sendEmails(admin, now, secret, request.nextUrl.origin)]);
  return NextResponse.json({ ...push, email });
}

type Admin = SupabaseClient;

async function sendPush(admin: Admin, now: Date) {
  const vapidPublic = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const vapidPrivate = process.env.VAPID_PRIVATE_KEY;
  if (!vapidPublic || !vapidPrivate) return { push: "not configured" };
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || "mailto:noreply@example.com", vapidPublic, vapidPrivate);

  const { data: subs, error } = await admin
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth, timezone, weekday, hour, last_sent_at, locale")
    .eq("enabled", true)
    .limit(5000);
  // Error codes (e.g. 42501, PGRST301) carry no secrets and make setup problems diagnosable.
  if (error) return { push: "query failed", code: error.code };

  const due = (subs ?? []).filter((s) => isDue(s, now));
  const payloadFor = (locale: Locale) => {
    const copy = getCopy(locale);
    return JSON.stringify({ title: copy.reminder.pushTitle, body: copy.reminder.pushBody, url: "/?from=reminder" });
  };

  let sent = 0;
  let removed = 0;
  for (const sub of due) {
    try {
      await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, payloadFor(isLocale(sub.locale) ? sub.locale : "en"), {
        TTL: 60 * 60 * 12,
      });
      await admin.from("push_subscriptions").update({ last_sent_at: now.toISOString() }).eq("id", sub.id);
      sent++;
    } catch (err) {
      const status = (err as { statusCode?: number }).statusCode;
      // 404/410: the browser dropped the subscription. Anything else: try again next week.
      if (status === 404 || status === 410) {
        await admin.from("push_subscriptions").delete().eq("id", sub.id);
        removed++;
      }
    }
  }
  return { checked: subs?.length ?? 0, due: due.length, sent, removed };
}

async function sendEmails(admin: Admin, now: Date, secret: string, origin: string) {
  if (!process.env.RESEND_API_KEY) return { status: "not configured" };
  const appOrigin = process.env.APP_ORIGIN || origin;
  const { data: rows, error } = await admin
    .from("email_reminders")
    .select("user_id, timezone, weekday, hour, last_sent_at, locale")
    .eq("enabled", true)
    .limit(5000);
  if (error) return { status: "query failed", code: error.code };

  const due = (rows ?? []).filter((r) => isDue(r as Parameters<typeof isDue>[0], now));
  let sent = 0;
  let skipped = 0;
  for (const row of due as { user_id: string; locale: string }[]) {
    const copy = getCopy(isLocale(row.locale) ? row.locale : "en");
    const { data } = await admin.auth.admin.getUserById(row.user_id);
    const address = data.user?.email;
    // Only confirmed, non-anonymous addresses get mail.
    if (!address || data.user?.is_anonymous || !data.user?.email_confirmed_at) {
      skipped++;
      continue;
    }
    const unsubscribe = unsubscribeUrl(appOrigin, row.user_id, secret);
    const mail = reminderEmail(`${appOrigin}/?from=reminder`, unsubscribe, {
      subject: copy.reminder.emailSubject,
      body: copy.reminder.emailBody,
      cta: copy.reminder.emailCta,
      footer: copy.reminder.emailFooter,
      unsubscribe: copy.reminder.emailUnsubscribe,
    });
    const apiUnsubscribe = unsubscribe.replace("/unsubscribe?", "/api/reminders/unsubscribe?");
    const ok = await sendEmail({
      to: address,
      ...mail,
      // RFC 8058 one-click unsubscribe (Gmail / Apple Mail "Unsubscribe" button).
      headers: { "List-Unsubscribe": `<${apiUnsubscribe}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
    });
    if (ok) {
      await admin.from("email_reminders").update({ last_sent_at: now.toISOString() }).eq("user_id", row.user_id);
      sent++;
    }
  }
  return { checked: rows?.length ?? 0, due: due.length, sent, skipped };
}
