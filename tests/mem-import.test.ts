import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { zipSync, strToU8 } from "fflate";
import { MemExportError, noteBody, parseMemExport, unescapeMarkdown } from "@/lib/import/mem";

// Synthetic export with the exact structure of a real Mem export (see tests/fixtures/make-mem-export.mjs).
const sample = new Uint8Array(readFileSync("tests/fixtures/mem-export-sample.zip"));

describe("Mem export (real-format sample, tests/fixtures/mem-export-sample.zip)", () => {
  const result = parseMemExport(sample);
  it("reads every note listed in the manifest", () => {
    expect(result.notes).toHaveLength(5);
    expect(result.skipped).toBe(0);
    expect(result.notes.map((n) => n.title).sort()).toEqual([
      "Deploy fails after adding a feature",
      "Email template is locked",
      "Heater keeps tripping the breaker",
      "Sign-in link only works in one browser",
      "Washer stops with error E21",
    ]);
  });
  it("drops the repeated title line and undoes Markdown escapes", () => {
    const link = result.notes.find((n) => n.title.startsWith("Sign-in link"))!;
    expect(link.body).toBe("Use the token_hash link format so the link works anywhere.");
    const heater = result.notes.find((n) => n.title.startsWith("Heater"))!;
    expect(heater.body).toBe("Don't run it together with the kettle. They share one circuit.");
  });
  it("keeps the original creation date and a stable dedupe key", () => {
    const washer = result.notes.find((n) => n.title.startsWith("Washer"))!;
    expect(washer.created_at).toBe("2026-11-29T17:52:21.184Z");
    expect(washer.key).toBe("mem:notes/Washer stops with error E21.md:2026-11-29T17:52:21.184Z");
    expect(parseMemExport(sample).notes.map((n) => n.key)).toEqual(result.notes.map((n) => n.key));
  });
});

describe("Mem export edge cases", () => {
  const zip = (files: Record<string, string>) => zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])));
  it("rejects files that aren't a Mem export", () => {
    expect(() => parseMemExport(strToU8("not a zip"))).toThrow(MemExportError);
    expect(() => parseMemExport(zip({ "notes/a.md": "a" }))).toThrow(/no-manifest/);
  });
  it("skips notes the manifest lists but the zip lacks, and ignores unlisted files", () => {
    const r = parseMemExport(
      zip({
        "manifest.json": JSON.stringify({ notes: [{ path: "notes/a.md", title: "A" }, { path: "notes/missing.md", title: "M" }] }),
        "notes/a.md": "A\n\nBody of A",
        "notes/unlisted.md": "U\n\nshould not appear",
      }),
    );
    expect(r.notes.map((n) => n.title)).toEqual(["A"]);
    expect(r.skipped).toBe(1);
  });
  it("handles CRLF, '# ' headings and missing dates", () => {
    expect(noteBody("# Title\r\n\r\nLine one\r\nLine two\r\n", "Title")).toBe("Line one\nLine two");
    const r = parseMemExport(zip({ "manifest.json": JSON.stringify({ notes: [{ path: "notes/x.md", title: "X", created_at: "garbage" }] }), "notes/x.md": "X\n\nbody" }));
    expect(r.notes[0].created_at).toBeNull();
  });
  it("unescapes only Markdown escapes", () => {
    expect(unescapeMarkdown(String.raw`a\_b \*c\* C:\Users \(x\)`)).toBe(String.raw`a_b *c* C:\Users (x)`);
  });
});
