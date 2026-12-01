"use client";

import { motion, type Transition } from "motion/react";
import { VStack } from "@astryxdesign/core/VStack";
import { HStack } from "@astryxdesign/core/HStack";

/**
 * Motion-enabled Astryx stacks: layout stays Astryx (no raw divs), Motion only
 * drives transform/opacity. Every animation respects the OS "reduce motion"
 * setting through <MotionConfig reducedMotion="user"> in the app providers.
 */
export const MotionVStack = motion.create(VStack);
export const MotionHStack = motion.create(HStack);

/** One shared rhythm for the whole app. */
export const spring: Transition = { type: "spring", stiffness: 420, damping: 34, mass: 0.9 };
export const softSpring: Transition = { type: "spring", stiffness: 260, damping: 26 };
export const quick: Transition = { duration: 0.18, ease: [0.2, 0, 0, 1] };

/** Entrance used by every screen: rises a little, fades in. */
export const enter = {
  initial: { opacity: 0, y: 14 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -8, transition: quick },
  transition: softSpring,
};
