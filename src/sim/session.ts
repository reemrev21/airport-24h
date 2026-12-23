/** Whether the session is over under the mode's rules, and the grade it earned. */
import { tx } from "@/i18n/text";
import { CLOCK_FACTOR } from "./constants";
import { evaluateSession } from "./evaluation";
import { log, type SimState } from "./state";
import type { Evaluation } from "./types";

/** Movements due in the last 20 game minutes don't count towards throughput yet. */
const DUE_SLACK = (20 * 60) / CLOCK_FACTOR;

/** The session is over (a scenario's verdict, an endless run's end). */
export function isEnded(state: SimState): boolean {
  return state.evaluated.result !== null;
}

/** Lets the mode's rules judge the session; a verdict stops the clock. */
export function judge(state: SimState): void {
  state.evaluated = state.rules.evaluate(state.stats, state.time);
  const r = state.evaluated.result;
  if (r) {
    state.paused = true;
    log(state, r.outcome === "won" ? "info" : "alert", tx("sim.sessionEnd", { title: r.title, reason: r.reason }), []);
  }
}

/** The controller's grade, once the session is over (the stats stop changing then). */
export function evaluation(state: SimState): Evaluation | null {
  if (!isEnded(state)) return null;
  state.graded ??= evaluateSession(state.stats, dueMovements(state));
  return state.graded;
}

/**
 * Landings and departures the schedule had due by now, leaving the last
 * stretch out: a flight due a moment ago can't be held against anyone.
 */
export function dueMovements(state: SimState): number {
  const by = state.time - DUE_SLACK;
  let n = 0;
  for (const f of state.schedule) {
    if (f.sta !== null && f.sta <= by) n++;
    if (f.std <= by) n++;
  }
  return n;
}
