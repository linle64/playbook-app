"use client";

import { useEffect, useRef, useState } from "react";
import { MATCH_DEBOUNCE_MS, MIN_QUERY_LENGTH_CJK, minQueryLength, type Match } from "./match";

/**
 * Debounced live matching: waits for a pause in typing, aborts any request
 * still in flight, and ignores answers to text the user has since changed.
 * Results stay up while the user keeps typing the same thought, but vanish
 * at once when the beginning of the text changes, so a card never sits next
 * to a problem it doesn't belong to.
 */
function sameThought(a: string, b: string): boolean {
  const n = Math.min(minQueryLength(a), minQueryLength(b));
  return a.slice(0, n).toLowerCase() === b.slice(0, n).toLowerCase();
}

export function useMatches(text: string, isEnabled: boolean): { matches: Match[]; isSearching: boolean } {
  const [result, setResult] = useState<{ query: string; matches: Match[] }>({ query: "", matches: [] });
  const [isSearching, setIsSearching] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const query = text.trim();
  const isQueryable = isEnabled && query.length >= Math.max(MIN_QUERY_LENGTH_CJK, minQueryLength(query));

  useEffect(() => {
    controller.current?.abort();
    if (!isQueryable) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- clearing results when the box empties
      setResult({ query: "", matches: [] });
      setIsSearching(false);
      return;
    }
    const timer = window.setTimeout(async () => {
      const ac = new AbortController();
      controller.current = ac;
      setIsSearching(true);
      try {
        const res = await fetch("/api/match", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ query }),
          signal: ac.signal,
        });
        const json = (await res.json()) as { matches?: Match[] };
        if (!ac.signal.aborted) setResult({ query, matches: json.matches ?? [] });
      } catch {
        // Aborted or offline: keep whatever was shown before.
      } finally {
        if (!ac.signal.aborted) setIsSearching(false);
      }
    }, MATCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [query, isQueryable]);

  const isCurrent = isQueryable && sameThought(result.query, query);
  return { matches: isCurrent ? result.matches : [], isSearching: isQueryable && isSearching };
}
