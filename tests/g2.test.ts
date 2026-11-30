import { afterEach, describe, expect, it } from "vitest";
import type { User } from "@supabase/supabase-js";
import { gates, verdict, type Stats } from "@/lib/stats";
import { isAdmin } from "@/lib/admin";

const base: Stats = {
  generated_at: "2026-12-27T00:00:00Z",
  users_first_entry: 0, users_5plus: 0, users_used_again: 0, users_match_shown: 0, users_email_linked: 0,
  users_pro_click: 0, pro_emails: 0, week2_cohort: 0, week2_returned: 0, used_again_total: 0,
  ai_fallback_user_days: 0, search_fallback_user_days: 0, weekly: [],
};

describe("G2 gates", () => {
  it("needs two of four", () => {
    expect(verdict(gates({ ...base, users_5plus: 50 }))).toBe("not yet");
    expect(verdict(gates({ ...base, users_5plus: 50, pro_emails: 30 }))).toBe("continue");
  });
  it("week-2 rate uses only the cohort old enough to have returned", () => {
    expect(gates({ ...base, week2_cohort: 0 })[1].met).toBe(false);
    expect(gates({ ...base, week2_cohort: 40, week2_returned: 10 })[1]).toMatchObject({ met: true, value: "25% (10/40)" });
    expect(gates({ ...base, week2_cohort: 40, week2_returned: 9 })[1].met).toBe(false);
  });
  it("thresholds are inclusive", () => {
    const g = gates({ ...base, users_5plus: 49, users_used_again: 20, pro_emails: 29 });
    expect(g.map((x) => x.met)).toEqual([false, false, true, false]);
  });
});

describe("isAdmin", () => {
  const user = (over: Partial<User>) => ({ id: "u", email: "me@example.com", email_confirmed_at: "2026-01-01", is_anonymous: false, ...over }) as User;
  afterEach(() => { delete process.env.ADMIN_EMAILS; });
  it("only listed, confirmed, non-anonymous emails", () => {
    process.env.ADMIN_EMAILS = " Me@Example.com , other@example.com";
    expect(isAdmin(user({}))).toBe(true);
    expect(isAdmin(user({ email: "stranger@example.com" }))).toBe(false);
    expect(isAdmin(user({ is_anonymous: true }))).toBe(false);
    expect(isAdmin(user({ email_confirmed_at: undefined }))).toBe(false);
    expect(isAdmin(null)).toBe(false);
  });
  it("an empty list means nobody", () => {
    expect(isAdmin(user({}))).toBe(false);
  });
});
