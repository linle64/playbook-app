"use server";

import { z } from "zod";
import { getServerSupabase } from "@/lib/supabase/server";
import { IMPORT_BATCH, classifyNotes, isAiEnabled } from "@/lib/ai/gemini";
import { allow } from "@/lib/rate-limit";
import { ENTRY_COLUMNS, MAX_PROBLEM_LENGTH, entryInputSchema, toRawText, type Entry } from "@/lib/entries/schema";
import { MAX_NOTE_CHARS } from "@/lib/import/mem";
import type { ActionResult } from "./entries";

/**
 * Mem import, server side. The ZIP is read in the browser (lib/import/mem.ts);
 * only note text reaches the server, in batches of IMPORT_BATCH.
 * Imported entries get source = 'mem_import' (not counted in the G2 gates)
 * and keep the note's original creation date.
 */

const noteSchema = z.object({
  key: z.string().min(1).max(300),
  title: z.string().max(300),
  body: z.string().max(MAX_NOTE_CHARS),
  created_at: z.iso.datetime({ offset: true }).nullable(),
});
export type ImportNote = z.infer<typeof noteSchema>;

export type ImportCandidate = {
  key: string;
  created_at: string | null;
  is_fix: boolean;
  problem: string;
  solution: string | null;
  context: string | null;
  tags: string[];
};

export type PreviewResult = {
  candidates: ImportCandidate[];
  /** Notes already imported earlier (same export note), left out. */
  alreadyImported: number;
  /** "ai": classified by Gemini. "plain": AI unavailable or over today's limit; every note is offered as-is. */
  mode: "ai" | "plain";
};

async function authed() {
  const supabase = await getServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user ? { supabase, user } : null;
}

/** One batch: drop notes imported before, then let AI find the fixes. Nothing is stored. */
export async function previewMemBatch(notes: ImportNote[]): Promise<ActionResult<PreviewResult>> {
  const parsed = z.array(noteSchema).min(1).max(IMPORT_BATCH).safeParse(notes);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const ctx = await authed();
  if (!ctx) return { ok: false, error: "unauthorized" };

  const keys = parsed.data.map((n) => n.key);
  const { data: existing } = await ctx.supabase.from("entries").select("import_key").in("import_key", keys);
  const seen = new Set((existing ?? []).map((r) => r.import_key as string));
  const fresh = parsed.data.filter((n) => !seen.has(n.key));
  if (fresh.length === 0) return { ok: true, data: { candidates: [], alreadyImported: seen.size, mode: "ai" } };

  const verdicts = isAiEnabled() && (await allow(ctx.supabase, "split")) ? await classifyNotes(fresh) : null;
  const candidates: ImportCandidate[] = fresh.map((note, i) => {
    const v = verdicts?.find((x) => x.i === i);
    return v
      ? { key: note.key, created_at: note.created_at, is_fix: v.is_fix, problem: v.problem, solution: v.solution, context: v.context, tags: v.tags }
      : {
          key: note.key,
          created_at: note.created_at,
          is_fix: true, // no AI: offer every note, title as the problem, body as the fix
          problem: (note.title || note.body.split("\n")[0] || "Untitled").slice(0, MAX_PROBLEM_LENGTH),
          solution: note.body || null,
          context: null,
          tags: [],
        };
  });
  return { ok: true, data: { candidates, alreadyImported: seen.size, mode: verdicts ? "ai" : "plain" } };
}

const saveSchema = z
  .array(
    entryInputSchema.extend({
      key: z.string().min(1).max(300),
      created_at: z.iso.datetime({ offset: true }).nullable(),
    }),
  )
  .min(1)
  .max(100);

/** Stores the candidates the user kept. Notes imported before are skipped, never duplicated. */
export async function saveMemImport(items: (z.input<typeof saveSchema>)[number][]): Promise<ActionResult<{ saved: Entry[]; duplicates: number }>> {
  const parsed = saveSchema.safeParse(items);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const ctx = await authed();
  if (!ctx) return { ok: false, error: "unauthorized" };

  const rows = parsed.data.map(({ key, created_at, ...entry }) => ({
    ...entry,
    raw_text: toRawText(entry),
    user_id: ctx.user.id,
    source: "mem_import",
    ai_status: "done",
    import_key: key,
    ...(created_at ? { created_at } : {}),
  }));

  const { data, error } = await ctx.supabase.from("entries").insert(rows).select(ENTRY_COLUMNS);
  if (!error) return { ok: true, data: { saved: data as Entry[], duplicates: 0 } };
  if (error.code !== "23505") return { ok: false, error: "failed" };

  // Someone imported part of this already (another tab?): insert one by one, skip duplicates.
  const saved: Entry[] = [];
  let duplicates = 0;
  for (const row of rows) {
    const one = await ctx.supabase.from("entries").insert(row).select(ENTRY_COLUMNS).single();
    if (one.error?.code === "23505") duplicates++;
    else if (one.error) return { ok: false, error: "failed" };
    else saved.push(one.data as Entry);
  }
  return { ok: true, data: { saved, duplicates } };
}
