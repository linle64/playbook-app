import { z } from "zod";

export const DEFAULT_WEEKDAY = 0; // Sunday
export const DEFAULT_HOUR = 19;

export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;

export const reminderPrefsSchema = z.object({
  weekday: z.number().int().min(0).max(6),
  hour: z.number().int().min(0).max(23),
  timezone: z
    .string()
    .max(64)
    .refine((tz) => isValidTimeZone(tz), "Unknown time zone"),
});
export type ReminderPrefs = z.infer<typeof reminderPrefsSchema>;

export const pushSubscriptionSchema = z.object({
  endpoint: z.url().startsWith("https://").max(1000),
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
});
export type PushSubscriptionJSONStrict = z.infer<typeof pushSubscriptionSchema>;

export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** Weekday (0 = Sunday) and hour of `at` in the given time zone. */
export function localWeekdayHour(at: Date, timeZone: string): { weekday: number; hour: number } {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone, weekday: "short", hour: "numeric", hourCycle: "h23" }).formatToParts(at);
  const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(parts.find((p) => p.type === "weekday")!.value);
  const hour = Number(parts.find((p) => p.type === "hour")!.value);
  return { weekday, hour };
}

/**
 * A subscription is due when it's the chosen weekday and hour in the user's
 * time zone and nothing was sent in the last 6 days (so an hourly job that
 * runs twice in the same hour, or a retry, never double-sends).
 */
export function isDue(
  sub: { weekday: number; hour: number; timezone: string; last_sent_at: string | null },
  now: Date,
): boolean {
  const local = localWeekdayHour(now, isValidTimeZone(sub.timezone) ? sub.timezone : "UTC");
  if (local.weekday !== sub.weekday || local.hour !== sub.hour) return false;
  if (!sub.last_sent_at) return true;
  return now.getTime() - new Date(sub.last_sent_at).getTime() > 6 * 24 * 60 * 60 * 1000;
}

export function formatHour(hour: number): string {
  const h = hour % 12 === 0 ? 12 : hour % 12;
  return `${h}:00 ${hour < 12 ? "AM" : "PM"}`;
}
