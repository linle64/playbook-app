"use client";
import { motion, useReducedMotion, type Transition } from "motion/react";
import { useCallback } from "react";
import { VStack } from "@astryxdesign/core/VStack";
import { HStack } from "@astryxdesign/core/HStack";

/**
 * Motion-enabled Astryx stacks: layout stays Astryx (no raw divs), Motion only
 * drives transform/opacity. Every animation respects the OS "reduce motion"
 * setting through <MotionConfig reducedMotion="user"> in the app providers.
 *
 * Movement uses full `transform` strings, not the x/y/scale shorthands, so the
 * browser can run it off the main thread while the page is busy.
 */
export const MotionVStack = motion.create(VStack);
export const MotionHStack = motion.create(HStack);

/** Strong ease-out: fast start, so the user sees the response at once. */
export const easeOut = [0.23, 1, 0.32, 1] as const;

/** One shared rhythm for the whole app. */
export const spring: Transition = { type: "spring", stiffness: 420, damping: 34, mass: 0.9 };
export const softSpring: Transition = { type: "spring", stiffness: 260, damping: 26 };
export const quick: Transition = { duration: 0.12, ease: easeOut };
export const settle: Transition = { duration: 0.22, ease: easeOut };
/** Press feedback on big tappable cards. */
export const press: Transition = { duration: 0.12, ease: easeOut };

type Target = Record<string, unknown> & { transition?: Transition };

/**
 * Motion's reducedMotion="user" only skips shorthand keys (x, y, scale…), not a
 * raw `transform` string or `filter`. Wrap targets with this so reduced motion
 * keeps the fade and drops the movement.
 */
export function useCalm(): <T extends Target | false | undefined>(target: T) => T {
  const reduce = useReducedMotion();
  return useCallback(
    <T extends Target | false | undefined>(target: T): T => {
      if (!reduce || !target) return target;
      const rest: Target = { ...target };
      delete rest.transform;
      delete rest.filter;
      return rest as T;
    },
    [reduce],
  );
}

/** Entrance used by every screen: rises a little, fades in. */
export const enter = {
  initial: { opacity: 0, transform: "translateY(0.5rem)" },
  animate: { opacity: 1, transform: "translateY(0rem)" },
  exit: { opacity: 0, transform: "translateY(-0.25rem)", transition: quick },
  transition: settle,
};

/** `enter`, with movement removed under reduced motion. */
export function useEnter() {
  const calm = useCalm();
  return { initial: calm(enter.initial), animate: calm(enter.animate), exit: calm(enter.exit), transition: enter.transition };
}
