"use server";

import { getServerSupabase } from "@/lib/supabase/server";
import {
  ENTRY_COLUMNS,
  LIST_LIMIT,
  embeddingText,
  entryInputSchema,
  fallbackSplit,
  idSchema,
  rawNoteSchema,
  restoreEntrySchema,
  toRawText,
  type Entry,
  type EntryInput,
} from "@/lib/entries/schema";
import { EMBEDDING_MODEL, MAX_DUMP_ITEMS, embed, isAiEnabled, splitDump, splitNote, toPgVector, type Split } from "@/lib/ai/gemini";
import { allow } from "@/lib/rate-limit";
import { getServerCopy } from "@/lib/i18n/server";
import { track, trackEntryMilestones, trackVisit } from "@/lib/events";

export type ActionResult<T> = { ok: true; data: T } | { ok: false; error: "invalid" | "unauthorized" | "failed"; message?: string };

/**
 * Every action re-validates input (this is the trust boundary) and relies on
 * row level security for isolation: the user_id column defaults to auth.uid()
 * and the policies reject any row that belongs to someone else.
 */
async function authed() {
  const supabase = await getServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user ? { supabase, user } : null;
}

function fail(error: "invalid" | "unauthorized" | "failed", message?: string): ActionResult<never> {
  return { ok: false, error, message };
}

export async function listEntries(): Promise<ActionResult<Entry[]>> {
  const ctx = await authed();
  if (!ctx) return fail("unauthorized");
  const { data, error } = await ctx.supabase
    .from("entries")
    .select(ENTRY_COLUMNS)
    .order("created_at", { ascending: false })
    .limit(LIST_LIMIT);
  if (error) return fail("failed");
  await trackVisit(ctx.supabase);
  return { ok: true, data: data as Entry[] };
}

/**
 * Single-box capture (M2). Stores the note right away with a lossless
 * fallback split so nothing can be lost; processEntry() then asks the AI to
 * split it properly and embeds it.
 */
export async function captureNote(rawText: string): Promise<ActionResult<Entry>> {
  const parsed = rawNoteSchema.safeParse(rawText);
  if (!parsed.success) return fail("invalid", (await getServerCopy()).errors.needWhatHappened);
  const ctx = await authed();
  if (!ctx) return fail("unauthorized");

  const { problem, solution } = fallbackSplit(parsed.data);
  const { data, error } = await ctx.supabase
    .from("entries")
    .insert({
      raw_text: parsed.data,
      problem,
      solution,
      // Without an AI key the fallback split is the final version.
      ai_status: isAiEnabled() ? "pending" : "manual",
      user_id: ctx.user.id,
    })
    .select(ENTRY_COLUMNS)
    .single();
  if (error) return fail("failed");
  await trackEntryMilestones(ctx.supabase);
  return { ok: true, data: data as Entry };
}

/**
 * Add-flow save (three cards): the user already separated problem and fix, so
 * those are stored exactly as typed. The AI step afterwards only adds tags and
 * context; it never rewrites what the user wrote.
 */
export async function saveFix(problem: string, solution: string): Promise<ActionResult<Entry>> {
  const parsed = entryInputSchema.safeParse({ problem, solution });
  if (!parsed.success) return fail("invalid", (await getServerCopy()).errors.needProblem);
  const ctx = await authed();
  if (!ctx) return fail("unauthorized");
  const { data, error } = await ctx.supabase
    .from("entries")
    .insert({
      ...parsed.data,
      raw_text: toRawText(parsed.data),
      ai_status: isAiEnabled() ? "pending" : "manual",
      user_id: ctx.user.id,
    })
    .select(ENTRY_COLUMNS)
    .single();
  if (error) return fail("failed");
  await trackEntryMilestones(ctx.supabase);
  return { ok: true, data: data as Entry };
}

/**
 * Finishes an entry: AI split for pending notes, then the embedding used for
 * semantic search. Safe to call repeatedly; each step only runs if needed.
 * Any AI failure leaves the stored text untouched.
 */
