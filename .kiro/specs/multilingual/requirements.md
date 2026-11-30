# Requirements: Chinese (Simplified) and Japanese

Status: **in progress — local only, not committed or deployed.** English behaviour must not change (G2 window).

- R1 The app SHALL be available in English, Simplified Chinese and Japanese; language from the URL prefix (`/zh/…`, `/ja/…`), then a saved choice, then the browser.
- R2 The server SHALL render the chosen language (no flash of English); `<html lang>` SHALL match.
- R3 Users SHALL switch language from the account menu; the choice persists.
- R4 Astryx component strings SHALL follow the app language (Astryx `zh-CN`, `ja-JP` catalogs).
- R5 Keyword search SHALL work for Chinese and Japanese (no spaces between words).
- R6 Semantic thresholds for CJK SHALL be measured with the same recall eval as English (20 paraphrases + 10 unrelated per language), not reused.
- R7 Reminder pushes and emails SHALL go out in the language the person uses.
- R8 Localized landing pages `/zh/welcome`, `/ja/welcome` with hreflang links.
