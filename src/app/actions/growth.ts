"use server";

import { z } from "zod";
import { getServerSupabase } from "@/lib/supabase/server";
import { track } from "@/lib/events";
import type { ActionResult } from "./entries";
import { getServerCopy } from "@/lib/i18n/server";

async function authed() {
  const supabase = await getServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user ? { supabase, user } : null;
}

/** Someone opened the Pro panel (fake-door test). Counted once per user per day. */
export async function proClicked(): Promise<void> {
  const ctx = await authed();
  if (ctx) await track(ctx.supabase, "pro_click");
}

const emailSchema = z.email().max(254);

/** Joins the Pro waitlist. No payment, no account change. Duplicate emails are ignored. */
export async function joinProWaitlist(email: string): Promise<ActionResult<null>> {
  const parsed = emailSchema.safeParse(email.trim().toLowerCase());
  if (!parsed.success) return { ok: false, error: "invalid", message: (await getServerCopy()).errors.invalidEmail };
  const ctx = await authed();
  if (!ctx) return { ok: false, error: "unauthorized" };

  // Plain INSERT, not upsert: ON CONFLICT needs SELECT on the table, which
  // users deliberately don't have. An email already on the list (23505) is fine.
  const { error } = await ctx.supabase.from("pro_waitlist").insert({ email: parsed.data, user_id: ctx.user.id });
  if (error && error.code !== "23505") {
    console.warn(`pro_waitlist insert failed: ${error.code}`);
    return { ok: false, error: "failed" };
  }
  await track(ctx.supabase, "pro_email");
  return { ok: true, data: null };
}

/** Called after the 6-digit code turned an anonymous account into a permanent one. */
export async function emailLinked(): Promise<void> {
  const ctx = await authed();
  if (ctx && !ctx.user.is_anonymous && ctx.user.email) await track(ctx.supabase, "email_linked");
}
