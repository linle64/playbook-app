import { describe, expect, it } from "vitest";
import { bearer, displayPrefix, generateToken, hashToken, looksLikeToken } from "@/lib/agent/tokens";

describe("agent tokens", () => {
  it("are pb_ + 43 url-safe chars, unique, and never equal to their hash", () => {
    const a = generateToken();
    const b = generateToken();
    expect(looksLikeToken(a)).toBe(true);
    expect(a).not.toBe(b);
    expect(hashToken(a)).toHaveLength(64);
    expect(hashToken(a)).not.toContain(a.slice(3));
    expect(hashToken(a)).toBe(hashToken(a));
  });
  it("show only a short prefix", () => {
    const t = generateToken();
    expect(displayPrefix(t)).toHaveLength(11);
    expect(t.startsWith(displayPrefix(t))).toBe(true);
  });
  it("parses only well-formed bearer headers", () => {
    const t = generateToken();
    expect(bearer(`Bearer ${t}`)).toBe(t);
    expect(bearer(`bearer ${t}`)).toBe(t);
    expect(bearer(t)).toBeNull();
    expect(bearer("Bearer pb_short")).toBeNull();
    expect(bearer(`Bearer ${t} extra`)).toBeNull();
    expect(bearer(null)).toBeNull();
  });
});
