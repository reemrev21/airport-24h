"use client";
/**
 * Graphics quality. "auto" starts at high (medium on phones and small
 * machines) and steps down or back up with the frame rate; the other choices
 * pin a level. Only the choice is saved.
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
/** Named on screen by `ui.quality.<choice>`. */
const CHOICES: readonly QualityChoice[] = ["auto", "high", "medium", "low"];

/** One level up (`1`) or down (`-1`), stopping at the ends. */
export function stepQuality(level: Quality, dir: 1 | -1): Quality {
  const i = LEVELS.indexOf(level) + dir;
  return LEVELS[Math.max(0, Math.min(LEVELS.length - 1, i))]!;
}

/** The choice after `choice` on the settings button. */
export function nextChoice(choice: QualityChoice): QualityChoice {
  return CHOICES[(CHOICES.indexOf(choice) + 1) % CHOICES.length]!;
}

/** What the browser says about the machine; all optional, and absent outside a browser. */
export interface DeviceHints {
  /** GB of memory, as `navigator.deviceMemory` rounds it. */
  memory?: number;
  cores?: number;
  /** A touch screen is the main pointer. */
  touch?: boolean;
}

/**
 * Where auto mode starts. A phone or a small machine starts one level down, so
 * its first seconds aren't spent on the heaviest effects; the frame rate takes
 * it back up if it can keep up.
 */
export function startLevel(d: DeviceHints): Quality {
  return d.touch || (d.memory ?? 8) <= 4 || (d.cores ?? 8) <= 4 ? "medium" : "high";
}

function deviceHints(): DeviceHints {
  if (typeof navigator === "undefined") return {};
  return {
    memory: (navigator as Navigator & { deviceMemory?: number }).deviceMemory,
    cores: navigator.hardwareConcurrency,
    touch: typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches,
  };
}

interface GraphicsSettings {
  choice: QualityChoice;
  /** Where auto mode has settled; ignored for a pinned choice. */
  autoLevel: Quality;
  cycle: () => void;
  /** Auto mode only: move one level with the frame rate. */
  adapt: (dir: 1 | -1) => void;
  /** Read the saved choice and size up the machine; call once on the client after mount. */
  load: () => void;
}

export const useGraphics = create<GraphicsSettings>((set, get) => ({
  choice: "auto",
  autoLevel: "high",
  cycle: () => {
    // A fresh "auto" starts over.
    const choice = nextChoice(get().choice);
    set({ choice, autoLevel: startLevel(deviceHints()) });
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
    set({ autoLevel: startLevel(deviceHints()) });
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
