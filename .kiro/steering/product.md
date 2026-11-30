---
inclusion: always
---

# Product: Playbook

Playbook remembers "a problem I ran into + how I solved it" and brings the old fix back
by itself when the same problem shows up again. Primary users: adults with ADHD (and anyone
who keeps re-solving the same problems). Scope comes from the private planning notes v2 (MVP,
milestones M1–M3) and v3 (next goals G1–G4); their requirements live in `.kiro/specs/`.

## Design principles (apply to every UI change)

- **Two things are hard for the user:** remembering to write a fix down, and remembering the
  app exists when stuck. Every change must reduce one of these, never add to them.
- **One box.** The capture box is also the search box. Old fixes appear while typing
  (debounced), without pressing search.
- **Never block with a modal or a confirm dialog.** Save immediately and offer Undo
  (toast). Panels open inline on the page.
- **Never lose text.** Drafts persist in localStorage. If the AI split fails, the note is
  saved as written (`fallbackSplit`). Offline: show the last loaded list, keep the draft.
- **No onboarding tutorial.** Placeholders are examples ("e.g. …"). Brain dump fills an
  empty playbook on day one.
- **Short, plain copy.** No counters, no duplicated notices, no clutter on 375 px screens.

## Privacy rules

- Users only ever see their own rows (Postgres RLS on every table).
- No third-party analytics or ad SDKs. Validation stats (`events`) store an event name and a
  one-way hash of the user id, never entry text.
- The privacy line must stay accurate: while AI runs on the Gemini free tier, say that
  Google may use the content. Do **not** claim "never used for training" until the paid
  tier is on (v3, G2.5).

## Validation phase (G2)

- Until the 4-week G2 window ends, don't change behaviour for English app users except to fix
  bugs, so the numbers stay comparable.
- G2 gates count only entries typed in the app (`entries.source = 'app'`). Agent writes
  (`agent`) and imports (`mem_import`) are shown separately on `/admin/stats`.
