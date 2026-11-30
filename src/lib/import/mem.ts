import { unzipSync, strFromU8 } from "fflate";

/**
 * Reads a Mem export (Settings → Migration & exports → My Computer) in the
 * browser. Format verified against a real export (tests use a synthetic copy
 * with the same structure: tests/fixtures/mem-export-sample.zip):
 *
 *   manifest.json      { notes: [{ path, title, collections, created_at, modified_at }], attachments: [...] }
 *   notes/<title>.md   "<title>\n\n<body>", Markdown punctuation backslash-escaped
 *   export-report.md
 *
 * Only manifest-listed .md notes are read; attachments and anything else are skipped.
 */

export const MAX_ZIP_BYTES = 50 * 1024 * 1024;
export const MAX_NOTES = 500;
const MAX_NOTE_BYTES = 200 * 1024;
export const MAX_NOTE_CHARS = 6000;

export type MemNote = {
  /** Stable identity for dedupe: the note's path plus its creation time. */
  key: string;
  title: string;
  body: string;
  collections: string[];
  created_at: string | null;
};

export type MemParseResult = {
  notes: MemNote[];
  /** Listed in the manifest but missing, too large, or not text. */
  skipped: number;
  /** Notes beyond MAX_NOTES, not read. */
  overLimit: number;
};

type ManifestNote = { path?: unknown; title?: unknown; collections?: unknown; created_at?: unknown };

/** Undo Markdown backslash escapes ("token\_hash" → "token_hash"). */
export function unescapeMarkdown(text: string): string {
  return text.replace(/\\([\\`*_{}[\]()#+\-.!|>~<])/g, "$1");
}

/** Body of a note file: drop the leading title line (Mem repeats the title there) and trim. */
export function noteBody(markdown: string, title: string): string {
  const text = markdown.replace(/\r\n?/g, "\n");
  const lines = text.split("\n");
  const first = unescapeMarkdown(lines[0] ?? "").replace(/^#+\s*/, "").trim();
  const rest = first === title.trim() ? lines.slice(1) : lines;
  return unescapeMarkdown(rest.join("\n")).trim().slice(0, MAX_NOTE_CHARS);
}

function isIsoDate(value: unknown): value is string {
  return typeof value === "string" && !Number.isNaN(Date.parse(value));
}

export class MemExportError extends Error {}

export function parseMemExport(zip: Uint8Array): MemParseResult {
  if (zip.byteLength > MAX_ZIP_BYTES) throw new MemExportError("too-large");
  let files: Record<string, Uint8Array>;
  try {
    // Only unpack what we need: the manifest and Markdown notes of sane size.
    files = unzipSync(zip, {
      filter: (f) => f.name === "manifest.json" || (f.name.endsWith(".md") && f.originalSize <= MAX_NOTE_BYTES),
    });
  } catch {
    throw new MemExportError("not-a-zip");
  }

  const manifestRaw = files["manifest.json"];
  if (!manifestRaw) throw new MemExportError("no-manifest");
  let manifest: { notes?: unknown };
  try {
    manifest = JSON.parse(strFromU8(manifestRaw));
  } catch {
    throw new MemExportError("no-manifest");
  }
  const listed = Array.isArray(manifest.notes) ? (manifest.notes as ManifestNote[]) : [];

  const notes: MemNote[] = [];
  let skipped = 0;
  for (const entry of listed.slice(0, MAX_NOTES)) {
    const path = typeof entry.path === "string" ? entry.path : null;
    const raw = path ? files[path] : undefined;
    if (!path || !raw) {
      skipped++;
      continue;
    }
    const title = typeof entry.title === "string" && entry.title.trim() ? entry.title.trim() : path.replace(/^.*\//, "").replace(/\.md$/, "");
    const created = isIsoDate(entry.created_at) ? new Date(entry.created_at).toISOString() : null;
    notes.push({
      key: `mem:${path}:${created ?? ""}`.slice(0, 300),
      title: unescapeMarkdown(title).slice(0, 300),
      body: noteBody(strFromU8(raw), title),
      collections: Array.isArray(entry.collections) ? entry.collections.filter((c): c is string => typeof c === "string") : [],
      created_at: created,
    });
  }
  return { notes, skipped, overLimit: Math.max(0, listed.length - MAX_NOTES) };
}
