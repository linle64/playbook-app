# Requirements: Import from Mem

Mem goes read-only on 2026-12-18 and shuts down on 2027-01-15. Status: **shipped**; verified by the founder with a real export (5/5 notes recognised, recall card shown, re-import adds nothing).

- R1 The importer SHALL be built from a real export provided by the founder (kept private; tests use a synthetic copy with the same structure, `tests/fixtures/mem-export-sample.zip`), not from public descriptions: `manifest.json` + `notes/<title>.md` (title line, blank line, body; Markdown punctuation backslash-escaped).
- R2 The ZIP SHALL be read in the browser; only note text is sent to the server.
- R3 AI SHALL pick notes that record a problem and its fix; others are unticked and folded away. Without AI, every note is listed for the user to choose.
- R4 Imported entries SHALL keep Mem's original creation time and `source = 'mem_import'` (outside the G2 gates).
- R5 Importing the same export again SHALL add nothing (`import_key` per user, unique).
- R6 Limits: 500 notes and 50 MB per import; clear errors for files that aren't a Mem export.
