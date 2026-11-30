import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Signed unsubscribe links: anyone holding the link for user X can turn off
 * X's email reminder (and nothing else), without signing in. The key is
 * derived from CRON_SECRET with a fixed label, so it is separate from the
 * cron bearer token itself.
 */
function key(secret: string): Buffer {
  return createHmac("sha256", secret).update("playbook:unsubscribe:v1").digest();
}

export function signUnsubscribe(userId: string, secret: string): string {
  return createHmac("sha256", key(secret)).update(userId).digest("base64url");
}

export function verifyUnsubscribe(userId: string, token: string, secret: string): boolean {
  if (!userId || !token || !secret) return false;
  const expected = Buffer.from(signUnsubscribe(userId, secret));
  const given = Buffer.from(token);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

export function unsubscribeUrl(origin: string, userId: string, secret: string): string {
  const u = new URL("/unsubscribe", origin);
  u.searchParams.set("u", userId);
  u.searchParams.set("t", signUnsubscribe(userId, secret));
  return u.toString();
}
