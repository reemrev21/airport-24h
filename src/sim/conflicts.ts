/** Detects aircraft too close to each other: separation losses in the air, and collisions. */
import { tx } from "@/i18n/text";
import type { Aircraft } from "./aircraft";
import { AIR_SEP_HORIZONTAL, AIR_SEP_VERTICAL } from "./constants";
import { releaseGate } from "./gates";
import { dist2d } from "./motion";
import { incident } from "./scoring";
import { listAircraft, type SimState } from "./state";
import type { Phase } from "./types";

const AIRBORNE: ReadonlySet<Phase> = new Set(["APPROACH", "HOLDING", "FINAL", "GO_AROUND", "CLIMB"]);

export function detectConflicts(state: SimState): void {
  const live = listAircraft(state).filter((a) => a.phase !== "CRASHED" && a.phase !== "DEPARTED");
  for (let i = 0; i < live.length; i++) {
    for (let j = i + 1; j < live.length; j++) {
      const a = live[i]!;
      const b = live[j]!;
      const h = dist2d(a.x, a.y, b.x, b.y);
      const v = Math.abs(a.alt - b.alt);
      // Holding aircraft keep to the levels they were given: separated by procedure.
      if (a.phase === "HOLDING" && b.phase === "HOLDING") continue;
      const contact = (a.perf.length + b.perf.length) / 2 * 0.6;
      if (h < contact && v < 10) {
        crash(state, a, b);
        continue;
      }
      const key = a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`;
      const airborne = AIRBORNE.has(a.phase) && AIRBORNE.has(b.phase) && a.alt > 150 && b.alt > 150;
      if (airborne && h < AIR_SEP_HORIZONTAL && v < AIR_SEP_VERTICAL) {
        if (!state.separationPairs.has(key)) {
          state.separationPairs.add(key);
          incident(state, "SEPARATION_LOSS", tx("sim.separationLoss", { a: a.callsign, b: b.callsign }), [a, b]);
        }
      } else if (h > AIR_SEP_HORIZONTAL * 1.5 || v > AIR_SEP_VERTICAL * 1.5) {
        state.separationPairs.delete(key);
      }
    }
  }
}

function crash(state: SimState, a: Aircraft, b: Aircraft): void {
  for (const ac of [a, b]) {
    ac.phase = "CRASHED";
    ac.crashTimer = 15;
    ac.speed = 0;
    ac.route = [];
    releaseGate(state, ac);
  }
  incident(state, "COLLISION", tx("sim.collision", { a: a.callsign, b: b.callsign }), [a, b]);
}
