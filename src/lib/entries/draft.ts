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

/** Draft of the 3-step add flow. Survives reloads so an interruption never costs the text. */
export type FlowDraft = { problem: string; solution: string; step: 0 | 1 | 2 };
export const EMPTY_FLOW: FlowDraft = { problem: "", solution: "", step: 0 };
const FLOW_KEY = "playbook:flow:v1";

export function loadFlowDraft(store: StorageLike | null = storage()): FlowDraft {
  try {
    const raw = store?.getItem(FLOW_KEY);
    if (raw) {
      const d = JSON.parse(raw) as Partial<FlowDraft>;
      const step = d.step === 1 || d.step === 2 ? d.step : 0;
      return { problem: typeof d.problem === "string" ? d.problem : "", solution: typeof d.solution === "string" ? d.solution : "", step };
    }
    // Carry over a draft from the single-box version: first line = problem, rest = fix.
    const old = loadDraft(store).text;
    if (old) {
      const [first, ...rest] = old.split("\n");
      return { problem: first.trim(), solution: rest.join("\n").trim(), step: 0 };
    }
  } catch {
    // corrupt JSON: start empty
  }
  return EMPTY_FLOW;
}

export function saveFlowDraft(d: FlowDraft, store: StorageLike | null = storage()): void {
  try {
    if (!d.problem && !d.solution) store?.removeItem(FLOW_KEY);
    else store?.setItem(FLOW_KEY, JSON.stringify(d));
    store?.removeItem(KEY);
    store?.removeItem(LEGACY_KEY);
  } catch {
    // storage full or disabled: never block typing
  }
}

export function clearFlowDraft(store: StorageLike | null = storage()): void {
  try {
    store?.removeItem(FLOW_KEY);
    store?.removeItem(KEY);
    store?.removeItem(LEGACY_KEY);
  } catch {
    // ignore
  }
}

export function hasFlowDraft(store: StorageLike | null = storage()): boolean {
  const d = loadFlowDraft(store);
  return Boolean(d.problem || d.solution);
}
