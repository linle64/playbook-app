"use client";

import { useState } from "react";
import { VStack } from "@astryxdesign/core/VStack";
import { HStack } from "@astryxdesign/core/HStack";
import { Item } from "@astryxdesign/core/Item";
import { Text } from "@astryxdesign/core/Text";
import { TextArea } from "@astryxdesign/core/TextArea";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Button } from "@astryxdesign/core/Button";
import { Token } from "@astryxdesign/core/Token";
import { Icon } from "@astryxdesign/core/Icon";
import { ChevronDownIcon, ChevronRightIcon } from "lucide-react";
import { useCopy, useFormatDate } from "@/lib/i18n/client";
import { parseTags, type Entry, type EntryInput } from "@/lib/entries/schema";
import { RollingNumber } from "./motion/RollingNumber";

type Props = {
  entry: Entry;
  isOpen: boolean;
  onToggle: () => void;
  onUpdate: (id: string, input: EntryInput) => Promise<boolean>;
  onDelete: (entry: Entry) => void;
  onUse: (id: string) => Promise<void>;
};

export function EntryRow({ entry, isOpen, onToggle, onUpdate, onDelete, onUse }: Props) {
  const copy = useCopy();
  const formatDate = useFormatDate();
  const [isEditing, setIsEditing] = useState(false);

  return (
    <VStack gap={3}>
      <Item
        label={<Text weight="semibold">{entry.problem}</Text>}
        description={
          entry.ai_status === "pending" ? (
            <Text type="supporting" color="accent">
              {copy.capture.organizing}
            </Text>
          ) : isOpen ? undefined : (
            <Text type="supporting" color="secondary" maxLines={2}>
              {entry.solution ?? copy.list.noSolution}
            </Text>
          )
        }
        startContent={<Icon icon={isOpen ? ChevronDownIcon : ChevronRightIcon} size="sm" color="secondary" />}
        endContent={
          <VStack gap={0} hAlign="end">
            <Text type="supporting" color="secondary" hasTabularNumbers>
              {formatDate(entry.created_at)}
            </Text>
            {entry.used_count > 0 && (
              <RollingNumber value={entry.used_count} suffix="×" type="supporting" color="accent" />
            )}
          </VStack>
        }
        align="first-line"
        density="spacious"
        onClick={() => {
          if (isOpen) setIsEditing(false);
          onToggle();
        }}
        aria-expanded={isOpen}
      />
      {isOpen &&
        (isEditing ? (
          <EntryEditor
            entry={entry}
            onCancel={() => setIsEditing(false)}
            onSave={async (input) => {
              const ok = await onUpdate(entry.id, input);
              if (ok) setIsEditing(false);
              return ok;
            }}
          />
        ) : (
          <EntryDetail
            entry={entry}
            onEdit={() => setIsEditing(true)}
            onDelete={() => onDelete(entry)}
            onUse={() => onUse(entry.id)}
          />
        ))}
    </VStack>
  );
}

function EntryDetail({
  entry,
  onEdit,
  onDelete,
  onUse,
}: {
  entry: Entry;
  onEdit: () => void;
  onDelete: () => void;
  onUse: () => Promise<void>;
}) {
  const copy = useCopy();
  return (
    <VStack gap={3} paddingInline={3} paddingBlockEnd={3}>
      <Text as="p" display="block" textWrap="pretty">
        {entry.solution ?? copy.list.noSolution}
      </Text>
      {entry.context && (
        <Text as="p" display="block" type="supporting" color="secondary">
          {entry.context}
        </Text>
      )}
      {entry.ai_status === "failed" && (
        <Text as="p" display="block" type="supporting" color="secondary">
          {copy.capture.organizeFailed}
        </Text>
      )}
      {entry.tags.length > 0 && (
        <HStack gap={1} wrap="wrap">
          {entry.tags.map((tag) => (
            <Token key={tag} label={tag} size="sm" color="purple" />
          ))}
        </HStack>
      )}
      {entry.used_count > 0 && (
        <Text type="supporting" color="secondary">
          {copy.list.usedCount(entry.used_count)}
        </Text>
      )}
      <HStack gap={2} wrap="wrap">
        <Button label={copy.used.button} variant="primary" clickAction={onUse} />
        <Button label={copy.list.edit} variant="secondary" onClick={onEdit} />
        <Button label={copy.list.delete} variant="ghost" onClick={onDelete} />
      </HStack>
    </VStack>
  );
}

function EntryEditor({
  entry,
  onSave,
  onCancel,
}: {
  entry: Entry;
  onSave: (input: EntryInput) => Promise<boolean>;
  onCancel: () => void;
}) {
  const copy = useCopy();
  const [problem, setProblem] = useState(entry.problem);
  const [solution, setSolution] = useState(entry.solution ?? "");
  const [context, setContext] = useState(entry.context ?? "");
  const [tags, setTags] = useState(entry.tags.join(", "));
  const [isSaving, setIsSaving] = useState(false);
  const isProblemEmpty = !problem.trim();

  const save = async () => {
    if (isProblemEmpty) return;
    setIsSaving(true);
    await onSave({ problem, solution, context, tags: parseTags(tags) });
    setIsSaving(false);
  };

  return (
    <VStack gap={3} paddingInline={3} paddingBlockEnd={3}>
      <TextArea
        label={copy.capture.problemLabel}
        value={problem}
        onChange={setProblem}
        rows={2}
        isRequired
        htmlMaxLength={2000}
        status={isProblemEmpty ? { type: "error", message: copy.errors.needProblem } : undefined}
      />
      <TextArea label={copy.capture.solutionLabel} value={solution} onChange={setSolution} rows={4} htmlMaxLength={10000} />
      <TextArea
        label={copy.list.contextLabel}
        description={copy.list.contextDescription}
        value={context}
        onChange={setContext}
        rows={2}
        isOptional
        htmlMaxLength={2000}
      />
      <TextInput
        label={copy.capture.tagsLabel}
        description={copy.capture.tagsDescription}
        value={tags}
        onChange={setTags}
        autoCapitalize="none"
      />
      <HStack gap={2} wrap="wrap">
        <Button
          label={copy.list.saveChanges}
          variant="primary"
          onClick={save}
          isLoading={isSaving}
          isDisabled={isProblemEmpty}
        />
        <Button label={copy.list.cancel} variant="ghost" onClick={onCancel} />
      </HStack>
    </VStack>
  );
}
