import { describe, expect, it } from "vitest";
import { KEYWORD_ASSIST, MAYBE_MATCH, STRONG_MATCH, classify } from "@/lib/entries/match";
import { embeddingText, fallbackSplit } from "@/lib/entries/schema";

describe("classify", () => {
  it("uses the measured thresholds", () => {
    expect(classify(STRONG_MATCH, false)).toBe("strong");
    expect(classify(STRONG_MATCH - 0.01, false)).toBe("maybe");
    expect(classify(MAYBE_MATCH - 0.01, false)).toBeNull();
  });
  it("lets a keyword hit through only when it isn't semantically far off", () => {
    expect(classify(KEYWORD_ASSIST, true)).toBe("maybe");
    expect(classify(KEYWORD_ASSIST - 0.01, true)).toBeNull();
    expect(classify(null, true)).toBe("maybe"); // no embedding available
    expect(classify(null, false)).toBeNull();
  });
  it("keeps the thresholds above every unrelated query in the eval (max 0.588)", () => {
    expect(MAYBE_MATCH).toBeGreaterThan(0.588);
  });
});

describe("fallbackSplit", () => {
  it("first line is the problem, the rest the solution", () => {
    expect(fallbackSplit("Sink drains slowly\nBaking soda then vinegar\nthen a snake")).toEqual({
      problem: "Sink drains slowly",
      solution: "Baking soda then vinegar\nthen a snake",
    });
  });
  it("a single line becomes the problem with no solution", () => {
    expect(fallbackSplit("  wifi keeps dropping  ")).toEqual({ problem: "wifi keeps dropping", solution: null });
  });
  it("never drops text when the first line is too long", () => {
    const long = "a".repeat(2500);
    const split = fallbackSplit(long);
    expect(split.problem).toHaveLength(2000);
    expect(split.solution).toHaveLength(500);
  });
});

describe("embeddingText", () => {
  it("embeds the problem plus context, never the solution", () => {
    expect(embeddingText({ problem: "wifi drops", context: "at the cafe" })).toBe("wifi drops\nat the cafe");
    expect(embeddingText({ problem: "wifi drops", context: null })).toBe("wifi drops");
  });
});

import { CJK_THRESHOLDS, LATIN_THRESHOLDS, minQueryLength, thresholdsFor } from "@/lib/entries/match";

describe("per-script thresholds (measured with tests/eval/recall.mjs)", () => {
  it("picks CJK thresholds for Chinese and Japanese queries", () => {
    expect(thresholdsFor("电暖器跳闸了")).toBe(CJK_THRESHOLDS);
    expect(thresholdsFor("洗濯機がエラー")).toBe(CJK_THRESHOLDS);
    expect(thresholdsFor("heater trips the breaker")).toBe(LATIN_THRESHOLDS);
    expect(thresholdsFor("Docker 容器 137")).toBe(CJK_THRESHOLDS);
  });
  it("keep every measured unrelated / wrong score out of the strong tier", () => {
    expect(CJK_THRESHOLDS.strong).toBeGreaterThan(0.687); // zh best wrong
    expect(CJK_THRESHOLDS.maybe).toBeGreaterThan(0.674); // zh unrelated max
    expect(CJK_THRESHOLDS.strong).toBeLessThanOrEqual(0.707); // zh right-entry min
    expect(LATIN_THRESHOLDS.strong).toBeGreaterThan(0.64);
  });
  it("starts searching sooner for CJK text", () => {
    expect(minQueryLength("跳闸了")).toBeLessThan(minQueryLength("tripping"));
  });
});
