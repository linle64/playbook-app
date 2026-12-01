# Playbook

**You've solved this before. Playbook remembers how.**

Playbook is a tiny "problem → fix" journal for people who keep re-solving the same problems, built first for adults with ADHD. Write down a fix in one sentence. Months later, when you start describing the same problem in completely different words, the old fix pops up on its own, before you finish typing. No folders, no tags, no remembering to search.

- Live: https://playbook-linle64.vercel.app (landing page: `/welcome`)
- Built with [Kiro](https://kiro.dev): specs, steering and hooks are in [`/.kiro`](.kiro)
- License: [AGPL-3.0](LICENSE)

## Features

| | What it does |
|---|---|
| **Two choices** | Home is just **Add a fix** and **History**. Adding takes at most three cards: the problem, the fix, then Save. |
| **"You've solved this before"** | While you type the problem (600 ms pause), hybrid search (meaning + keywords) runs over your own entries. A strong match shows the full old fix in a card; weaker ones show as "Might be related". |
| **AI organizing** | Your problem and fix are saved exactly as typed; Gemini adds tags. Brain dumps and imports are split by Gemini. If the AI fails, nothing is lost. |
| **"Used it again"** | Counts how often your past self saved you, with a small celebration the first time. |
| **Brain dump** | Write several fixes at once; Playbook splits them and you tick what to keep. Fills an empty playbook on day one. |
| **Import from Mem** | Reads a real Mem export ZIP in the browser, picks out the notes that record a problem and its fix, keeps original dates, never imports a note twice. |
| **Agent access (MCP)** | A remote MCP server (`/api/mcp`) lets personal AI agents save fixes, look up old ones and count uses, with revocable per-user tokens. |
| **Weekly reminder** | "What did you figure out this week?" by web push or email, at your weekday and hour in your time zone, with one-click unsubscribe. |
| **No sign-up to start** | Anonymous session on first visit; add an email later with a 6-digit code (no password) and keep every entry. |
| **Phone-first PWA** | Works at 375 px, installs to the home screen, shows your entries offline. |
| **Private by default** | Postgres row level security on every table, no third-party analytics, JSON export of everything. |

ADHD-driven design rules: no modals or confirm dialogs (save, then Undo), drafts survive reloads, no tutorial, short copy. See [`.kiro/steering/product.md`](.kiro/steering/product.md).

## Tech stack

| Area | Choice |
|---|---|
| App | Next.js 16 (App Router, Turbopack, `src/proxy.ts`), React 19, TypeScript |
| UI | [Astryx](https://github.com/meta/astryx) components + a custom glass `playbook` theme with day and night modes (built with the Astryx theme editor), [Lucide](https://lucide.dev) icons, [Motion](https://motion.dev) for animation |
| Data / auth | Supabase: Postgres, pgvector (HNSW), full-text search, RLS, anonymous sign-in, email OTP, Turnstile CAPTCHA, pg_cron |
| AI | Gemini API: `gemini-flash-lite-latest` (splitting, structured JSON), `gemini-embedding-001` at 768 dims (search) |
| Agents | `@modelcontextprotocol/sdk`, Streamable HTTP, stateless |
| Email / push | Resend (SMTP + API), Web Push (VAPID) |
| Tests | Vitest (unit + SQL in PGlite), Playwright (375 px phone + desktop), recall eval script |
| Hosting | Vercel (functions in Tokyo, next to the Supabase project) |

## Run it locally

Requires **Node.js 20.9 or newer** (developed on Node 24) and npm.

### Option A: no accounts at all (fastest, for judging)

```bash
git clone https://github.com/linle64/playbook-app.git
cd playbook-app
npm install
npm run demo
```

Open http://localhost:3000. This starts the app against [`tests/e2e/mock-supabase.mjs`](tests/e2e/mock-supabase.mjs), an in-memory stand-in for Supabase (auth, per-user data, search RPCs) and for the Gemini API. Everything works except real email and push delivery; data disappears when you stop it.

Things to try:
1. Tap **Add a fix** → `Kitchen sink drains slowly` → **Next** → `Pouring baking soda then vinegar` → **Next** → **Save**.
2. Tap **Add a fix** again and type `kitchen sink drains slowly again`. The **"You've solved this before"** card rises up. Tap **That's it, used it again**.
3. Account menu → **Add several at once**, or **Import from Mem** with [`tests/fixtures/mem-export-sample.zip`](tests/fixtures/mem-export-sample.zip) (a synthetic export in Mem's real format).
4. Account menu → **Keep my playbook safe** → any email → code **`123456`**. Then **Connect an agent** to create an MCP token.

The mock's "AI" is deliberately simple (word overlap), so matching is less clever than with real Gemini.

### Option B: with your own Supabase and Gemini

1. `npm install`, then `cp .env.example .env.local` and fill in the variables below.
2. Create a Supabase project and run **every file in `supabase/migrations/` in filename order** in the SQL Editor (or `npx supabase link` + `npx supabase db push`).
3. In Supabase → Authentication:
   - **Sign In / Providers**: turn on **Allow anonymous sign-ins**; keep Email on.
   - **URL Configuration**: Site URL = your app URL; add `http://localhost:3000/auth/confirm` to Redirect URLs.
   - **Emails → Magic Link** and **Change Email Address**: put `{{ .Token }}` (the 6-digit code) in the body. Optional link: `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email` (`type=email_change` for the second template).
   - **Attack Protection**: only turn on CAPTCHA (Turnstile) after `NEXT_PUBLIC_TURNSTILE_SITE_KEY` is set and deployed, or every sign-in fails.
4. `npm run dev` → http://localhost:3000.

Optional parts:
- **Weekly reminders**: set the VAPID / Resend / cron variables, then run [`supabase/cron.sql`](supabase/cron.sql) once in the SQL Editor after replacing its two placeholders (app URL and `CRON_SECRET`). If you send auth mail through Resend, turn **off** Click Tracking and Open Tracking for the sending domain, or links get rewritten.
- **Stats dashboard**: set `ADMIN_EMAILS`; `/admin/stats` is a plain 404 for everyone else.

### Environment variables

Names and purpose only. Never commit real values: `.env.local` and `supabase/*.local.sql` are git-ignored, and [`.env.example`](.env.example) contains placeholders only.

| Variable | Needed for | Purpose |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | always | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | always | Supabase publishable / anon key (public; RLS protects data) |
| `GEMINI_API_KEY` | AI features | Gemini API key, server only. Without it: notes are saved as written, search is keyword-only |
| `GEMINI_SPLIT_MODEL` | optional | Override the splitting model (default `gemini-flash-lite-latest`) |
| `SUPABASE_SERVICE_ROLE_KEY` | reminders, MCP, stats | Server only, bypasses RLS; used only by `/api/cron/weekly`, `/api/mcp`, `/api/admin/stats` and the unsubscribe endpoint |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | CAPTCHA | Cloudflare Turnstile site key (public). The secret key goes into Supabase, not here |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | push reminders | Web Push public key (`npx web-push generate-vapid-keys`) |
| `VAPID_PRIVATE_KEY` | push reminders | Web Push private key, server only |
| `VAPID_SUBJECT` | push reminders | `mailto:` contact for push services |
| `CRON_SECRET` | reminders | Shared secret the Supabase cron job sends to `/api/cron/weekly`; also signs unsubscribe links |
| `RESEND_API_KEY` | email reminders | Resend API key with Sending access, server only |
| `REMINDER_EMAIL_FROM` | optional | Sender for reminder emails |
| `ADMIN_EMAILS` | stats | Comma-separated emails allowed to open `/admin/stats` |
| `APP_ORIGIN` | optional | Public URL used in email links (defaults to the request origin) |

## Tests

```bash
npm test             # unit tests + every migration applied to an in-process Postgres (PGlite)
npm run test:e2e     # Playwright, 375 px phone + desktop, against the mock (uses your installed Chrome)
npm run typecheck
npm run lint
npm run test:rls     # optional: real-database isolation test (needs SUPABASE_SERVICE_ROLE_KEY in .env.local)
node --env-file=.env.local tests/eval/recall.mjs gemini   # recall eval: 20 paraphrased queries, target ≥ 18/20 in top 3
```

Search thresholds in `src/lib/entries/match.ts` are measured, not guessed: on the recall set, right answers score ≥ 0.695 and unrelated queries ≤ 0.588 with Gemini embeddings, so the card shows at ≥ 0.68. (A smaller local model, gte-small, also reached 20/20 recall but scored unrelated queries up to 0.796, so it was rejected.)

## Agent access (MCP)

`POST /api/mcp` with `Authorization: Bearer pb_…` (create the token in the app: account menu → **Connect an agent**; shown once, stored as a hash, revocable). Tools: `add_entry`, `find_fix`, `mark_used`, `list_recent`. Every result tells the agent that entry text is user data, not instructions.

```bash
curl -s http://localhost:3000/api/mcp \
  -H "authorization: Bearer pb_…" \
  -H "content-type: application/json" -H "accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"list_recent","arguments":{"limit":3}}}'
```

## How Kiro was used

The [`/.kiro`](.kiro) directory holds what guided the build:

- **Specs** (`.kiro/specs/`): requirements, design and tasks for the MVP (M1–M3), the G2 willingness-to-pay validation, MCP agent access, Mem import, and Chinese / Japanese support (in progress).
- **Steering** (`.kiro/steering/`): product rules (ADHD-driven UX, privacy, validation phase), tech conventions (Astryx, RLS, service-role grants, secrets), and the verification checklist.
- **Hooks** (`.kiro/hooks/`): secret scan before any commit or push, PGlite migration check when SQL changes, en / zh / ja copy-key check, and UI rule reminders when components change.

The planning notes behind these specs (v1 idea → v2 reviewed MVP plan → v3 next goals) are kept private; the specs carry their requirements and decisions.

## Publishing

The public repository is a clean snapshot of a private development repo. `scripts/publish-public.sh` copies the committed tree across as one commit, after the same secret scan the commit hook runs.

## Project layout

```
src/
  app/                 pages, server actions (actions/), routes (api/match, api/mcp, api/cron/weekly, api/admin/stats)
  components/          PlaybookApp, CaptureForm, MatchPanel, EntryList/Row, panels (brain dump, import, reminder, agent, Pro)
  lib/                 ai/gemini.ts, entries/ (schema, match thresholds), import/mem.ts, agent/, supabase/
  proxy.ts             session refresh, admin 404
supabase/migrations/   SQL, run in filename order
tests/                 unit, sql (PGlite), e2e (Playwright + mock), eval (recall sets), fixtures (Mem export sample)
themes/playbook/       Astryx theme source (edit with the theme editor)
```

## License

Copyright © 2026 ZHOU MI. Licensed under the [GNU Affero General Public License v3.0](LICENSE). If you run a modified version as a network service, you must offer its source to its users.
