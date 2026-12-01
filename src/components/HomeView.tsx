"use client";

import { VStack } from "@astryxdesign/core/VStack";
import { HStack } from "@astryxdesign/core/HStack";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { Icon } from "@astryxdesign/core/Icon";
import { ClickableCard } from "@astryxdesign/core/ClickableCard";
import { Button } from "@astryxdesign/core/Button";
import { HistoryIcon, PlusIcon } from "lucide-react";
import { useCopy } from "@/lib/i18n/client";
import { MotionVStack, press, useCalm } from "./motion/primitives";

type Props = {
  entryCount: number | null;
  hasDraft: boolean;
  isFromReminder: boolean;
  isDisabled: boolean;
  onAdd: () => void;
  onHistory: () => void;
  onBrainDump: () => void;
};

/** The whole home screen: two big choices, nothing else competing for attention. */
export function HomeView({ entryCount, hasDraft, isFromReminder, isDisabled, onAdd, onHistory, onBrainDump }: Props) {
  const copy = useCopy();
  const isEmpty = entryCount === 0;

  return (
    <VStack gap={6}>
      <Heading level={1} type="display-3" textWrap="balance">
        {isFromReminder ? copy.capture.reminderHeading : copy.capture.heading}
      </Heading>

      <BigChoice
        label={hasDraft ? copy.home.resume : copy.home.add}
        hint={copy.home.addHint}
        icon={PlusIcon}
        isPrimary
        hasSweep={hasDraft}
        isDisabled={isDisabled}
        onClick={onAdd}
      />
      <BigChoice
        label={copy.home.history}
        hint={entryCount === null ? copy.list.loading : isEmpty ? copy.list.empty : copy.home.historyHint(entryCount)}
        icon={HistoryIcon}
        isDisabled={isDisabled}
        onClick={onHistory}
      />

      {isEmpty && (
        <HStack hAlign="center">
          <Button label={copy.dump.openPrompt} variant="ghost" onClick={onBrainDump} />
        </HStack>
      )}
    </VStack>
  );
}

function BigChoice({
  label,
  hint,
  icon,
  isPrimary = false,
  hasSweep = false,
  isDisabled,
  onClick,
}: {
  label: string;
  hint: string;
  icon: typeof PlusIcon;
  isPrimary?: boolean;
  /** One pass of light across the card: there is an unfinished draft waiting. */
  hasSweep?: boolean;
  isDisabled: boolean;
  onClick: () => void;
}) {
  const calm = useCalm();
  return (
    <MotionVStack
      // Same transform shape in every state so Motion can blend between them.
      initial={false}
      animate={calm({ transform: "translateY(0rem) scale(1)" })}
      whileHover={isDisabled ? undefined : calm({ transform: "translateY(-0.125rem) scale(1)" })}
      whileTap={isDisabled ? undefined : calm({ transform: "translateY(0rem) scale(0.97)" })}
      transition={press}
      className={isPrimary ? "pb-glow" : undefined}
    >
      <ClickableCard label={label} onClick={onClick} isDisabled={isDisabled} className={hasSweep ? "pb-sweep" : undefined} padding={6} variant={isPrimary ? "purple" : "default"} elevation="med">
        <HStack gap={4} vAlign="center">
          <VStack className={isPrimary ? "pb-orb pb-orb--primary" : "pb-orb"} hAlign="center" vAlign="center">
            <Icon icon={icon} size="lg" color={isPrimary ? "inherit" : "accent"} />
          </VStack>
          <VStack gap={1}>
            <Text type="large" weight="bold">
              {label}
            </Text>
            <Text type="supporting" color="secondary" textWrap="pretty">
              {hint}
            </Text>
          </VStack>
        </HStack>
      </ClickableCard>
    </MotionVStack>
  );
}
