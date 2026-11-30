import { describe, expect, it } from "vitest";
import { EMPTY_DRAFT, clearDraft, loadDraft, saveDraft } from "@/lib/entries/draft";

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
    size: () => map.size,
  };
}

describe("draft", () => {
  it("round-trips a draft", () => {
    const store = memoryStorage();
    saveDraft({ text: "wifi drops\nswitched to 5GHz" }, store);
    expect(loadDraft(store)).toEqual({ text: "wifi drops\nswitched to 5GHz" });
  });
  it("removes the key when the draft is empty", () => {
    const store = memoryStorage();
    saveDraft({ text: "p" }, store);
    saveDraft(EMPTY_DRAFT, store);
    expect(store.size()).toBe(0);
  });
  it("folds an M1 two-field draft into one note", () => {
    const store = memoryStorage();
    store.setItem("playbook:draft:v1", JSON.stringify({ problem: "sink clogs", solution: "baking soda", tags: "home" }));
    expect(loadDraft(store)).toEqual({ text: "sink clogs\nbaking soda" });
    saveDraft({ text: "x" }, store);
    expect(store.getItem("playbook:draft:v1")).toBeNull();
  });
  it("survives corrupt or partial data", () => {
    const store = memoryStorage();
    store.setItem("playbook:draft:v2", "{not json");
    expect(loadDraft(store)).toEqual(EMPTY_DRAFT);
    store.setItem("playbook:draft:v2", JSON.stringify({ text: 42 }));
    expect(loadDraft(store)).toEqual(EMPTY_DRAFT);
  });
  it("never throws when storage is unavailable", () => {
    const broken = {
      getItem: () => null,
      setItem: () => {
        throw new Error("QuotaExceeded");
      },
      removeItem: () => {
        throw new Error("denied");
      },
    };
    expect(() => saveDraft({ text: "p" }, broken)).not.toThrow();
    expect(() => clearDraft(broken)).not.toThrow();
    expect(loadDraft(null)).toEqual(EMPTY_DRAFT);
  });
});
