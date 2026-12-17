"use client";
/**
 * Colour theme of the interface. The layout and the components are the same in each;
 * a theme is one set of the semantic colour tokens (`:root[data-theme]` in
 * src/app/tokens.css). The choice is saved, under ids that never change.
 *
 * - board: a black departures board, amber (the default)
 * - sign: Aviation — graphite panels and airfield-sign yellow
 * - radar: a scope room, deep blue with a cool trace
 * - terminal: the green of a departure-control screen
 * - paper: a light strip board
 */
import { create } from "zustand";

export const THEMES = ["board", "sign", "radar", "terminal", "paper"] as const;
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
  theme: "board",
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
