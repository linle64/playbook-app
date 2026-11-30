import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Per-user limits, counted in Postgres (consume_rate_limit) so they hold
 * across serverless instances. They protect the free Gemini quota from a
 * runaway script, not from a human typing.
 */
export const LIMITS = {
  /** Live matching: a pause in typing triggers one call. */
  match: { perMinute: 30, perDay: 1000 },
  /** AI split of a saved note, or one brain dump. */
  split: { perMinute: 10, perDay: 50 },
  /** Embedding a saved entry (includes catch-up of older entries). */
  embed: { perMinute: 30, perDay: 300 },
} as const;

export type LimitBucket = keyof typeof LIMITS;

/** True when the call may go ahead. Fails open on database errors: a broken counter must not break saving. */
export async function allow(supabase: SupabaseClient, bucket: LimitBucket): Promise<boolean> {
  const { perMinute, perDay } = LIMITS[bucket];
  const { data, error } = await supabase.rpc("consume_rate_limit", {
    bucket,
    per_minute: perMinute,
    per_day: perDay,
  });
  if (error) {
    console.warn(`consume_rate_limit failed: ${error.code}`);
    return true;
  }
  return data === true;
}
