import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getServerSupabase } from "@/lib/supabase/server";
import { embed, isAiEnabled, toPgVector } from "@/lib/ai/gemini";
import { MIN_QUERY_LENGTH_CJK, classify, minQueryLength, thresholdsFor, type Match } from "@/lib/entries/match";
import { allow } from "@/lib/rate-limit";
import { track } from "@/lib/events";

const bodySchema = z.object({
  query: z.string().trim().min(MIN_QUERY_LENGTH_CJK).max(2000).refine((q) => q.length >= minQueryLength(q)),
  excludeId: z.uuid().optional(),
});

type Row = {
  id: string;
  problem: string;
  solution: string | null;
  tags: string[];
  used_count: number;
  created_at: string;
  similarity: number | null;
  keyword_hit: boolean;
};

/**
 * Live matching while the user types. A route handler rather than a server
 * action so the browser can abort stale requests and run them in parallel
 * with saves. Row level security limits results to the caller's own entries.
 */
export async function POST(request: NextRequest) {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ matches: [] });

  const supabase = await getServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  // Over the limit, or the embedding call fails: search still runs on keywords alone.
  const vector = isAiEnabled() && (await allow(supabase, "match")) ? await embed(parsed.data.query, "RETRIEVAL_QUERY") : null;
  if (isAiEnabled() && !vector) await track(supabase, "search_fallback");
  const { data, error } = await supabase.rpc("match_entries", {
    query_embedding: vector ? toPgVector(vector) : null,
    query_text: parsed.data.query,
    match_count: 6,
  });
  if (error) {
    console.warn(`match_entries failed: ${error.code}`);
    return NextResponse.json({ matches: [] }, { status: 500 });
  }

  const thresholds = thresholdsFor(parsed.data.query);
  const matches: Match[] = [];
  for (const row of (data ?? []) as Row[]) {
    if (row.id === parsed.data.excludeId) continue;
    const tier = classify(row.similarity, row.keyword_hit, thresholds);
    if (!tier) continue;
    matches.push({
      id: row.id,
      problem: row.problem,
      solution: row.solution,
      tags: row.tags,
      used_count: row.used_count,
      created_at: row.created_at,
      similarity: row.similarity,
      tier,
    });
  }
  // Strong matches first, then by similarity; at most 3 (v2 spec: top 3).
  matches.sort((a, b) => (a.tier === b.tier ? (b.similarity ?? 0) - (a.similarity ?? 0) : a.tier === "strong" ? -1 : 1));
  if (matches[0]?.tier === "strong") await track(supabase, "match_shown");
  return NextResponse.json({ matches: matches.slice(0, 3) });
}
