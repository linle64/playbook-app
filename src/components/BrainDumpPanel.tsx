"use client";

import { useState } from "react";
import { VStack } from "@astryxdesign/core/VStack";
import { HStack } from "@astryxdesign/core/HStack";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { TextArea } from "@astryxdesign/core/TextArea";
import { Button } from "@astryxdesign/core/Button";
import { CheckboxInput } from "@astryxdesign/core/CheckboxInput";
import { Token } from "@astryxdesign/core/Token";
import { useCopy } from "@/lib/i18n/client";
import { MAX_RAW_LENGTH, type Entry, type EntryInput } from "@/lib/entries/schema";
import { previewBrainDump, saveBrainDump } from "@/app/actions/entries";

type Candidate = EntryInput & { keep: boolean };

/**
 * Cold-start helper: write several fixes in one go, let AI split them, untick
 * the ones to drop, save the rest. Inline on the page, never a modal.
 */
export function BrainDumpPanel({
  onSaved,
  onClose,
  onError,
}: {
  onSaved: (entries: Entry[]) => void;
  onClose: () => void;
  onError: (message?: string) => void;
}) {
  const copy = useCopy();
  const [text, setText] = useState("");
  const [candidates, setCandidates] = useState<Candidate[] | null>(null);
  const [isWorking, setIsWorking] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const split = async () => {
    if (!text.trim()) return;
    setIsWorking(true);
    setNotice(null);
    const result = await previewBrainDump(text);
    setIsWorking(false);
    if (!result.ok) return onError(result.message);
    if (result.data.length === 0) return setNotice(copy.dump.nothingFound);
    setCandidates(result.data.map((item) => ({ ...item, keep: true })));
  };

  const kept = candidates?.filter((c) => c.keep) ?? [];

  const save = async () => {
    if (kept.length === 0) return;
    setIsWorking(true);
    const result = await saveBrainDump(kept.map(({ keep: _keep, ...item }) => (void _keep, item)));
    setIsWorking(false);
    if (!result.ok) return onError(result.message);
    onSaved(result.data);
  };

  return (
    <Card padding={4}>
      <VStack gap={4}>
        <VStack gap={1}>
          <Heading level={2}>{copy.dump.heading}</Heading>
          <Text type="supporting" color="secondary">
            {copy.dump.description}
          </Text>
        </VStack>

        {candidates === null ? (
          <>
            <TextArea
              label={copy.dump.label}
              isLabelHidden
              value={text}
              onChange={setText}
              placeholder={copy.dump.placeholder}
              rows={8}
              size="lg"
              hasAutoFocus
              htmlMaxLength={MAX_RAW_LENGTH}
            />
            {notice && (
              <Text type="supporting" color="secondary">
                {notice}
              </Text>
            )}
            <HStack gap={2} wrap="wrap">
              <Button
                label={copy.dump.split}
                variant="primary"
                onClick={split}
                isLoading={isWorking}
                isDisabled={!text.trim()}
              />
              <Button label={copy.dump.cancel} variant="ghost" onClick={onClose} />
            </HStack>
          </>
        ) : (
          <>
            <Text weight="medium">{copy.dump.review(candidates.length)}</Text>
            <VStack gap={3} as="ul" aria-label={copy.dump.heading}>
              {candidates.map((c, i) => (
                <VStack as="li" key={i} gap={1}>
                  <CheckboxInput
                    label={c.problem}
                    description={c.solution ?? copy.list.noSolution}
                    value={c.keep}
                    onChange={(keep) =>
                      setCandidates((list) => list!.map((item, j) => (j === i ? { ...item, keep } : item)))
                    }
                  />
                  {c.tags && c.tags.length > 0 && (
                    <HStack gap={1} wrap="wrap" paddingInlineStart={8}>
                      {c.tags.map((tag) => (
                        <Token key={tag} label={tag} size="sm" color="teal" />
                      ))}
                    </HStack>
                  )}
                </VStack>
              ))}
            </VStack>
            <HStack gap={2} wrap="wrap">
              <Button
                label={copy.dump.save(kept.length)}
                variant="primary"
                onClick={save}
                isLoading={isWorking}
                isDisabled={kept.length === 0}
              />
              <Button label={copy.dump.back} variant="ghost" onClick={() => setCandidates(null)} />
            </HStack>
          </>
        )}
      </VStack>
    </Card>
  );
}
