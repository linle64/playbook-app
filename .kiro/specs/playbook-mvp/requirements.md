# Requirements: Playbook MVP (M1–M3)

Source: planning notes v2 (private). Status: **shipped** to https://playbook-linle64.vercel.app.

## R1 Capture without friction
- R1.1 WHEN a first-time visitor opens the app THEN the app SHALL start an anonymous session and show the capture box, with no sign-up and no dialog. (Acceptance: first entry saved in < 30 s.)
- R1.2 WHEN the user saves a note THEN the system SHALL store it immediately, show it in the list, and offer Undo.
- R1.3 WHEN the AI split succeeds THEN the system SHALL fill problem / solution / context / tags; WHEN it fails THEN the system SHALL keep the note as written (first line = problem, rest = solution) and mark it `failed`.
- R1.4 The draft SHALL survive a reload (localStorage).

## R2 Find old fixes while typing
- R2.1 WHEN the user pauses typing (600 ms, ≥ 12 chars) THEN the system SHALL run hybrid search (vectors + full text) over the user's own entries.
- R2.2 A strong match SHALL show a "You've solved this before" card with the full old fix; weaker matches SHALL show as "Might be related", at most 3.
- R2.3 Recall: on 20 paraphrased queries, ≥ 18 SHALL rank the right entry in the top 3. Unrelated queries SHALL show no card.
- R2.4 Thresholds SHALL be set from the measured score distribution, not guessed.

## R3 Accounts and data
- R3.1 Users SHALL add an email to an anonymous account without losing entries (same user id).
- R3.2 Every table SHALL enforce row level security: user A can't read, update, delete or insert rows for user B (tested against the real project).
- R3.3 Users SHALL export everything as JSON, including the original text.

## R4 Retention (M3)
- R4.1 "Used it again" SHALL count uses; the first use SHALL show a celebration message.
- R4.2 Brain dump SHALL split one long text into several candidate entries for the user to tick.
- R4.3 A weekly reminder SHALL be available by web push and by email, at the user's local weekday and hour, never twice in one week, with signed one-click unsubscribe for email.
- R4.4 The app SHALL be installable (PWA) and SHALL show the last loaded entries offline.
- R4.5 Per-user limits SHALL protect the free AI quota (match, split, embed), degrading instead of failing.

## R5 Mobile
- R5.1 At 375 px width every flow SHALL work with no horizontal scroll and no truncated labels.
