# Design: Playbook MVP

## Architecture
- Next.js App Router on Vercel (Tokyo). Client app (`src/components/PlaybookApp.tsx`) talks to
  server actions (`src/app/actions/*`) and one route handler for live matching (`/api/match`,
  abortable, runs in parallel with saves).
- Supabase Postgres holds `entries`, `entry_uses`, `rate_limits`, `push_subscriptions`,
  `email_reminders`. Migrations live in `supabase/migrations/` and are run in order.

## Capture → organize
1. `captureNote(raw)` inserts the note at once with `fallbackSplit` (nothing can be lost) and
   `ai_status = 'pending'`.
2. The client calls `processEntry(id)`: Gemini split (structured JSON schema) → update unless
   the user edited meanwhile (`eq('ai_status','pending')`) → embed `problem + context` → store
   vector. Missing embeddings are back-filled on page load (10 per load).

## Search
- `match_entries(query_embedding, query_text, k)` (SECURITY INVOKER, so RLS applies): semantic
  top-2k by cosine + keyword top-2k by `ts_rank_cd`, fused with Reciprocal Rank Fusion.
- Only the problem is embedded: queries describe problems, and mixing in the solution diluted similarity.
- Model choice was measured, not assumed: gte-small reached 20/20 recall but its unrelated
  queries scored up to 0.796 (above some right answers), so the card would misfire; Gemini
  separated cleanly (right ≥ 0.695, unrelated ≤ 0.588). Thresholds: strong ≥ 0.68, maybe ≥ 0.60.

## Auth
- Anonymous sign-in → add email via 6-digit code (`verifyOtp type=email_change`), same user id.
- Turnstile token on anonymous sign-in and code sending (Supabase CAPTCHA on).
- Email links use `token_hash` templates; Resend click tracking must stay off.

## Reminders
- Supabase pg_cron calls `/api/cron/weekly` hourly with `CRON_SECRET`; the route (service role)
  sends web push (VAPID) and Resend email to rows that are due in their own time zone.

## UI
- Astryx components + `playbook` theme (teal accent `#0D9488`, Plus Jakarta Sans, large radius,
  roomy spacing), chosen with the ui-ux-pro-max design-system generator and built with the
  Astryx theme editor, checked with its PNG previews.
