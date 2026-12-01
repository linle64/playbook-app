"use client";

import { useMemo, useState } from "react";
import { VStack } from "@astryxdesign/core/VStack";
import { HStack } from "@astryxdesign/core/HStack";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Button } from "@astryxdesign/core/Button";
import { Icon } from "@astryxdesign/core/Icon";
import { Text } from "@astryxdesign/core/Text";
import { PlusIcon } from "lucide-react";
import { useCopy } from "@/lib/i18n/client";
import type { Entry, EntryInput } from "@/lib/entries/schema";
import { EntryList } from "./EntryList";
import { MotionVStack, useEnter } from "./motion/primitives";

type Props = {
  entries: Entry[];
  /** The entry just saved: it lands in the list with a glow. */
  highlightId: string | null;
  onAdd: () => void;
  onUpdate: (id: string, input: EntryInput) => Promise<boolean>;
  onDelete: (entry: Entry) => void;
  onUse: (id: string) => Promise<void>;
};

/** Everything saved so far, newest first, with a quick text filter on top. */
export function HistoryView({ entries, highlightId, onAdd, onUpdate, onDelete, onUse }: Props) {
  const copy = useCopy();
  const enter = useEnter();
  const [query, setQuery] = useState("");

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter((e) => [e.problem, e.solution ?? "", e.context ?? "", ...e.tags].join(" ").toLowerCase().includes(q));
  }, [entries, query]);

  return (
    <MotionVStack gap={5} {...enter}>
      <HStack gap={2} vAlign="center">
        <VStack width="100%">
          <TextInput
            type="search"
            label={copy.history.searchLabel}
            isLabelHidden
            value={query}
            onChange={setQuery}
            placeholder={copy.history.searchPlaceholder}
            startIcon="search"
            hasClear
            size="lg"
          />
        </VStack>
        <Button label={copy.home.add} variant="primary" size="lg" icon={<Icon icon={PlusIcon} size="md" />} isIconOnly onClick={onAdd} />
      </HStack>

      {query.trim() && visible.length === 0 ? (
        <Text color="secondary">{copy.history.noResults}</Text>
      ) : (
        <EntryList entries={visible} highlightId={highlightId} onUpdate={onUpdate} onDelete={onDelete} onUse={onUse} />
      )}
    </MotionVStack>
  );
}
