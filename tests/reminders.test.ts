import { describe, expect, it } from "vitest";
import { formatHour, isDue, isValidTimeZone, localWeekdayHour, reminderPrefsSchema } from "@/lib/reminders";

describe("localWeekdayHour", () => {
  it("converts to the user's time zone", () => {
    const at = new Date("2026-11-29T10:30:00Z"); // Sunday 10:30 UTC
    expect(localWeekdayHour(at, "UTC")).toEqual({ weekday: 0, hour: 10 });
    expect(localWeekdayHour(at, "Asia/Tokyo")).toEqual({ weekday: 0, hour: 19 });
    expect(localWeekdayHour(at, "America/Los_Angeles")).toEqual({ weekday: 0, hour: 2 });
    expect(localWeekdayHour(new Date("2026-11-29T16:00:00Z"), "Asia/Tokyo")).toEqual({ weekday: 1, hour: 1 });
  });
});

describe("isDue", () => {
  const sunday7pmTokyo = new Date("2026-11-29T10:05:00Z");
  const sub = { weekday: 0, hour: 19, timezone: "Asia/Tokyo", last_sent_at: null };
  it("is due at the chosen local weekday and hour", () => {
    expect(isDue(sub, sunday7pmTokyo)).toBe(true);
    expect(isDue({ ...sub, hour: 20 }, sunday7pmTokyo)).toBe(false);
    expect(isDue({ ...sub, weekday: 1 }, sunday7pmTokyo)).toBe(false);
  });
  it("never sends twice in the same week", () => {
    expect(isDue({ ...sub, last_sent_at: "2026-11-29T10:00:30Z" }, sunday7pmTokyo)).toBe(false);
    expect(isDue({ ...sub, last_sent_at: "2026-11-22T10:00:30Z" }, sunday7pmTokyo)).toBe(true);
  });
  it("falls back to UTC for a broken time zone instead of throwing", () => {
    expect(() => isDue({ ...sub, timezone: "Not/AZone" }, sunday7pmTokyo)).not.toThrow();
  });
});

describe("prefs", () => {
  it("validates weekday, hour and time zone", () => {
    expect(reminderPrefsSchema.safeParse({ weekday: 0, hour: 19, timezone: "Asia/Tokyo" }).success).toBe(true);
    expect(reminderPrefsSchema.safeParse({ weekday: 7, hour: 19, timezone: "Asia/Tokyo" }).success).toBe(false);
    expect(reminderPrefsSchema.safeParse({ weekday: 0, hour: 24, timezone: "Asia/Tokyo" }).success).toBe(false);
    expect(reminderPrefsSchema.safeParse({ weekday: 0, hour: 1, timezone: "Mars/Base" }).success).toBe(false);
    expect(isValidTimeZone("Europe/Berlin")).toBe(true);
  });
  it("formats hours", () => {
    expect(formatHour(0)).toBe("12:00 AM");
    expect(formatHour(12)).toBe("12:00 PM");
    expect(formatHour(19)).toBe("7:00 PM");
  });
});
