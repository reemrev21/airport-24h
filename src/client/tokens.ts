"use client";
/**
 * The colour tokens as values, for what cannot take a CSS variable: the canvas radar and
 * the markers drawn in the 3D view. Read from the page (src/app/tokens.css), so a theme is
 * defined in one place; read again when the theme changes, which redraws those marks and
 * rebuilds nothing.
 */
import { useMemo } from "react";
import { useTheme } from "./theme";

const NAMES = {
  background: "--color-background",
  surface: "--color-surface",
  surfaceElevated: "--color-surface-elevated",
  border: "--color-border",
  borderStrong: "--color-border-strong",
  accent: "--color-accent",
  onAccent: "--color-on-accent",
  textPrimary: "--color-text-primary",
  textSecondary: "--color-text-secondary",
  textDisabled: "--color-text-disabled",
  success: "--color-success",
  warning: "--color-warning",
  danger: "--color-danger",
  info: "--color-info",
  marker: "--color-marker",
} as const;

export type Tokens = Record<keyof typeof NAMES, string>;

/** The default theme, for the server and for a page whose styles are not in yet. */
const FALLBACK: Tokens = {
  background: "#0a0b0d",
  surface: "#15161a",
  surfaceElevated: "#1e2025",
  border: "rgba(255, 244, 220, 0.12)",
  borderStrong: "rgba(255, 244, 220, 0.3)",
  accent: "#f5b942",
  onAccent: "#181005",
  textPrimary: "#ece8dc",
  textSecondary: "#a09c90",
  textDisabled: "#65625a",
  success: "#78b9a7",
  warning: "#e49a58",
  danger: "#db6267",
  info: "#8faabd",
  marker: "#f5b942",
};

export function readTokens(): Tokens {
  if (typeof document === "undefined") return FALLBACK;
  const style = getComputedStyle(document.documentElement);
  const out = { ...FALLBACK };
  for (const key of Object.keys(NAMES) as Array<keyof typeof NAMES>) {
    const v = style.getPropertyValue(NAMES[key]).trim();
    if (v) out[key] = v;
  }
  return out;
}

/** The tokens of the theme in use; a new object only when the theme changes. */
export function useTokens(): Tokens {
  const theme = useTheme((s) => s.theme);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the theme is what the page's values depend on
  return useMemo(() => readTokens(), [theme]);
}
