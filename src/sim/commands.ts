/** Controller commands: which ones an aircraft can take now, and carrying them out. */
import { tx } from "@/i18n/text";
import type { Aircraft } from "./aircraft";
import { enterHold, goAround } from "./approach";
import { assignGate } from "./gates";
import { recordMovement } from "./scoring";
import { log, runwayOps, type SimState, taxiGraph } from "./state";
import type { Command, CommandResult, CommandType } from "./types";

/** Clearances that use the runway. */
const NEEDS_RUNWAY: ReadonlySet<CommandType> = new Set(["CLEAR_TO_LAND", "LINE_UP_AND_WAIT", "CLEARED_FOR_TAKEOFF"]);

export function executeCommand(state: SimState, cmd: Command): CommandResult {
  const ac = state.aircraft.get(cmd.aircraftId);
  if (!ac) return { ok: false, reason: tx("sim.cmd.noAircraft") };
  if (!availableCommands(state, ac).includes(cmd.type)) {
    return { ok: false, reason: tx("sim.cmd.notNow", { cs: ac.callsign, phase: tx(`ui.phase.${ac.phase}`) }) };
  }
  switch (cmd.type) {
    case "CLEAR_TO_LAND":
      ac.clearedToLand = true;
      if (ac.phase === "HOLDING") ac.phase = "APPROACH";
      log(state, "info", tx("sim.atc.clearedToLand", { cs: ac.callsign, rwy: state.runway }), [ac.id]);
      return { ok: true };
    case "HOLD":
      enterHold(state, ac);
      log(state, "info", tx("sim.atc.hold", { cs: ac.callsign }), [ac.id]);
      return { ok: true };
    case "GO_AROUND":
      goAround(state, ac, tx("sim.reason.atc"));
      return { ok: true };
    case "ASSIGN_GATE":
      return assignGate(state, ac, cmd.gate);
    case "HOLD_POSITION":
      ac.holdPosition = true;
      log(state, "info", tx("sim.atc.holdPosition", { cs: ac.callsign }), [ac.id]);
      return { ok: true };
    case "RESUME_TAXI":
      ac.holdPosition = false;
      log(state, "info", tx("sim.atc.continueTaxi", { cs: ac.callsign }), [ac.id]);
      return { ok: true };
    case "PUSHBACK": {
      ac.phase = "PUSHBACK";
      ac.flight.offBlock = state.time;
      const delay = recordMovement(state, ac.flight.std, state.time);
      log(state, "info", tx("sim.atc.pushback", { cs: ac.callsign, delay }), [ac.id]);
      return { ok: true };
    }
    case "TAXI_TO_RUNWAY": {
      const from = state.layout.gates[ac.gate ?? "G1"].laneNode;
      const path = taxiGraph(state).findPath(from, runwayOps(state).holdShort);
      if (!path) return { ok: false, reason: tx("sim.cmd.noRoute") };
      ac.route = path.slice(1);
      ac.phase = "TAXI_OUT";
      log(state, "info", tx("sim.atc.taxi", { cs: ac.callsign, rwy: state.runway }), [ac.id]);
      return { ok: true };
    }
    case "LINE_UP_AND_WAIT":
      ac.route = taxiGraph(state).findPath(runwayOps(state).holdShort, runwayOps(state).lineUp)!.slice(1);
      ac.phase = "LINE_UP";
      log(state, "info", tx("sim.atc.lineUp", { cs: ac.callsign, rwy: state.runway }), [ac.id]);
      return { ok: true };
    case "CLEARED_FOR_TAKEOFF":
      ac.clearedTakeoff = true;
      if (ac.phase === "HOLD_SHORT") {
        ac.route = taxiGraph(state).findPath(runwayOps(state).holdShort, runwayOps(state).lineUp)!.slice(1);
        ac.phase = "LINE_UP";
      }
      log(state, "info", tx("sim.atc.takeoff", { cs: ac.callsign, rwy: state.runway }), [ac.id]);
      return { ok: true };
  }
}

export function availableCommands(state: SimState, ac: Aircraft): CommandType[] {
  const out: CommandType[] = [];
  const canAssignGate = ["APPROACH", "HOLDING", "FINAL", "GO_AROUND", "LANDING", "TAXI_IN", "AWAITING_GATE"];
  switch (ac.phase) {
    case "APPROACH":
      if (!ac.clearedToLand) out.push("CLEAR_TO_LAND");
      out.push("HOLD");
      break;
    case "HOLDING":
      out.push("CLEAR_TO_LAND");
      break;
    case "FINAL":
      out.push("GO_AROUND");
      break;
    case "TAXI_IN":
    case "TAXI_OUT":
      out.push(ac.holdPosition ? "RESUME_TAXI" : "HOLD_POSITION");
      break;
    case "READY":
      out.push("PUSHBACK");
      break;
    case "AWAITING_TAXI":
      out.push("TAXI_TO_RUNWAY");
      break;
    case "HOLD_SHORT":
      out.push("LINE_UP_AND_WAIT", "CLEARED_FOR_TAKEOFF");
      break;
    case "LINE_UP":
      if (!ac.clearedTakeoff) out.push("CLEARED_FOR_TAKEOFF");
      break;
    default:
      break;
  }
  if (canAssignGate.includes(ac.phase)) out.push("ASSIGN_GATE");
  if (state.runwayClosure || state.runwayChange) {
    // While the field turns around, one already lined up may still go.
    const lastOut = !state.runwayClosure && ac.phase === "LINE_UP";
    return out.filter((c) => !NEEDS_RUNWAY.has(c) || (lastOut && c === "CLEARED_FOR_TAKEOFF"));
  }
  return out;
}
