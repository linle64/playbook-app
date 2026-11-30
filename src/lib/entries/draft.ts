/**
 * Keeps the half-written entry in localStorage so a refresh, a crash or an
 * interruption never loses what the user typed.
 */
export type Draft = { text: string };

export const EMPTY_DRAFT: Draft = { text: "" };
const KEY = "playbook:draft:v2";
/** M1 drafts had separate fields; fold them into one note so nothing is lost. */
const LEGACY_KEY = "playbook:draft:v1";

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function storage(): StorageLike | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null; // Safari private mode or storage disabled
  }
}

export function loadDraft(store: StorageLike | null = storage()): Draft {
  try {
    const raw = store?.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Draft>;
      return { text: typeof parsed.text === "string" ? parsed.text : "" };
    }
    const legacy = store?.getItem(LEGACY_KEY);
    if (legacy) {
      const old = JSON.parse(legacy) as Record<string, unknown>;
      const text = [old.problem, old.solution].filter((v) => typeof v === "string" && v).join("\n");
      return { text };
    }
  } catch {
    // corrupt JSON: start empty
  }
  return EMPTY_DRAFT;
}

export function saveDraft(draft: Draft, store: StorageLike | null = storage()): void {
  try {
    store?.removeItem(LEGACY_KEY);
    if (!draft.text) store?.removeItem(KEY);
    else store?.setItem(KEY, JSON.stringify(draft));
  } catch {
    // Quota exceeded or storage disabled: the draft is a convenience, never block typing.
  }
}

export function clearDraft(store: StorageLike | null = storage()): void {
  try {
    store?.removeItem(KEY);
    store?.removeItem(LEGACY_KEY);
  } catch {
    // ignore
  }
}