export async function processEntry(id: string): Promise<ActionResult<Entry>> {
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) return fail("invalid");
  const ctx = await authed();
  if (!ctx) return fail("unauthorized");

  const { data: row, error } = await ctx.supabase
    .from("entries")
    .select(`${ENTRY_COLUMNS}, raw_text`)
    .eq("id", parsedId.data)
    .maybeSingle();
  if (error) return fail("failed");
  if (!row) return fail("invalid", (await getServerCopy()).errors.entryNotFound);
  let entry = row as Entry & { raw_text: string };

  if (entry.ai_status === "pending") {
    const { data: tagRows } = await ctx.supabase.from("entries").select("tags").limit(200);
    const existingTags = [...new Set((tagRows ?? []).flatMap((r) => r.tags as string[]))];
    // Over the daily AI limit: keep the note exactly as written.
    const split = (await allow(ctx.supabase, "split")) ? await splitNote(entry.raw_text, existingTags) : null;
    if (!split) await track(ctx.supabase, "ai_fallback");
    // Entries saved from the add flow already have the user's own problem and fix:
    // keep them, take only tags (and context if empty) from the AI.
    const isStructured = Boolean(entry.solution);
    const patch = !split
      ? { ai_status: "failed" }
      : isStructured
        ? { context: entry.context ?? split.context, tags: split.tags, ai_status: "done" }
        : { problem: split.problem, solution: split.solution, context: split.context, tags: split.tags, ai_status: "done" };
    const { data: updated, error: updateError } = await ctx.supabase
      .from("entries")
      .update({ ...patch, embedding_model: null, problem_embedding: null })
      .eq("id", entry.id)
      .eq("ai_status", "pending") // don't clobber an edit made while the AI was working
      .select(`${ENTRY_COLUMNS}, raw_text`)
      .maybeSingle();
    if (updateError) return fail("failed");
    if (updated) entry = updated as typeof entry;
  }

  // Over the limit: leave it unembedded; the next page load catches up.
  if (!entry.embedding_model && isAiEnabled() && (await allow(ctx.supabase, "embed"))) {
    const vector = await embed(embeddingText(entry), "RETRIEVAL_DOCUMENT");
    if (vector) {
      const { data: updated } = await ctx.supabase
        .from("entries")
        .update({ problem_embedding: toPgVector(vector), embedding_model: EMBEDDING_MODEL })
        .eq("id", entry.id)
        .eq("problem", entry.problem) // skip if the problem changed meanwhile
        .select(ENTRY_COLUMNS)
        .maybeSingle();
      if (updated) entry = { ...(updated as Entry), raw_text: entry.raw_text };
    }
  }

  const { raw_text: _raw, ...result } = entry;
  void _raw;
  return { ok: true, data: result };
}

export async function updateEntry(id: string, input: EntryInput): Promise<ActionResult<Entry>> {
  const parsedId = idSchema.safeParse(id);
  const parsed = entryInputSchema.safeParse(input);
  if (!parsedId.success || !parsed.success) return fail("invalid", (await getServerCopy()).errors.needProblem);
  const ctx = await authed();
  if (!ctx) return fail("unauthorized");

  const { data: before } = await ctx.supabase
    .from("entries")
    .select("problem, context, ai_status")
    .eq("id", parsedId.data)
    .maybeSingle();
  const searchTextChanged =
    !before || before.problem !== parsed.data.problem || (before.context ?? null) !== parsed.data.context;

  const { data, error } = await ctx.supabase
    .from("entries")
    .update({
      ...parsed.data,
      // A hand edit is final: stop a pending AI split from overwriting it.
      ...(before?.ai_status === "pending" ? { ai_status: "done" } : {}),
      // Search uses the problem text, so a changed problem needs a new embedding.
      ...(searchTextChanged ? { problem_embedding: null, embedding_model: null } : {}),
    })
    .eq("id", parsedId.data)
    .select(ENTRY_COLUMNS)
    .maybeSingle();
  if (error) return fail("failed");
  if (!data) return fail("invalid", (await getServerCopy()).errors.entryNotFound);
  return { ok: true, data: data as Entry };
}

export async function deleteEntry(id: string): Promise<ActionResult<null>> {
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) return fail("invalid");
  const ctx = await authed();
  if (!ctx) return fail("unauthorized");

  const { error } = await ctx.supabase.from("entries").delete().eq("id", parsedId.data);
  if (error) return fail("failed");
  return { ok: true, data: null };
}

