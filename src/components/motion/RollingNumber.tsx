"use client";
import { AnimatePresence } from "motion/react";
import { HStack } from "@astryxdesign/core/HStack";
import { Text, type TextProps } from "@astryxdesign/core/Text";
import { MotionHStack, settle, useCalm } from "./primitives";

/**
 * A count that rolls up when it grows: the old number slides out above, the new
 * one rises in. Used for "used again", the moment the app pays off.
 * Under reduced motion it only crossfades.
 */
export function RollingNumber({ value, suffix = "", ...text }: { value: number; suffix?: string } & Omit<TextProps, "children">) {
  const calm = useCalm();
  return (
    <HStack className="pb-roll" vAlign="center">
      <AnimatePresence mode="popLayout" initial={false}>
        <MotionHStack
          key={value}
          initial={calm({ opacity: 0, transform: "translateY(100%)" })}
          animate={calm({ opacity: 1, transform: "translateY(0%)" })}
          exit={calm({ opacity: 0, transform: "translateY(-100%)" })}
          transition={settle}
        >
          <Text {...text} hasTabularNumbers>
            {`${value}${suffix}`}
          </Text>
        </MotionHStack>
      </AnimatePresence>
    </HStack>
  );
}
