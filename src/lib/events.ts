import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * First-party validation counters (G2). Only an event name and a one-way hash
 * of the user id are stored; never entry text. Dedupe rules live in the
 * track_event() SQL function. Failures are swallowed: counting must never
 * break the product.
 */
export type EventName =
  | "match_shown"
  | "used_again"
  | "email_linked"
  | "pro_click"
  | "pro_email"
  | "ai_fallback"
  | "search_fallback";

export async function track(supabase: SupabaseClient, name: EventName): Promise<void> {
  const { error } = await supabase.rpc("track_event", { event_name: name });
  if (error) console.warn(`track_event failed: ${error.code}`);
}

/** first_entry / fifth_entry, from the user's current entry count. */
export async function trackEntryMilestones(supabase: SupabaseClient): Promise<void> {
  const { error } = await supabase.rpc("track_entry_milestones");
  if (error) console.warn(`track_entry_milestones failed: ${error.code}`);
}

/** week2_return when the account is 7–14 days old. Called on page load. */
export async function trackVisit(supabase: SupabaseClient): Promise<void> {
  const { error } = await supabase.rpc("track_visit");
  if (error) console.warn(`track_visit failed: ${error.code}`);
}