/** Undo for delete: re-inserts the row with its original id and timestamps. */
export async function restoreEntry(entry: Entry): Promise<ActionResult<Entry>> {
  const parsed = restoreEntrySchema.safeParse(entry);
  if (!parsed.success) return fail("invalid");
  const ctx = await authed();
  if (!ctx) return fail("unauthorized");

  const { data, error } = await ctx.supabase
    .from("entries")
    .insert({ ...parsed.data, raw_text: toRawText(parsed.data), user_id: ctx.user.id })
    .select(ENTRY_COLUMNS)
    .single();
  if (error) return fail("failed");
  return { ok: true, data: data as Entry };
}

export type ExportFile = {
  app: "playbook";
  version: 1;
  exported_at: string;
  entries: (Entry & { raw_text: string })[];
};

export async function exportEntries(): Promise<ActionResult<ExportFile>> {
  const ctx = await authed();
  if (!ctx) return fail("unauthorized");

  const entries: ExportFile["entries"] = [];
  const pageSize = 1000;
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await ctx.supabase
      .from("entries")
      .select(`${ENTRY_COLUMNS}, raw_text`)
      .order("created_at", { ascending: true })
      .range(from, from + pageSize - 1);
    if (error) return fail("failed");
    entries.push(...(data as ExportFile["entries"]));
    if (data.length < pageSize) break;
  }
  return { ok: true, data: { app: "playbook", version: 1, exported_at: new Date().toISOString(), entries } };
}

export type UseResult = { used_count: number; last_used_at: string; total_uses: number };

/** "Used it again": +1 on the entry and one row in entry_uses, atomically. */
export async function markUsed(id: string): Promise<ActionResult<UseResult>> {
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) return fail("invalid");
  const ctx = await authed();
  if (!ctx) return fail("unauthorized");

  const { data, error } = await ctx.supabase.rpc("mark_used", { target_id: parsedId.data });
  if (error) return fail("failed");
  const row = (data as UseResult[] | null)?.[0];
  if (!row) return fail("invalid", (await getServerCopy()).errors.entryNotFound);
  await track(ctx.supabase, "used_again");
  return { ok: true, data: { ...row, total_uses: Number(row.total_uses) } };
}

/**
 * Brain dump, step 1: split a long note into candidate entries for the user
 * to review. Nothing is stored yet. Without AI, each non-empty paragraph
 * becomes one candidate.
 */
export async function previewBrainDump(rawText: string): Promise<ActionResult<Split[]>> {
  const parsed = rawNoteSchema.safeParse(rawText);
  if (!parsed.success) return fail("invalid", (await getServerCopy()).errors.needWhatHappened);
  const ctx = await authed();
  if (!ctx) return fail("unauthorized");

  const items = isAiEnabled() && (await allow(ctx.supabase, "split")) ? await splitDump(parsed.data) : null;
  if (items) return { ok: true, data: items };

  const paragraphs = parsed.data
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .slice(0, MAX_DUMP_ITEMS);
  return {
    ok: true,
    data: paragraphs.map((p) => ({ ...fallbackSplit(p), context: null, tags: [] })),
  };
}

/** Brain dump, step 2: store the candidates the user kept. */
export async function saveBrainDump(items: EntryInput[]): Promise<ActionResult<Entry[]>> {
  if (!Array.isArray(items) || items.length === 0 || items.length > MAX_DUMP_ITEMS) return fail("invalid");
  const parsed = items.map((item) => entryInputSchema.safeParse(item));
  if (parsed.some((p) => !p.success)) return fail("invalid");
  const ctx = await authed();
  if (!ctx) return fail("unauthorized");

  const rows = parsed.map((p) => {
    const data = p.data!;
    return { ...data, raw_text: toRawText(data), ai_status: "done", user_id: ctx.user.id };
  });
  const { data, error } = await ctx.supabase.from("entries").insert(rows).select(ENTRY_COLUMNS);
  if (error) return fail("failed");
  await trackEntryMilestones(ctx.supabase);
  return { ok: true, data: data as Entry[] };
}
