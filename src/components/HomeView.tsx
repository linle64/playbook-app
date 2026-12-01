"use client";

import { VStack } from "@astryxdesign/core/VStack";
import { HStack } from "@astryxdesign/core/HStack";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { Icon } from "@astryxdesign/core/Icon";
import { ClickableCard } from "@astryxdesign/core/ClickableCard";
import { Button } from "@astryxdesign/core/Button";
import { ClockIcon, PlusIcon } from "@heroicons/react/24/outline";
import { useCopy } from "@/lib/i18n/client";
import { MotionVStack, softSpring } from "./motion/primitives";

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
      <MotionVStack gap={1} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={softSpring}>
        <Heading level={1} type="display-3" textWrap="balance">
          {isFromReminder ? copy.capture.reminderHeading : copy.capture.heading}
        </Heading>
      </MotionVStack>

      <BigChoice
        delay={0.04}
        label={hasDraft ? copy.home.resume : copy.home.add}
        hint={copy.home.addHint}
        icon={PlusIcon}
        isPrimary
        isDisabled={isDisabled}
        onClick={onAdd}
      />
      <BigChoice
        delay={0.1}
        label={copy.home.history}
        hint={entryCount === null ? copy.list.loading : isEmpty ? copy.list.empty : copy.home.historyHint(entryCount)}
        icon={ClockIcon}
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
  isDisabled,
  delay,
  onClick,
}: {
  label: string;
  hint: string;
  icon: typeof PlusIcon;
  isPrimary?: boolean;
  isDisabled: boolean;
  delay: number;
  onClick: () => void;
}) {
  return (
    <MotionVStack
      initial={{ opacity: 0, y: 18, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ ...softSpring, delay }}
      whileHover={isDisabled ? undefined : { y: -3 }}
      whileTap={isDisabled ? undefined : { scale: 0.97 }}
      className={isPrimary ? "pb-glow" : undefined}
    >
      <ClickableCard label={label} onClick={onClick} isDisabled={isDisabled} padding={6} variant={isPrimary ? "purple" : "default"} elevation="med">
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
