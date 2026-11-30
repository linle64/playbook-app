---
inclusion: always
---

# How changes are verified

Run these after every change, before reporting it done:

| Check | Command | Notes |
|---|---|---|
| Types | `npx tsc --noEmit` | run `npx next typegen` first after adding routes |
| Lint | `npx eslint .` | React compiler rules are on; no warnings left behind |
| Unit + SQL | `npm test` | includes `tests/sql/migrations.test.ts`, which applies every migration to PGlite |
| End-to-end | `npm run test:e2e` | 375 px phone + desktop; runs against `tests/e2e/mock-supabase.mjs` (Supabase + Gemini stand-in), no accounts needed |
| Isolation (real DB) | `npm run test:rls` | needs `SUPABASE_SERVICE_ROLE_KEY` in `.env.local`; creates and deletes two temp users |
| Recall | `node --env-file=.env.local tests/eval/recall.mjs gemini [en\|zh\|ja]` | target ≥ 18/20 in top 3 |
| Build | `npm run build` | then `npx astryx doctor --built src` |
| Visual | Playwright screenshot at 375 px | check for truncated labels and horizontal scroll |

Rules learned on this project:

- When the mock is more permissive than the real service, a real bug can pass. When a bug is
  found in production, first make the mock behave like the real thing (it must fail on the
  old code), then fix. Example: Pro waitlist `upsert` needed SELECT; the mock now refuses
  `ON CONFLICT` like Postgres does.
- SQL is tested in PGlite before anyone runs it in the Supabase SQL Editor.
- Automated browsers are blocked by Turnstile on the live site by design; live checks that need
  a session are done by the user on a real phone.
