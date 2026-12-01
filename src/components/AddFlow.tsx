"use client";

import { useEffect, useState, type KeyboardEvent } from "react";
import { AnimatePresence } from "motion/react";
import { VStack } from "@astryxdesign/core/VStack";
import { HStack } from "@astryxdesign/core/HStack";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { TextArea } from "@astryxdesign/core/TextArea";
import { Button } from "@astryxdesign/core/Button";
import { useCopy } from "@/lib/i18n/client";
import { MAX_PROBLEM_LENGTH, MAX_SOLUTION_LENGTH } from "@/lib/entries/schema";
import { EMPTY_FLOW, clearFlowDraft, loadFlowDraft, saveFlowDraft, type FlowDraft } from "@/lib/entries/draft";
import { useMatches } from "@/lib/entries/use-matches";
import { MatchPanel } from "./MatchPanel";
import { MotionVStack, settle, quick, useCalm } from "./motion/primitives";

const STEPS = 3;

type Props = {
  /** Resolves true when stored. Text is only cleared on success. */
  onSave: (problem: string, solution: string) => Promise<boolean>;
  /** "Used it again" on an old fix found in step 1. */
  onUse: (id: string) => Promise<void>;
  onCancel: () => void;
  isDisabled: boolean;
};

/**
 * Add a fix in at most three cards: the problem (old fixes surface here while
 * typing), the fix, then a one-look review and Save. Drafts survive reloads.
 */
export function AddFlow({ onSave, onUse, onCancel, isDisabled }: Props) {
  const copy = useCopy();
  const calm = useCalm();
  const [draft, setDraft] = useState<FlowDraft>(EMPTY_FLOW);
  const [direction, setDirection] = useState(1);
  const [isSaving, setIsSaving] = useState(false);
  const { matches, isSearching } = useMatches(draft.step === 0 ? draft.problem : "", !isDisabled);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time sync from localStorage
    setDraft(loadFlowDraft());
  }, []);

  const update = (patch: Partial<FlowDraft>) => {
    setDraft((d) => {
      const next = { ...d, ...patch };
      saveFlowDraft(next);
      return next;
    });
  };
  const go = (step: 0 | 1 | 2) => {
    setDirection(step > draft.step ? 1 : -1);
    update({ step });
  };

  const canNext = draft.problem.trim().length > 0;

  const save = async () => {
    if (isSaving || isDisabled || !canNext) return;
    setIsSaving(true);
    const ok = await onSave(draft.problem.replace(/\s*\n+\s*/g, " ").trim(), draft.solution.trim());
    setIsSaving(false);
    if (ok) {
      clearFlowDraft();
      setDraft(EMPTY_FLOW);
    }
  };

  const useOld = async (id: string) => {
    await onUse(id);
    clearFlowDraft();
    setDraft(EMPTY_FLOW);
    onCancel();
  };

  // Cmd/Ctrl + Enter moves forward on every card.
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== "Enter" || !(e.metaKey || e.ctrlKey)) return;
    e.preventDefault();
    if (draft.step === 2) void save();
    else if (canNext) go((draft.step + 1) as 1 | 2);
  };

  return (
    <VStack gap={4} onKeyDown={onKeyDown}>
      <Progress step={draft.step} label={copy.flow.step(draft.step + 1, STEPS)} />

      <AnimatePresence mode="wait" initial={false} custom={direction}>
        <MotionVStack
          key={draft.step}
          custom={direction}
          initial={calm({ opacity: 0, transform: `translateX(${1.5 * direction}rem)` })}
          animate={calm({ opacity: 1, transform: "translateX(0rem)" })}
          exit={calm({ opacity: 0, transform: `translateX(${-0.75 * direction}rem)`, transition: quick })}
          transition={settle}
        >
          <Card padding={5} elevation="med">
            {draft.step === 0 && (
              <VStack gap={4}>
                <TextArea
                  label={copy.flow.problemLabel}
                  description={copy.flow.problemHint}
                  value={draft.problem}
                  onChange={(problem) => update({ problem })}
                  placeholder={copy.flow.problemPlaceholder}
                  rows={3}
                  size="lg"
                  hasAutoFocus
                  htmlMaxLength={MAX_PROBLEM_LENGTH}
                  enterKeyHint="next"
                />
                <HStack gap={2} hAlign="between" wrap="wrap">
                  <Button label={copy.flow.cancel} variant="ghost" onClick={onCancel} />
                  <Button label={copy.flow.next} variant="primary" size="lg" onClick={() => go(1)} isDisabled={!canNext} />
                </HStack>
              </VStack>
            )}

            {draft.step === 1 && (
              <VStack gap={4}>
                <TextArea
                  label={copy.flow.solutionLabel}
                  description={copy.flow.solutionHint}
                  value={draft.solution}
                  onChange={(solution) => update({ solution })}
                  placeholder={copy.flow.solutionPlaceholder}
                  rows={4}
                  size="lg"
                  hasAutoFocus
                  htmlMaxLength={MAX_SOLUTION_LENGTH}
                />
                <HStack gap={2} hAlign="between" wrap="wrap">
                  <Button label={copy.flow.back} variant="ghost" onClick={() => go(0)} />
                  <HStack gap={2}>
                    {!draft.solution.trim() && <Button label={copy.flow.skip} variant="secondary" size="lg" onClick={() => go(2)} />}
                    {draft.solution.trim() && <Button label={copy.flow.next} variant="primary" size="lg" onClick={() => go(2)} />}
                  </HStack>
                </HStack>
              </VStack>
            )}

            {draft.step === 2 && (
              <VStack gap={4}>
                <Heading level={2}>{copy.flow.reviewHeading}</Heading>
                <VStack gap={2}>
                  <Text type="label" color="secondary">
                    {copy.flow.problemLabel}
                  </Text>
                  <Text weight="semibold" textWrap="pretty">
                    {draft.problem}
                  </Text>
                  <Text type="label" color="secondary">
                    {copy.flow.solutionLabel}
                  </Text>
                  <Text textWrap="pretty">{draft.solution.trim() || copy.list.noSolution}</Text>
                </VStack>
                <Text type="supporting" color="secondary">
                  {copy.flow.reviewNote}
                </Text>
                <HStack gap={2} hAlign="between" wrap="wrap">
                  <Button label={copy.flow.back} variant="ghost" onClick={() => go(1)} />
                  <Button label={copy.flow.save} variant="primary" size="lg" onClick={save} isLoading={isSaving} isDisabled={isDisabled} />
                </HStack>
              </VStack>
            )}
          </Card>
        </MotionVStack>
      </AnimatePresence>

      {draft.step === 0 && <MatchPanel matches={matches} isSearching={isSearching} onUse={useOld} />}
    </VStack>
  );
}

/** Three dots; the current one stretches into a pill. */
function Progress({ step, label }: { step: number; label: string }) {
  return (
    <HStack gap={3} vAlign="center" role="progressbar" aria-valuemin={1} aria-valuemax={STEPS} aria-valuenow={step + 1} aria-label={label}>
      {Array.from({ length: STEPS }, (_, i) => (
        <VStack key={i} className={["pb-dot", i <= step && "pb-dot--on", i === step && "pb-dot--current"].filter(Boolean).join(" ")} />
      ))}
      <Text type="supporting" color="secondary">
        {label}
      </Text>
    </HStack>
  );
}
