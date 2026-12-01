/** Day (light) or night (dark) look. Day is the default; the choice lives in a cookie so the first paint matches. */
export const COLOR_MODES = ["light", "dark"] as const;
export type ColorMode = (typeof COLOR_MODES)[number];
export const DEFAULT_COLOR_MODE: ColorMode = "light";
export const COLOR_MODE_COOKIE = "pb_mode";

/** Browser chrome color per mode; matches --color-background-body in the playbook theme. */
export const THEME_COLOR: Record<ColorMode, string> = { light: "#ffffff", dark: "#181a2a" };

export function isColorMode(value: unknown): value is ColorMode {
  return typeof value === "string" && (COLOR_MODES as readonly string[]).includes(value);
}
