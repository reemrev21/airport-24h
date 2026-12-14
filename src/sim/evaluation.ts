/**
 * Controller evaluation (design doc §05, Phase 3): a grade for a session from
 * four parts — safety, punctuality, throughput and emergency handling.
 */
import { tx } from "@/i18n/text";
import { CLOCK_FACTOR } from "./constants";
import type { Evaluation, EvaluationPart, Grade, Stats } from "./types";

/** Weight of each part in the total; emergency handling only counts when there was one. */
const WEIGHT = { safety: 40, punctuality: 25, throughput: 25, emergency: 10 } as const;

/** Lowest total for each grade, best first. */
const GRADES: ReadonlyArray<[Grade, number]> = [
  ["S", 92],
  ["A", 80],
  ["B", 65],
  ["C", 50],
  ["D", 0],
];

function clamp100(v: number): number {
  return Math.max(0, Math.min(100, Math.round(v)));
}

export function gradeFor(total: number): Grade {
  return GRADES.find(([, min]) => total >= min)![0];
}

/**
 * Grades a session. `due` is how many movements (landings and departures)
 * were scheduled to have happened by now: the yardstick for throughput.
 */
export function evaluateSession(stats: Stats, due: number): Evaluation {
  const parts: EvaluationPart[] = [];

  const unsafe = stats.runwayIncursions + stats.separationLosses;
  const safety = stats.collisions > 0 ? 0 : clamp100(100 - 20 * stats.runwayIncursions - 12 * stats.separationLosses);
  parts.push({
    key: "safety",
    score: safety,
    note:
      stats.collisions > 0
        ? tx("sim.eval.collisions", { n: stats.collisions })
        : unsafe === 0
          ? tx("sim.eval.noViolations")
          : tx("sim.eval.violations", { n: unsafe }),
  });

  const done = stats.completedMovements;
  if (done === 0) {
    // Nothing flown on a quiet field is neutral; nothing flown when traffic was due is not punctual.
    parts.push({ key: "punctuality", score: due < 3 ? 50 : 0, note: tx("sim.eval.noMovements") });
  } else {
    const rate = stats.onTimeMovements / done;
    // Average delay in game minutes, beyond what the on-time rate already says.
    const avgDelay = (stats.totalDelay / done) * (CLOCK_FACTOR / 60);
    const score = clamp100(rate * 100 - Math.min(25, Math.max(0, avgDelay - 10) * 0.6));
    parts.push({ key: "punctuality", score, note: tx("sim.eval.onTimeRate", { pct: Math.round(rate * 100) }) });
  }

  if (due < 3) {
    parts.push({ key: "throughput", score: done > 0 ? 100 : 60, note: tx("sim.eval.handled", { n: done }) });
  } else {
    parts.push({
      key: "throughput",
      score: clamp100((done / due) * 100),
      note: tx("sim.eval.handledOfDue", { n: done, due }),
    });
  }

  const emergencies = stats.emergencyLandings + stats.emergencyFailures;
  if (emergencies > 0) {
    parts.push({
      key: "emergency",
      score: clamp100((stats.emergencyLandings / emergencies) * 100),
      note: tx("sim.eval.emergencyLanded", { n: stats.emergencyLandings, of: emergencies }),
    });
  }

  const weight = parts.reduce((s, p) => s + WEIGHT[p.key], 0);
  let total = Math.round(parts.reduce((s, p) => s + p.score * WEIGHT[p.key], 0) / weight);
  // A collision is never better than a D, however the rest went.
  if (stats.collisions > 0) total = Math.min(total, GRADES[3]![1] - 1);
  // A field kept safe by not moving anything earns little: handling under half
  // the traffic due caps the grade at C, under a quarter at D.
  if (due >= 3) {
    const share = done / due;
    if (share < 0.25) total = Math.min(total, GRADES[3]![1] - 1);
    else if (share < 0.5) total = Math.min(total, GRADES[2]![1] - 1);
  }
  return { grade: gradeFor(total), total, parts };
}
