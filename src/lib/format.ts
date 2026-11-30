/** "Nov 3" / "11月3日" for this year; with the year otherwise. */
export function formatDate(iso: string, now: Date = new Date(), locale = "en-US"): string {
  const date = new Date(iso);
  const sameYear = date.getFullYear() === now.getFullYear();
  return date.toLocaleDateString(locale, {
    month: "short",
    day: "numeric",
    ...(sameYear ? {} : { year: "numeric" }),
  });
}

/** Weekday names, Sunday first, in the given language. */
export function weekdayNames(locale: string): string[] {
  // 2026-11-29 is a Sunday.
  return Array.from({ length: 7 }, (_, i) =>
    new Date(Date.UTC(2026, 10, 29 + i, 12)).toLocaleDateString(locale, { weekday: "long", timeZone: "UTC" }),
  );
}

/** "7:00 PM" / "19:00" depending on the language's clock. */
export function formatHourOfDay(hour: number, locale: string): string {
  return new Date(Date.UTC(2026, 0, 1, hour, 0)).toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit", timeZone: "UTC" });
}
