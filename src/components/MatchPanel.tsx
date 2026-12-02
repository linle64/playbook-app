"use client";
import { useEffect } from "react";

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
import { CheckIcon, LightbulbIcon } from "lucide-react";
import { AnimatePresence } from "motion/react";
import { MotionVStack, spring, quick, useCalm } from "./motion/primitives";
import { useCopy, useFormatDate } from "@/lib/i18n/client";
import type { Match } from "@/lib/entries/match";
import { useHaptics } from "@/lib/haptics";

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
  const calm = useCalm();
  const formatDate = useFormatDate();
  const [strong, ...rest] = matches[0]?.tier === "strong" ? matches : [undefined, ...matches];
  const maybes = rest.filter((m): m is Match => Boolean(m));
  const haptic = useHaptics();
  const strongId = strong?.id;
  // An old fix rising is the moment the app exists for: one light tap when it appears.
  useEffect(() => {
    if (strongId) haptic();
  }, [strongId, haptic]);

  return (
    <VStack gap={3} aria-live="polite" aria-busy={isSearching}>
      <AnimatePresence mode="popLayout">
      {strong && (
        <MotionVStack
          key={strong.id}
          className="pb-surface"
          initial={calm({ opacity: 0, transform: "translateY(1.25rem) scale(0.96)", filter: "blur(0.25rem)" })}
          animate={calm({ opacity: 1, transform: "translateY(0rem) scale(1)", filter: "blur(0rem)" })}
          exit={calm({ opacity: 0, transform: "translateY(0.5rem) scale(0.98)", filter: "blur(0rem)", transition: quick })}
          transition={spring}
        >
        <Card variant="purple" padding={5} elevation="high">
          <VStack gap={2}>
            <HStack gap={2} vAlign="center">
              <Icon icon={LightbulbIcon} size="md" color="accent" />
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
