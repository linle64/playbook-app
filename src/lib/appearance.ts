/**
 * Look: follow the phone (system), day (light) or night (dark). System is the default.
 * An explicit choice lives in a cookie so the first paint matches; with system the
 * page carries no data-theme and the theme's light-dark() tokens follow the OS.
 */
export const COLOR_MODES = ["system", "light", "dark"] as const;
export type ColorMode = (typeof COLOR_MODES)[number];
export type ResolvedColorMode = Exclude<ColorMode, "system">;
export const DEFAULT_COLOR_MODE: ColorMode = "system";
export const COLOR_MODE_COOKIE = "pb_mode";
/** Browser chrome color per mode; matches --color-background-body in the playbook theme. */
export const THEME_COLOR: Record<ResolvedColorMode, string> = { light: "#ffffff", dark: "#181a2a" };
/** Media query each theme-color tag answers to when the look follows the system. */
export const THEME_COLOR_MEDIA: Record<ResolvedColorMode, string> = {
  light: "(prefers-color-scheme: light)",
  dark: "(prefers-color-scheme: dark)",
};
export function isColorMode(value: unknown): value is ColorMode {
  return typeof value === "string" && (COLOR_MODES as readonly string[]).includes(value);
}
