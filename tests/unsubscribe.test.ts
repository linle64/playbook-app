import { describe, expect, it } from "vitest";
import { signUnsubscribe, unsubscribeUrl, verifyUnsubscribe } from "@/lib/unsubscribe";

const secret = "test-secret-0123456789";
const alice = "6f1c7a52-3f7e-4f5e-9a51-7a3c2b1d0e9f";
const bob = "0b9a6c1e-2d3f-4a5b-8c7d-9e0f1a2b3c4d";

describe("unsubscribe links", () => {
  it("a link works for its own user only", () => {
    const t = signUnsubscribe(alice, secret);
    expect(verifyUnsubscribe(alice, t, secret)).toBe(true);
    expect(verifyUnsubscribe(bob, t, secret)).toBe(false);
  });
  it("rejects tampered, empty or foreign-secret tokens", () => {
    const t = signUnsubscribe(alice, secret);
    expect(verifyUnsubscribe(alice, t.slice(0, -1) + (t.endsWith("A") ? "B" : "A"), secret)).toBe(false);
    expect(verifyUnsubscribe(alice, "", secret)).toBe(false);
    expect(verifyUnsubscribe(alice, t, "other-secret")).toBe(false);
    expect(verifyUnsubscribe(alice, t, "")).toBe(false);
  });
  it("is not the cron secret itself", () => {
    expect(signUnsubscribe(alice, secret)).not.toContain(secret);
  });
  it("builds a page URL on the app origin", () => {
    const url = new URL(unsubscribeUrl("https://playbook.example", alice, secret));
    expect(url.origin + url.pathname).toBe("https://playbook.example/unsubscribe");
    expect(url.searchParams.get("u")).toBe(alice);
    expect(verifyUnsubscribe(alice, url.searchParams.get("t")!, secret)).toBe(true);
  });
});
