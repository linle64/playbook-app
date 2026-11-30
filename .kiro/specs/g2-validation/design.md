# Design: G2 validation

- `events(name, actor, dedupe_key)` with `unique(actor, dedupe_key)`; written only through SECURITY
  DEFINER functions (`track_event`, `track_visit`, `track_entry_milestones`) that derive the actor
  from `auth.uid()`. Dedupe: once-ever (first_entry, fifth_entry, email_linked, week2_return,
  pro_email), once-a-day (match_shown, pro_click, ai_fallback, search_fallback), repeatable (used_again).
- Week-2 return = account 7–14 days old on a visit; the rate uses only the cohort whose first entry is ≥ 14 days old.
- `pro_waitlist`: users have INSERT only. Plain insert + treat 23505 as success (an upsert needs SELECT and failed in production).
- `admin_stats()` / `admin_source_counts()` are service-role only; the proxy 404s `/admin*` and `/api/admin*` for non-admins, and the API checks again.
- Retention: pg_cron deletes events older than 180 days.
