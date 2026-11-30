# Requirements: G2 willingness-to-pay validation

Source: planning notes v3, §3–4 (private). Rule: spend nothing until the gates pass. Status: **shipped; observation window running.**

- R1 WHEN a visitor opens `/welcome` THEN they SHALL see the value proposition, a demo card drawn with real components, how it works, pricing, and a no-sign-up CTA. Lighthouse mobile performance ≥ 90.
- R2 A "Get Pro" fake door SHALL describe Pro, take an email, and take no money. Opening it counts `pro_click`, leaving an email counts `pro_email`.
- R3 First-party events SHALL store only an event name and a SHA-256 hash of the user id; never entry text. No third-party SDKs.
- R4 `/admin/stats` SHALL show the four gates (5+ entries ≥ 50 users, week-2 return ≥ 25 %, "Used it again" ≥ 20 users, Pro emails ≥ 30) and return a plain 404 to anyone not in `ADMIN_EMAILS`.
- R5 Free-tier degradation (AI split fallback, keyword-only search) SHALL be counted, so low numbers caused by rate limits can be told apart.
- R6 Only entries typed in the app SHALL count toward the gates.
