"use client";
/**
 * Colour theme of the interface. The layout is the same in each; only the
 * colours change (`:root[data-theme]` in globals.css). The choice is saved.
 *
 * - sign: navy panels and airfield-sign yellow (the default)
 * - paper: a light strip board
 * - board: a black departures board, amber and green
 */
import { create } from "zustand";

export const THEMES = ["sign", "paper", "board"] as const;
export type Theme = (typeof THEMES)[number];

const KEY = "airport24h.theme";

function apply(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
}

interface ThemeSettings {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  /** Read the saved choice; call once on the client after mount. */
  load: () => void;
}

export const useTheme = create<ThemeSettings>((set) => ({
  theme: "sign",
  setTheme: (theme) => {
    set({ theme });
    apply(theme);
    try {
      localStorage.setItem(KEY, theme);
    } catch {
      // Private mode or storage full: the choice just isn't remembered.
    }
  },
  load: () => {
    try {
      const v = localStorage.getItem(KEY) as Theme | null;
      if (v && THEMES.includes(v)) {
        set({ theme: v });
        apply(v);
      }
    } catch {
      // Keep the default.
    }
  },
}));
