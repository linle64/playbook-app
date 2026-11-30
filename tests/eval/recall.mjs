// Recall@3 evaluation for acceptance criterion 2, plus the similarity
// distribution used to pick STRONG_MATCH / MAYBE_MATCH.
//
//   node --env-file=.env.local tests/eval/recall.mjs gemini            # English set
//   node --env-file=.env.local tests/eval/recall.mjs gemini zh         # Chinese set
//   node --env-file=.env.local tests/eval/recall.mjs gemini ja         # Japanese set
//   node tests/eval/recall.mjs gte-small                                # gte-small, locally
//
// Only the fictional items in recall-set.json are embedded.

import { readFile } from "node:fs/promises";

const mode = process.argv[2] ?? "gte-small";
const lang = process.argv[3] ?? "en";
const setFile = lang === "en" ? "./recall-set.json" : `./recall-set.${lang}.json`;
const { items, unrelated = [] } = JSON.parse(await readFile(new URL(setFile, import.meta.url), "utf8"));

async function embedder() {
  if (mode === "gemini") {
    const key = process.env.GEMINI_API_KEY;
    if (!key) throw new Error("GEMINI_API_KEY missing");
    return async (texts, taskType) => {
      const res = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-001:batchEmbedContents", {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          requests: texts.map((text) => ({ model: "models/gemini-embedding-001", content: { parts: [{ text }] }, taskType, outputDimensionality: 768 })),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(JSON.stringify(json.error));
      return json.embeddings.map((e) => normalize(e.values));
    };
  }
  const { pipeline } = await import("@huggingface/transformers");
  const extract = await pipeline("feature-extraction", "Supabase/gte-small", { dtype: "fp32" });
  return async (texts) => {
    const out = [];
    for (const t of texts) out.push(Array.from((await extract(t, { pooling: "mean", normalize: true })).data));
    return out;
  };
}

const normalize = (v) => {
  const n = Math.hypot(...v);
  return v.map((x) => x / n);
};
const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);

const embed = await embedder();
const docs = await embed(items.map((i) => i.problem), "RETRIEVAL_DOCUMENT");
const queries = await embed(items.map((i) => i.query), "RETRIEVAL_QUERY");

let hits = 0;
const correct = [];
const bestWrong = [];
items.forEach((item, qi) => {
  const scored = docs.map((d, di) => ({ di, s: dot(queries[qi], d) })).sort((a, b) => b.s - a.s);
  const rank = scored.findIndex((x) => x.di === qi) + 1;
  if (rank <= 3) hits++;
  correct.push(scored.find((x) => x.di === qi).s);
  bestWrong.push(scored.find((x) => x.di !== qi).s);
  console.log(`${rank <= 3 ? "✓" : "✗"} rank ${rank}  sim ${scored.find((x) => x.di === qi).s.toFixed(3)}  "${item.query}"`);
});

const stats = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return `min ${s[0].toFixed(3)}  median ${s[Math.floor(s.length / 2)].toFixed(3)}  max ${s.at(-1).toFixed(3)}`;
};
if (unrelated.length) {
  const off = await embed(unrelated, "RETRIEVAL_QUERY");
  const tops = off.map((q) => Math.max(...docs.map((d) => dot(q, d))));
  console.log(`unrelated queries, best match:     ${stats(tops)}`);
}
console.log(`\nmodel: ${mode}  language: ${lang}`);
console.log(`recall@3: ${hits}/${items.length} (target ≥ 18)`);
console.log(`similarity to the right entry:      ${stats(correct)}`);
console.log(`similarity to best wrong entry:     ${stats(bestWrong)}`);
process.exit(hits >= 18 ? 0 : 1);
