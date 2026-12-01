"use client";

import { VStack } from "@astryxdesign/core/VStack";
import { HStack } from "@astryxdesign/core/HStack";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { Token } from "@astryxdesign/core/Token";
import { Icon } from "@astryxdesign/core/Icon";
import { Item } from "@astryxdesign/core/Item";
import { Divider } from "@astryxdesign/core/Divider";
import { Button } from "@astryxdesign/core/Button";
import { CheckIcon, LightBulbIcon } from "@heroicons/react/24/outline";
import { AnimatePresence } from "motion/react";
import { MotionVStack, spring, quick } from "./motion/primitives";
import { useCopy, useFormatDate } from "@/lib/i18n/client";
import type { Match } from "@/lib/entries/match";

/**
 * The "you've solved this before" card: the best strong match is shown in
 * full so the old fix can be read without another tap; weaker matches sit
 * below as a short list.
 */
type Props = {
  matches: Match[];
  isSearching: boolean;
  /** "Used it again". Resolves when stored. */
  onUse: (id: string) => Promise<void>;
};

export function MatchPanel({ matches, isSearching, onUse }: Props) {
  const copy = useCopy();
  const formatDate = useFormatDate();
  const [strong, ...rest] = matches[0]?.tier === "strong" ? matches : [undefined, ...matches];
  const maybes = rest.filter((m): m is Match => Boolean(m));

  return (
    <VStack gap={3} aria-live="polite" aria-busy={isSearching}>
      <AnimatePresence mode="popLayout">
      {strong && (
        <MotionVStack
          key={strong.id}
          className="pb-surface"
          initial={{ opacity: 0, y: 28, scale: 0.94, filter: "blur(6px)" }}
          animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
          exit={{ opacity: 0, y: 12, scale: 0.97, transition: quick }}
          transition={spring}
        >
        <Card variant="purple" padding={5} elevation="high">
          <VStack gap={2}>
            <HStack gap={2} vAlign="center">
              <Icon icon={LightBulbIcon} size="md" color="accent" />
              <Text type="label" color="accent" weight="semibold">
                {copy.match.strongHeading}
              </Text>
            </HStack>
            <Heading level={2} textWrap="pretty">
              {strong.problem}
            </Heading>
            <Text as="p" display="block" textWrap="pretty">
              {strong.solution ?? copy.match.noFix}
            </Text>
            <HStack gap={2} vAlign="center" wrap="wrap">
              <Text type="supporting" color="secondary">
                {copy.match.savedOn(formatDate(strong.created_at))}
                {strong.used_count > 0 && ` · ${copy.list.usedCount(strong.used_count)}`}
              </Text>
              {strong.tags.map((tag) => (
                <Token key={tag} label={tag} size="sm" color="purple" />
              ))}
            </HStack>
            <Button
              label={copy.used.button}
              variant="primary"
              icon={<Icon icon={CheckIcon} size="sm" />}
              clickAction={() => onUse(strong.id)}
            />
          </VStack>
        </Card>
        </MotionVStack>
      )}
      </AnimatePresence>

      {maybes.length > 0 && (
        <VStack gap={1}>
          <Text type="label" color="secondary">
            {copy.match.maybeHeading}
          </Text>
          <VStack gap={0} as="ul" aria-label={copy.match.maybeHeading}>
            {maybes.map((m, i) => (
              <VStack as="li" key={m.id}>
                {i > 0 && <Divider />}
                <Item
                  label={<Text weight="medium">{m.problem}</Text>}
                  description={
                    <Text type="supporting" color="secondary" maxLines={3}>
                      {m.solution ?? copy.match.noFix}
                    </Text>
                  }
                  endContent={
                    <Text type="supporting" color="secondary" hasTabularNumbers>
                      {formatDate(m.created_at)}
                    </Text>
                  }
                  align="first-line"
                />
                <HStack paddingInline={3} paddingBlockEnd={2}>
                  <Button label={copy.used.button} variant="ghost" size="sm" clickAction={() => onUse(m.id)} />
                </HStack>
              </VStack>
            ))}
          </VStack>
        </VStack>
      )}

      {isSearching && matches.length === 0 && (
        <Text type="supporting" color="secondary">
          {copy.match.searching}
        </Text>
      )}
    </VStack>
  );
}
