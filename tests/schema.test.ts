import { describe, expect, it } from "vitest";
import {
  collectTags,
  entryInputSchema,
  filterByTags,
  normalizeTag,
  parseTags,
  restoreEntrySchema,
  toRawText,
} from "@/lib/entries/schema";
import { isEmail } from "@/lib/auth/email";
import { formatDate } from "@/lib/format";

describe("parseTags", () => {
  it("trims, lowercases, strips # and dedupes", () => {
    expect(parseTags(" WiFi, #home ,wifi,  Home ")).toEqual(["wifi", "home"]);
  });
  it("keeps at most 3 tags", () => {
    expect(parseTags("a,b,c,d,e")).toEqual(["a", "b", "c"]);
  });
  it("ignores empty pieces", () => {
    expect(parseTags(" , ,, ")).toEqual([]);
  });
  it("collapses inner whitespace and caps length", () => {
    expect(normalizeTag("  car   repair ")).toBe("car repair");
    expect(normalizeTag("x".repeat(100))).toHaveLength(32);
  });
});

describe("entryInputSchema", () => {
  it("requires a non-blank problem", () => {
    expect(entryInputSchema.safeParse({ problem: "   " }).success).toBe(false);
  });
  it("turns blank optional fields into null and normalizes tags", () => {
    const parsed = entryInputSchema.parse({ problem: " Sink clogs ", solution: "  ", tags: ["Plumbing", "plumbing"] });
    expect(parsed).toEqual({ problem: "Sink clogs", solution: null, context: null, tags: ["plumbing"] });
  });
  it("rejects oversized text", () => {
    expect(entryInputSchema.safeParse({ problem: "x".repeat(2001) }).success).toBe(false);
    expect(entryInputSchema.safeParse({ problem: "ok", solution: "x".repeat(10001) }).success).toBe(false);
  });
  it("strips unknown fields such as user_id", () => {
    const parsed = entryInputSchema.parse({ problem: "p", user_id: "someone-else" } as never);
    expect(parsed).not.toHaveProperty("user_id");
  });
});

describe("restoreEntrySchema", () => {
  it("accepts a row as returned by the database", () => {
    const row = {
      id: "6f1c7a52-3f7e-4f5e-9a51-7a3c2b1d0e9f",
      problem: "p",
      solution: "s",
      context: null,
      tags: ["a"],
      used_count: 2,
      last_used_at: null,
      created_at: "2026-11-28T10:00:00.123456+00:00",
      updated_at: "2026-11-28T10:00:00.123456+00:00",
    };
    const parsed = restoreEntrySchema.parse(row);
    expect(parsed.id).toBe(row.id);
    expect(parsed).not.toHaveProperty("updated_at");
  });
  it("rejects a non-uuid id", () => {
    expect(
      restoreEntrySchema.safeParse({ id: "1; drop table", problem: "p", created_at: "2026-11-28T10:00:00Z" }).success,
    ).toBe(false);
  });
});

describe("helpers", () => {
  it("toRawText joins problem and solution", () => {
    expect(toRawText({ problem: "p", solution: "s", context: null, tags: [] })).toBe("p\n\ns");
    expect(toRawText({ problem: "p", solution: null, context: null, tags: [] })).toBe("p");
  });
  it("collectTags orders by frequency then name", () => {
    expect(collectTags([{ tags: ["b", "a"] }, { tags: ["b"] }, { tags: ["c"] }])).toEqual(["b", "a", "c"]);
  });
  it("filterByTags requires every selected tag", () => {
    const entries = [{ tags: ["a", "b"] }, { tags: ["a"] }];
    expect(filterByTags(entries, [])).toHaveLength(2);
    expect(filterByTags(entries, ["a", "b"])).toEqual([{ tags: ["a", "b"] }]);
  });
  it("isEmail", () => {
    expect(isEmail("me@example.com")).toBe(true);
    expect(isEmail("me@example")).toBe(false);
    expect(isEmail("me @example.com")).toBe(false);
  });
  it("formatDate omits the year only for the current year", () => {
    const now = new Date("2026-11-28T12:00:00Z");
    expect(formatDate("2026-03-04T12:00:00Z", now, "en-US")).toBe("Mar 4");
    expect(formatDate("2025-03-04T12:00:00Z", now, "en-US")).toBe("Mar 4, 2025");
  });
});
