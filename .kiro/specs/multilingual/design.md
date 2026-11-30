# Design: Chinese and Japanese

- Dictionaries `src/lib/i18n/{en,zh,ja}.ts`; `Copy` type derived from `en`, so missing keys fail type-checking.
- Proxy sets `x-pb-locale`; root layout reads it (pages render per request); `LocaleProvider` + Astryx `InternationalizationProvider` on the client; cookie `pb_locale`.
- CJK keyword search: index overlapping two-character pieces of every CJK run as extra lexemes (`cjk_bigrams`, built with `array_to_tsvector`, no text parser, so it works under any database locale); queries use `keyword_tsquery` = English OR CJK pieces. Tested in PGlite (`tests/sql/migrations.test.ts`).
- Measured (Gemini embeddings): zh right ≥ 0.707, wrong ≤ 0.687, unrelated ≤ 0.674; ja right ≥ 0.718, wrong ≤ 0.678, unrelated ≤ 0.655; recall 20/20 for both. CJK thresholds: strong 0.70, maybe 0.69, keyword assist 0.66.
- Migration (not yet run): `20261130000003_i18n.sql` (CJK search + `locale` on reminder tables).
