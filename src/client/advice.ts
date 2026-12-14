/** The one piece of advice a result screen gives for the next run. */
import type { ModeId, Stats } from "@/sim/types";

export type Advice = "collision" | "incursion" | "separation" | "emergency" | "noFlights" | "onTime";

/** Below this on-time share the result points at punctuality. */
const ON_TIME_GOAL = 0.8;

/**
 * What went most wrong, safety first. Nothing for modes without a score to
 * improve, or for a run with nothing to fix.
 */
export function adviceFor(stats: Stats, mode: ModeId): Advice | null {
  if (mode === "tutorial" || mode === "sandbox" || mode === "observe") return null;
  if (stats.collisions > 0) return "collision";
  if (stats.runwayIncursions > 0) return "incursion";
  if (stats.separationLosses > 0) return "separation";
  if (stats.emergencyFailures > 0) return "emergency";
  if (stats.completedMovements === 0) return "noFlights";
  if (stats.onTimeMovements / stats.completedMovements < ON_TIME_GOAL) return "onTime";
  return null;
}
