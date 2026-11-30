// Builds tests/fixtures/mem-export-sample.zip: a synthetic Mem export with
// the exact structure of a real one (manifest.json + notes/<title>.md with
// the title repeated on the first line, a blank line, then the body, and
// Markdown punctuation backslash-escaped). The note text is made up.
//
//   node tests/fixtures/make-mem-export.mjs
import { writeFileSync } from "node:fs";
import { strToU8, zipSync } from "fflate";

export const NOTES = [
  { title: "Heater keeps tripping the breaker", body: "Don't run it together with the kettle. They share one circuit.", created_at: "2026-11-29T17:52:08.813000+00:00" },
  { title: "Washer stops with error E21", body: "Clean the drain filter behind the small door at the bottom front, then restart.", created_at: "2026-11-29T17:52:21.184000+00:00" },
  { title: "Sign-in link only works in one browser", body: "Use the token\\_hash link format so the link works anywhere.", created_at: "2026-11-29T17:51:56.419000+00:00" },
  { title: "Deploy fails after adding a feature", body: "Check the env vars, then redeploy without the build cache.", created_at: "2026-11-29T17:50:59.768000+00:00" },
  { title: "Email template is locked", body: "Set up custom SMTP first; the templates unlock after that.", created_at: "2026-11-29T17:51:44.026000+00:00" },
];

export function buildMemExport(notes = NOTES) {
  const files = {};
  const manifestNotes = [];
  for (const n of notes) {
    const path = `notes/${n.title}.md`;
    files[path] = strToU8(`${n.title}\n\n${n.body}\n\n\n`);
    manifestNotes.push({ path, title: n.title, collections: [], created_at: n.created_at, modified_at: n.created_at });
  }
  files["manifest.json"] = strToU8(
    JSON.stringify({ status: "Complete", files: manifestNotes.map((n) => n.path), notes: manifestNotes, issues: [], captured_at: "2026-11-29T18:03:03.729577+00:00", attachments: [] }),
  );
  files["export-report.md"] = strToU8("# Export report\n\nComplete\n");
  return zipSync(files);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  writeFileSync(new URL("./mem-export-sample.zip", import.meta.url), buildMemExport());
  console.log("wrote tests/fixtures/mem-export-sample.zip");
}
