/** Points: incidents, emergencies that ran out of time, and movements against their schedule. */
import { type Text, tx, type Words } from "@/i18n/text";
import type { Aircraft } from "./aircraft";
import { CLOCK_FACTOR, ON_TIME_TOLERANCE, SCORE } from "./constants";
import { log, type SimState } from "./state";
import type { IncidentKind } from "./types";

export function incident(state: SimState, kind: IncidentKind, message: Text, involved: Aircraft[]): void {
  if (kind === "EMERGENCY_DELAY") {
    state.stats.emergencyFailures++;
    state.stats.score -= SCORE.emergencyDelay;
  } else if (kind === "COLLISION") {
    state.stats.collisions++;
    state.stats.score -= SCORE.collision;
  } else if (kind === "RUNWAY_INCURSION") {
    state.stats.runwayIncursions++;
    state.stats.score -= SCORE.runwayIncursion;
  } else {
    state.stats.separationLosses++;
    state.stats.score -= SCORE.separationLoss;
  }
  log(state, "alert", message, involved.map((a) => a.id));
}

/** Penalises emergencies still in the air at their deadline. */
export function checkEmergencyDeadlines(state: SimState): void {
  for (const ac of state.aircraft.values()) {
    const e = ac.emergency;
    if (e && !e.overdue && !ac.onGround && state.time >= e.deadline) {
      e.overdue = true;
      incident(state, "EMERGENCY_DELAY", tx(`sim.emergencyOverdue.${e.kind}`, { cs: ac.callsign }), [ac]);
    }
  }
}

/** Scores a completed movement; returns a short delay note for the log. */
export function recordMovement(state: SimState, scheduled: number | null, actual: number): Words {
  state.stats.completedMovements++;
  state.stats.score += SCORE.movement;
  if (scheduled === null) {
    state.stats.onTimeMovements++;
    return "";
  }
  const delay = actual - scheduled;
  const delayMin = Math.round((delay * CLOCK_FACTOR) / 60);
  if (delay > 0) state.stats.totalDelay += delay;
  if (delay <= ON_TIME_TOLERANCE) {
    state.stats.onTimeMovements++;
    state.stats.score += SCORE.onTimeBonus;
    return delayMin > 0 ? tx("sim.note.onTimeLate", { min: delayMin }) : tx("sim.note.onTime");
  }
  const lateMin = ((delay - ON_TIME_TOLERANCE) * CLOCK_FACTOR) / 60;
  state.stats.score -= Math.round(lateMin * SCORE.delayPerMinute);
  return tx("sim.note.late", { min: delayMin });
}
