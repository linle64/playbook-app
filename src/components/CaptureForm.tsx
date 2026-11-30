"use client";

import { useEffect, useState, type FormEvent, type KeyboardEvent } from "react";
import { VStack } from "@astryxdesign/core/VStack";
import { HStack } from "@astryxdesign/core/HStack";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { TextArea } from "@astryxdesign/core/TextArea";
import { Button } from "@astryxdesign/core/Button";
import { useCopy } from "@/lib/i18n/client";
import { MAX_RAW_LENGTH } from "@/lib/entries/schema";
import { EMPTY_DRAFT, clearDraft, loadDraft, saveDraft, type Draft } from "@/lib/entries/draft";
import { useMatches } from "@/lib/entries/use-matches";
import { MatchPanel } from "./MatchPanel";

type Props = {
  /** Resolves true when the note was stored. On false the text stays in the box. */
  onSave: (rawText: string) => Promise<boolean>;
  onUse: (id: string) => Promise<void>;
  isDisabled?: boolean;
  /** Opened from the weekly reminder notification. */
  isFromReminder?: boolean;
};

/**
 * One box for both jobs: write down a fix you just found, or describe a
 * problem you're stuck on. Either way, old fixes for similar problems show up
 * underneath while you type.
 */
export function CaptureForm({ onSave, onUse, isDisabled = false, isFromReminder = false }: Props) {
  const copy = useCopy();
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { matches, isSearching } = useMatches(draft.text, !isDisabled);

  // Restore the draft after mount (localStorage is not available during SSR).
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time sync from localStorage
    setDraft(loadDraft());
  }, []);

  const update = (text: string) => {
    const next = { text };
    setDraft(next);
    saveDraft(next);
    if (text.trim()) setError(null);
  };

  const submit = async () => {
    if (isSaving || isDisabled) return;
    if (!draft.text.trim()) {
      setError(copy.errors.needWhatHappened);
      return;
    }
    setIsSaving(true);
    const ok = await onSave(draft.text);
    setIsSaving(false);
    if (ok) {
      setDraft(EMPTY_DRAFT);
      clearDraft();
    }
  };

  // Cmd/Ctrl + Enter saves.
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      void submit();
    }
  };

  const hasDraft = Boolean(draft.text);

  return (
    <VStack gap={4}>
      <VStack
        gap={4}
        as="form"
        onKeyDown={onKeyDown}
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          void submit();
        }}
      >
        <Heading level={1} type="display-3">
          {isFromReminder ? copy.capture.reminderHeading : copy.capture.heading}
        </Heading>
        <TextArea
          label={copy.capture.noteLabel}
          description={copy.capture.noteDescription}
          value={draft.text}
          onChange={update}
          placeholder={copy.capture.notePlaceholder}
          rows={4}
          size="lg"
          hasAutoFocus
          htmlMaxLength={MAX_RAW_LENGTH}
          status={error ? { type: "error", message: error } : undefined}
        />
        <Button
          type="submit"
          label={copy.capture.save}
          variant="primary"
          size="lg"
          width="100%"
          isLoading={isSaving}
          isDisabled={isDisabled}
        />
        {hasDraft && (
          <HStack gap={2} hAlign="between" vAlign="center">
            <Text type="supporting" color="secondary">
              {copy.capture.draftKept}
            </Text>
            <Button label={copy.capture.clear} variant="ghost" size="sm" onClick={() => update("")} />
          </HStack>
        )}
      </VStack>
      <MatchPanel matches={matches} isSearching={isSearching} onUse={onUse} />
    </VStack>
  );
}
