"use client";

import { useCallback } from "react";
import { useLocale } from "@/lib/i18n/client";
import type { Locale } from "@/lib/i18n/locales";

/**
 * One light tap on the three moments that pay off: a fix saved, an old fix rising,
 * "used it again". Never on ordinary taps, so it stays a reward and not noise.
 *
 * Android browsers: navigator.vibrate. iPhone (iOS 18+): Safari has no vibrate API, but
 * toggling a native switch control gives the system's own light tap, so a hidden one is
 * toggled. Anywhere else nothing happens. Call it from inside a tap handler; browsers
 * ignore it without a recent user gesture.
 */

/** Off for English during the G2 window, so the numbers stay comparable. Flip when G2 ends. */
const HAPTICS_ON: Record<Locale, boolean> = { en: false, zh: true, ja: true };

let iosSwitch: HTMLLabelElement | null = null;

function iosTap() {
  if (!iosSwitch) {
    const label = document.createElement("label");
    label.setAttribute("aria-hidden", "true");
    label.style.cssText = "position:fixed;inset-inline-start:-100vw;opacity:0;pointer-events:none";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.tabIndex = -1;
    // Safari's switch control; it is what carries the tap.
    input.setAttribute("switch", "");
    label.append(input);
    document.body.append(label);
    iosSwitch = label;
  }
  iosSwitch.click();
}

export function pulse() {
  if (typeof window === "undefined") return;
  if (typeof navigator.vibrate === "function") {
    navigator.vibrate(12);
    return;
  }
  if (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent))) {
    iosTap();
  }
}

/** pulse(), or nothing where haptics are off for the current language. */
export function useHaptics(): () => void {
  const { locale } = useLocale();
  return useCallback(() => {
    if (HAPTICS_ON[locale]) pulse();
  }, [locale]);
}
