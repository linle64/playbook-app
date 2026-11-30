import { z } from "zod";

export const MAX_TAGS = 3;
export const MAX_TAG_LENGTH = 32;
export const MAX_PROBLEM_LENGTH = 2000;
export const MAX_SOLUTION_LENGTH = 10000;
export const MAX_CONTEXT_LENGTH = 2000;
export const LIST_LIMIT = 500;

/** Columns returned to the client. `user_id` and `raw_text` stay on the server except for export. */
export const ENTRY_COLUMNS =
  "id, problem, solution, context, tags, ai_status, embedding_model, used_count, last_used_at, created_at, updated_at" as const;

export const MAX_RAW_LENGTH = 12000;

export type AiStatus = "manual" | "pending" | "done" | "failed";

export type Entry = {
  id: string;
  problem: string;
  solution: string | null;
  context: string | null;
  tags: string[];
  /** manual = typed into separate fields; pending/done/failed = AI split of a single note. */
  ai_status: AiStatus;
  /** null until the problem has been embedded for semantic search. */
  embedding_model: string | null;
  used_count: number;
  last_used_at: string | null;
  created_at: string;
  updated_at: string;
};

/** Normalizes a tag: trimmed, lowercased, inner whitespace collapsed, leading '#' removed. */
export function normalizeTag(tag: string): string {
  return tag.trim().replace(/^#+/, "").replace(/\s+/g, " ").toLowerCase().slice(0, MAX_TAG_LENGTH);
}

/** Parses free-form tag input ("wifi, Home  ,#router") into at most MAX_TAGS unique tags. */
export function parseTags(input: string): string[] {
  const seen = new Set<string>();
  for (const part of input.split(",")) {
    const tag = normalizeTag(part);
    if (tag && !seen.has(tag)) seen.add(tag);
    if (seen.size === MAX_TAGS) break;
  }
  return [...seen];
}

const optionalText = (max: number) =>
  z
    .string()
    .max(max)
    .transform((value) => value.trim())
    .transform((value) => (value === "" ? null : value))
    .nullable()
    .optional()
    .transform((value) => value ?? null);

export const entryInputSchema = z.object({
  problem: z.string().trim().min(1, "Write what the problem was.").max(MAX_PROBLEM_LENGTH),
  solution: optionalText(MAX_SOLUTION_LENGTH),
  context: optionalText(MAX_CONTEXT_LENGTH),
  tags: z
    .array(z.string())
    .max(20)
    .default([])
    .transform((tags) => parseTags(tags.join(","))),
});

export type EntryInput = z.input<typeof entryInputSchema>;
export type ValidEntryInput = z.output<typeof entryInputSchema>;

/** Used by undo-after-delete: puts a row back with its original id and timestamps. */
export const restoreEntrySchema = entryInputSchema.extend({
  id: z.uuid(),
  created_at: z.iso.datetime({ offset: true }),
  used_count: z.number().int().min(0).default(0),
  last_used_at: z.iso.datetime({ offset: true }).nullable().default(null),
});

export const idSchema = z.uuid();

/** A single free-form note ("what happened and what fixed it"), split by AI afterwards. */
export const rawNoteSchema = z.string().trim().min(1, "Write what happened.").max(MAX_RAW_LENGTH);

/**
 * Used before the AI split lands and whenever it fails: first line becomes the
 * problem, everything after it the solution. Nothing the user typed is hidden.
 */
export function fallbackSplit(raw: string): { problem: string; solution: string | null } {
  const text = raw.trim();
  const newline = text.indexOf("\n");
  let problem = newline === -1 ? text : text.slice(0, newline).trim();
  let rest = newline === -1 ? "" : text.slice(newline + 1).trim();
  if (problem.length > MAX_PROBLEM_LENGTH) {
    rest = `${problem.slice(MAX_PROBLEM_LENGTH)}${rest ? `\n${rest}` : ""}`;
    problem = problem.slice(0, MAX_PROBLEM_LENGTH);
  }
  return { problem, solution: rest ? rest.slice(0, MAX_SOLUTION_LENGTH) : null };
}

/** Text that gets embedded: what the problem was, plus where it happened. */
export function embeddingText(entry: { problem: string; context: string | null }): string {
  return [entry.problem, entry.context].filter(Boolean).join("\n");
}

/** raw_text keeps what the user typed. In M1 the user types two fields, so we join them. */
export function toRawText(input: ValidEntryInput): string {
  return [input.problem, input.solution].filter(Boolean).join("\n\n");
}

/** Distinct tags across entries, most used first, then alphabetical. */
export function collectTags(entries: Pick<Entry, "tags">[]): string[] {
  const counts = new Map<string, number>();
  for (const entry of entries) {
    for (const tag of entry.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([tag]) => tag);
}

/** Entries that carry every selected tag. No selection means everything. */
export function filterByTags<T extends Pick<Entry, "tags">>(entries: T[], selected: string[]): T[] {
  if (selected.length === 0) return entries;
  return entries.filter((entry) => selected.every((tag) => entry.tags.includes(tag)));
}
