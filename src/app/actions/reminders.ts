"use server";

import { getServerSupabase } from "@/lib/supabase/server";
import {
  pushSubscriptionSchema,
  reminderPrefsSchema,
  type PushSubscriptionJSONStrict,
  type ReminderPrefs,
} from "@/lib/reminders";
import type { ActionResult } from "./entries";
import { getRequestLocale, getServerCopy } from "@/lib/i18n/server";

async function authed() {
  const supabase = await getServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user ? { supabase, user } : null;
}

export type ReminderState = ReminderPrefs & { enabled: boolean };

/** Current settings for this browser's push subscription, or null if it has none. */
export async function getReminder(endpoint: string): Promise<ActionResult<ReminderState | null>> {
  const ctx = await authed();
  if (!ctx) return { ok: false, error: "unauthorized" };
  const { data, error } = await ctx.supabase
    .from("push_subscriptions")
    .select("weekday, hour, timezone, enabled")
    .eq("endpoint", endpoint)
    .maybeSingle();
  if (error) return { ok: false, error: "failed" };
  return { ok: true, data: data as ReminderState | null };
}

/** Saves (or updates) this browser's subscription with the chosen day and hour. */
export async function saveReminder(
  subscription: PushSubscriptionJSONStrict,
  prefs: ReminderPrefs,
): Promise<ActionResult<null>> {
  const sub = pushSubscriptionSchema.safeParse(subscription);
  const p = reminderPrefsSchema.safeParse(prefs);
  if (!sub.success || !p.success) return { ok: false, error: "invalid" };
  const ctx = await authed();
  if (!ctx) return { ok: false, error: "unauthorized" };

  const { error } = await ctx.supabase.from("push_subscriptions").upsert(
    {
      user_id: ctx.user.id,
      endpoint: sub.data.endpoint,
      p256dh: sub.data.keys.p256dh,
      auth: sub.data.keys.auth,
      weekday: p.data.weekday,
      hour: p.data.hour,
      timezone: p.data.timezone,
      enabled: true,
      locale: await getRequestLocale(),
    },
    { onConflict: "user_id,endpoint" },
  );
  if (error) return { ok: false, error: "failed" };
  return { ok: true, data: null };
}

export async function disableReminder(endpoint: string): Promise<ActionResult<null>> {
  const ctx = await authed();
  if (!ctx) return { ok: false, error: "unauthorized" };
  const { error } = await ctx.supabase.from("push_subscriptions").delete().eq("endpoint", endpoint);
  if (error) return { ok: false, error: "failed" };
  return { ok: true, data: null };
}

export type EmailReminderState = (ReminderPrefs & { enabled: boolean }) | null;

/** The signed-in user's email reminder, or null if they never set one. */
export async function getEmailReminder(): Promise<ActionResult<EmailReminderState>> {
  const ctx = await authed();
  if (!ctx) return { ok: false, error: "unauthorized" };
  const { data, error } = await ctx.supabase
    .from("email_reminders")
    .select("weekday, hour, timezone, enabled")
    .maybeSingle();
  if (error) return { ok: false, error: "failed" };
  return { ok: true, data: data as EmailReminderState };
}

/** Turns on (or updates) the weekly email. Only for accounts with a confirmed email. */
export async function saveEmailReminder(prefs: ReminderPrefs): Promise<ActionResult<null>> {
  const p = reminderPrefsSchema.safeParse(prefs);
  if (!p.success) return { ok: false, error: "invalid" };
  const ctx = await authed();
  if (!ctx) return { ok: false, error: "unauthorized" };
  if (ctx.user.is_anonymous || !ctx.user.email || !ctx.user.email_confirmed_at) {
    return { ok: false, error: "invalid", message: (await getServerCopy()).errors.addEmailFirst };
  }
  const { error } = await ctx.supabase
    .from("email_reminders")
    .upsert({ user_id: ctx.user.id, ...p.data, enabled: true, locale: await getRequestLocale() }, { onConflict: "user_id" });
  if (error) return { ok: false, error: "failed" };
  return { ok: true, data: null };
}

export async function disableEmailReminder(): Promise<ActionResult<null>> {
  const ctx = await authed();
  if (!ctx) return { ok: false, error: "unauthorized" };
  const { error } = await ctx.supabase.from("email_reminders").update({ enabled: false }).eq("user_id", ctx.user.id);
  if (error) return { ok: false, error: "failed" };
  return { ok: true, data: null };
}
