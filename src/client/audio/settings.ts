"use client";
import { create } from "zustand";

const KEY = "airport24h.sound";

interface SoundSettings {
  /** Master switch for everything audible. */
  enabled: boolean;
  /** Spoken radio exchanges (needs `enabled`). */
  radio: boolean;
  toggle: () => void;
  toggleRadio: () => void;
  /** Read the saved choice; call once on the client after mount. */
  load: () => void;
}

function save(s: Pick<SoundSettings, "enabled" | "radio">): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ enabled: s.enabled, radio: s.radio }));
  } catch {
    // Private mode or storage full: the choice just isn't remembered.
  }
}

export const useSoundSettings = create<SoundSettings>((set, get) => ({
  enabled: true,
  radio: true,
  toggle: () => {
    set((s) => ({ enabled: !s.enabled }));
    save(get());
  },
  toggleRadio: () => {
    set((s) => ({ radio: !s.radio }));
    save(get());
  },
  load: () => {
    try {
      const v = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<SoundSettings> | null;
      if (v) set({ enabled: v.enabled !== false, radio: v.radio !== false });
    } catch {
      // Ignore a corrupt entry and keep the defaults.
    }
  },
}));
