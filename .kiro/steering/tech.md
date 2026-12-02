---
inclusion: always
---

# Tech conventions

## Stack

- Next.js 16 (App Router, Turbopack; `src/proxy.ts` is the former middleware) + React 19 + TypeScript.
- UI: Astryx (`@astryxdesign/core`) with the custom `playbook` theme in `themes/playbook/` (Auto / Day / Night; Auto follows the OS and is the default, a Day or Night choice is saved in the `pb_mode` cookie; liquid-glass surfaces set through the theme editor on `containers`, solid under reduced transparency; violet accent `#7C5CFF`). Icons: Lucide (`lucide-react`, the same set the theme uses inside Astryx components); don't mix in another set.
- Motion: `motion` (Motion for React, MIT). Use `MotionVStack`/`MotionHStack` from `src/components/motion/primitives.tsx` and the shared transitions; animate transform/opacity only, as `transform` strings wrapped in `useCalm()` so reduced motion drops movement (Motion's own setting skips only x/y/scale shorthands). Libraries reviewed and rejected: React Bits (Commons Clause conflicts with AGPL redistribution), Magic UI (Tailwind/shadcn, not Astryx), GSAP (non-OSI license).
- Haptics: `useHaptics()` from `src/lib/haptics.ts`, only on save, an old fix rising, and "used it again". Android uses `navigator.vibrate`; iOS 18+ Safari gets the tap from a hidden native switch. Off for English until the G2 window ends.
- Data/auth: Supabase (Postgres, pgvector, RLS, anonymous sign-in, 6-digit email codes, Turnstile CAPTCHA).
- AI: Gemini API (`gemini-flash-lite-latest` for splitting, `gemini-embedding-001` at 768 dims for search).
- Email: Resend (custom SMTP for Supabase auth mail + weekly reminder emails).
- Hosting: Vercel, functions in Tokyo (`hnd1`), same region as Supabase.

## Astryx rules (from the Astryx agent guide that `npx astryx init` generates locally)

- Start pages from an Astryx template; build with components, not raw `<div>`/`<span>`.
- Style with component props, then tokens (`var(--color-*)`, `var(--spacing-*)`). No raw hex/px in components.
- Palette, fonts, spacing go through the theme editor (`npx astryx experimental theme editor …`),
  never `:root` overrides. Don't hand-edit `src/themes/` or `src/astryx-themes.ts`.
- List rows truncate long labels on phones: for sentences, use wrapping rows (`IconLine`).

## Code rules

- **Copy:** every user-facing string lives in `src/lib/i18n/en.ts` (with `zh.ts`, `ja.ts` of the
  same shape). Client components use `useCopy()`; server code uses `getServerCopy()`.
- **Trust boundary:** every server action and route re-validates input with zod.
- **Isolation:** user requests use the cookie-bound Supabase client so RLS applies. The service
  role is used only in `/api/cron/weekly`, `/api/admin/stats`, `/api/mcp`, and the unsubscribe
  endpoint; there, every query filters by the resolved user id, and the SQL helpers named
  `*_for(p_user, …)` do the same.
- **Grants:** this Supabase project does not grant new tables/functions to `service_role` by
  default. Every migration that the service role touches must grant explicitly.
- **AI is optional:** every Gemini call returns `null` on failure; callers degrade (save as
  written, keyword-only search). Per-user limits are enforced in Postgres (`consume_rate_limit`).
- **Secrets:** server-only keys are read from env, never `NEXT_PUBLIC_*`, never logged.
  `.env.local` and `supabase/*.local.sql` are git-ignored.

## Search thresholds

Thresholds in `src/lib/entries/match.ts` come from `tests/eval/recall.mjs` (20 paraphrased
queries + 10 unrelated ones per language). Re-run the eval and update them if the embedding
model or `embeddingText()` changes. CJK queries use their own, stricter thresholds.
