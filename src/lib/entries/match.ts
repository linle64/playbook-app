/**
 * Similarity thresholds for gemini-embedding-001 (768 dims, query vs. stored
 * problem), measured with tests/eval/recall.mjs (20 paraphrased queries + 10
 * unrelated ones per language). CJK scores run higher across the board, so
 * Chinese/Japanese queries get their own, stricter thresholds:
 *
 *                      right entry (min)  best wrong (max)  unrelated (max)
 *   English            0.695              0.640             0.588
 *   Chinese            0.707              0.687             0.674
 *   Japanese           0.718              0.678             0.655
 *
 * Re-run the eval and update these if the model or the embedded text changes.
 */
export type Thresholds = { strong: number; maybe: number; keywordAssist: number };
export const LATIN_THRESHOLDS: Thresholds = { strong: 0.68, maybe: 0.6, keywordAssist: 0.55 };
// keywordAssist is high for CJK: two-character keyword pieces like "老是" match unrelated text easily.
export const CJK_THRESHOLDS: Thresholds = { strong: 0.7, maybe: 0.69, keywordAssist: 0.66 };

/** Kept for callers and tests that only deal with English. */
export const STRONG_MATCH = LATIN_THRESHOLDS.strong;
export const MAYBE_MATCH = LATIN_THRESHOLDS.maybe;
export const KEYWORD_ASSIST = LATIN_THRESHOLDS.keywordAssist;

const CJK = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uff66-\uff9f\uac00-\ud7af]/;

/** Thresholds for a query: CJK if it contains any Chinese/Japanese/Korean characters. */
export function thresholdsFor(query: string): Thresholds {
  return CJK.test(query) ? CJK_THRESHOLDS : LATIN_THRESHOLDS;
}

/** CJK text is denser: fewer characters say as much, so start searching sooner. */
export function minQueryLength(query: string): number {
  return CJK.test(query) ? MIN_QUERY_LENGTH_CJK : MIN_QUERY_LENGTH;
}

/** Don't search until the user has typed something meaningful. */
export const MIN_QUERY_LENGTH = 12;
export const MIN_QUERY_LENGTH_CJK = 4;
export const MATCH_DEBOUNCE_MS = 600;

export type MatchTier = "strong" | "maybe";

export type Match = {
  id: string;
  problem: string;
  solution: string | null;
  tags: string[];
  used_count: number;
  created_at: string;
  similarity: number | null;
  tier: MatchTier;
};

/**
 * strong: semantically the same problem.
 * maybe:  semantically close, or a keyword hit that isn't semantically far off
 *         (or when no embedding is available at all).
 * null:   not worth showing.
 */
export function classify(similarity: number | null, keywordHit: boolean, t: Thresholds = LATIN_THRESHOLDS): MatchTier | null {
  if (similarity !== null && similarity >= t.strong) return "strong";
  if (similarity !== null && similarity >= t.maybe) return "maybe";
  if (keywordHit && (similarity === null || similarity >= t.keywordAssist)) return "maybe";
  return null;
}
