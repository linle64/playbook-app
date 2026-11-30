import { createHash, randomBytes } from "node:crypto";

/**
 * Agent tokens: "pb_" + 43 base64url chars (256 random bits). Only the
 * SHA-256 is stored, so a database leak doesn't hand out working tokens.
 */
export const TOKEN_PREFIX = "pb_";

export function generateToken(): string {
  return TOKEN_PREFIX + randomBytes(32).toString("base64url");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** What the user sees in the token list, e.g. "pb_A1b2C3d4…". */
export function displayPrefix(token: string): string {
  return token.slice(0, 11);
}

export function looksLikeToken(value: string): boolean {
  return /^pb_[A-Za-z0-9_-]{43}$/.test(value);
}

/** Bearer token from an Authorization header, or null. */
export function bearer(header: string | null): string | null {
  const match = header?.match(/^Bearer\s+(\S+)$/i);
  return match && looksLikeToken(match[1]) ? match[1] : null;
}
