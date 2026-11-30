import type { User } from "@supabase/supabase-js";

/**
 * Admins are listed by email in ADMIN_EMAILS (comma-separated). Only a
 * confirmed, non-anonymous account counts. Empty list = nobody.
 */
export function isAdmin(user: User | null | undefined): boolean {
  if (!user || user.is_anonymous || !user.email || !user.email_confirmed_at) return false;
  const allowed = (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return allowed.includes(user.email.toLowerCase());
}
