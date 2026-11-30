"use client";

import { Fragment, useState } from "react";
import { VStack } from "@astryxdesign/core/VStack";
import { HStack } from "@astryxdesign/core/HStack";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { Divider } from "@astryxdesign/core/Divider";
import { ToggleButton } from "@astryxdesign/core/ToggleButton";
import { Button } from "@astryxdesign/core/Button";
import { useCopy } from "@/lib/i18n/client";
import { collectTags, filterByTags, type Entry, type EntryInput } from "@/lib/entries/schema";
import { EntryRow } from "./EntryRow";

type Props = {
  entries: Entry[];
  onUpdate: (id: string, input: EntryInput) => Promise<boolean>;
  onDelete: (entry: Entry) => void;
  onUse: (id: string) => Promise<void>;
};

export function EntryList({ entries, onUpdate, onDelete, onUse }: Props) {
  const copy = useCopy();
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);

  const allTags = collectTags(entries);
  // Drop selected tags that no longer exist (e.g. after the last entry with it was deleted).
  const activeTags = selectedTags.filter((tag) => allTags.includes(tag));
  const visible = filterByTags(entries, activeTags);

  const toggleTag = (tag: string, isPressed: boolean) =>
    setSelectedTags((tags) => (isPressed ? [...tags, tag] : tags.filter((t) => t !== tag)));

  return (
    <VStack gap={4} as="section" aria-labelledby="playbook-list-heading">
      <HStack gap={2} hAlign="between" vAlign="center" wrap="wrap">
        <Heading level={2} id="playbook-list-heading">
          {copy.list.heading}
        </Heading>
        <Text type="supporting" color="secondary" hasTabularNumbers>
          {copy.list.count(visible.length)}
        </Text>
      </HStack>

      {allTags.length > 0 && (
        <HStack gap={2} wrap="wrap" role="group" aria-label={copy.list.filterLabel}>
          {allTags.map((tag) => (
            <ToggleButton
              key={tag}
              label={tag}
              size="sm"
              isPressed={activeTags.includes(tag)}
              onPressedChange={(isPressed) => toggleTag(tag, isPressed)}
            >
              {tag}
            </ToggleButton>
          ))}
          {activeTags.length > 0 && (
            <Button label={copy.list.clearFilter} variant="ghost" size="sm" onClick={() => setSelectedTags([])} />
          )}
        </HStack>
      )}

      {visible.length === 0 ? (
        <Text type="body" color="secondary" as="p" display="block">
          {entries.length === 0 ? copy.list.empty : copy.list.emptyFiltered}
        </Text>
      ) : (
        <VStack gap={0} as="ul" aria-label={copy.list.heading}>
          {visible.map((entry, i) => (
            <Fragment key={entry.id}>
              {i > 0 && <Divider />}
              <VStack as="li">
                <EntryRow
                  entry={entry}
                  isOpen={openId === entry.id}
                  onToggle={() => setOpenId((id) => (id === entry.id ? null : entry.id))}
                  onUpdate={onUpdate}
                  onDelete={onDelete}
                  onUse={onUse}
                />
              </VStack>
            </Fragment>
          ))}
        </VStack>
      )}
    </VStack>
  );
}
