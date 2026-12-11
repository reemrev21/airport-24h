"use client";
/**
 * Graphics quality. "auto" starts at high and steps down (or back up) with
 * the frame rate; the other choices pin a level. Only the choice is saved.
 *
 * - high: ambient occlusion, bloom, tone mapping, SMAA, up to 2× pixel ratio
 * - medium: bloom and tone mapping with MSAA, up to 1.5× pixel ratio
 * - low: no post-processing, 1× pixel ratio
 */
import { create } from "zustand";

export type Quality = "high" | "medium" | "low";
export type QualityChoice = "auto" | Quality;

const KEY = "airport24h.graphics";
const LEVELS: readonly Quality[] = ["low", "medium", "high"];
const CHOICES: readonly QualityChoice[] = ["auto", "high", "medium", "low"];

export const QUALITY_LABEL: Record<QualityChoice, string> = {
  auto: "자동",
  high: "높음",
  medium: "보통",
  low: "낮음",
};

/** One level up (`1`) or down (`-1`), stopping at the ends. */
export function stepQuality(level: Quality, dir: 1 | -1): Quality {
  const i = LEVELS.indexOf(level) + dir;
  return LEVELS[Math.max(0, Math.min(LEVELS.length - 1, i))]!;
}

/** The choice after `choice` on the settings button. */
export function nextChoice(choice: QualityChoice): QualityChoice {
  return CHOICES[(CHOICES.indexOf(choice) + 1) % CHOICES.length]!;
}

interface GraphicsSettings {
  choice: QualityChoice;
  /** Where auto mode has settled; ignored for a pinned choice. */
  autoLevel: Quality;
  cycle: () => void;
  /** Auto mode only: move one level with the frame rate. */
  adapt: (dir: 1 | -1) => void;
  /** Read the saved choice; call once on the client after mount. */
  load: () => void;
}

export const useGraphics = create<GraphicsSettings>((set, get) => ({
  choice: "auto",
  autoLevel: "high",
  cycle: () => {
    // A fresh "auto" starts from the top again.
    const choice = nextChoice(get().choice);
    set({ choice, autoLevel: "high" });
    try {
      localStorage.setItem(KEY, choice);
    } catch {
      // Private mode or storage full: the choice just isn't remembered.
    }
  },
  adapt: (dir) => {
    if (get().choice === "auto") set((s) => ({ autoLevel: stepQuality(s.autoLevel, dir) }));
  },
  load: () => {
    try {
      const v = localStorage.getItem(KEY) as QualityChoice | null;
      if (v && CHOICES.includes(v)) set({ choice: v });
    } catch {
      // Keep the default.
    }
  },
}));

/** The level actually rendered. */
export function effectiveQuality(s: Pick<GraphicsSettings, "choice" | "autoLevel">): Quality {
  return s.choice === "auto" ? s.autoLevel : s.choice;
}
