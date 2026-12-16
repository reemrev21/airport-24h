/**
 * First-play tutorial: a coach that reads the live snapshot and says what to
 * do next. It walks one arrival in (clearance, gate, landing) and one
 * departure out (pushback, taxi, line-up, takeoff). Each step is done when
 * the simulation shows it done, so the player can work ahead or out of order
 * and the coach simply catches up.
 */
import { TUTORIAL_ARRIVAL, TUTORIAL_DEPARTURE } from "@/sim/modes";
import type { AircraftSnapshot, CommandType, Phase, RunwayId } from "@/sim/types";
import { type Text, tx } from "@/i18n/text";
import { COMMAND_LABEL } from "./format";
import { saves } from "./storage";

export type CoachStepId = "welcome" | "clear" | "gate" | "land" | "pushback" | "taxi" | "lineup" | "takeoff" | "done";

/** Steps the player works through, in order; "done" comes after them. */
export const COACH_STEPS: readonly CoachStepId[] = ["welcome", "clear", "gate", "land", "pushback", "taxi", "lineup", "takeoff"];

/** A clearance the coach asks for (gates have their own todo). */
type Order = Exclude<CommandType, "ASSIGN_GATE">;

/** What the player should do now. */
export type CoachTodo =
  | { kind: "ack" }
  | { kind: "select"; aircraftId: string }
  | { kind: "command"; aircraftId: string; command: Order }
  | { kind: "gate"; aircraftId: string }
  | { kind: "speed" };

export interface Coach {
  step: CoachStepId;
  /** 1-based position in COACH_STEPS (the done step counts as the last). */
  number: number;
  /** In words via `t.w`. */
  title: Text;
  body: Text;
  todo: CoachTodo | null;
}

export interface CoachView {
  aircraft: readonly AircraftSnapshot[];
  selectedId: string | null;
  runway: RunwayId;
  /** The welcome card has been dismissed. */
  welcomed: boolean;
}

const IN_THE_AIR: ReadonlySet<Phase> = new Set(["APPROACH", "HOLDING", "FINAL", "GO_AROUND", "LANDING"]);

/** A departure's progress from the gate to the sky. */
const DEPARTURE_ORDER: readonly Phase[] = [
  "TURNAROUND",
  "READY",
  "PUSHBACK",
  "AWAITING_TAXI",
  "TAXI_OUT",
  "HOLD_SHORT",
  "LINE_UP",
  "TAKEOFF_ROLL",
  "CLIMB",
  "DEPARTED",
];

function departureRank(ac: AircraftSnapshot | undefined): number {
  return ac ? DEPARTURE_ORDER.indexOf(ac.phase) : -1;
}

const rank = (p: Phase) => DEPARTURE_ORDER.indexOf(p);

function stepDone(step: CoachStepId, view: CoachView, arr: AircraftSnapshot | undefined, dep: AircraftSnapshot | undefined): boolean {
  switch (step) {
    case "welcome":
      return view.welcomed;
    case "clear":
      return !!arr && (arr.clearedToLand || !IN_THE_AIR.has(arr.phase) || arr.phase === "FINAL");
    case "gate":
      return !!arr && arr.gate !== null;
    case "land":
      return !!arr && !IN_THE_AIR.has(arr.phase);
    case "pushback":
      return departureRank(dep) >= rank("PUSHBACK");
    case "taxi":
      return departureRank(dep) >= rank("TAXI_OUT");
    case "lineup":
      return departureRank(dep) >= rank("LINE_UP");
    case "takeoff":
      return (
        departureRank(dep) >= rank("TAKEOFF_ROLL") ||
        (dep?.phase === "LINE_UP" && !dep.available.includes("CLEARED_FOR_TAKEOFF"))
      );
    case "done":
      return false;
  }
}

export { closedSyllable } from "@/i18n/catalog/tutorial";

/** A button by its name, in the quotation marks of the language it will be read in. */
const quoted = (label: string): Text => tx("ui.quoted", { label });
const quote = (c: CommandType) => quoted(COMMAND_LABEL[c]);

/**
 * Select the aircraft first, then press the button. Returns the todo and the
 * sentence for whichever half is still to do.
 */
function order(view: CoachView, ac: AircraftSnapshot, command: Order, why: Text): { body: Text; todo: CoachTodo } {
  if (view.selectedId !== ac.id) {
    return { body: tx("tut.select", { why, cs: ac.callsign }), todo: { kind: "select", aircraftId: ac.id } };
  }
  const label = command === "TAXI_TO_RUNWAY" ? quoted(`${COMMAND_LABEL[command]} ${view.runway}`) : quote(command);
  return { body: tx("tut.press", { why, label }), todo: { kind: "command", aircraftId: ac.id, command } };
}

function content(
  step: CoachStepId,
  view: CoachView,
  arr: AircraftSnapshot | undefined,
  dep: AircraftSnapshot | undefined,
): { title: Text; body: Text; todo: CoachTodo | null } {
  const rwy = view.runway;
  switch (step) {
    case "welcome":
      return { title: tx("tut.welcome.title"), body: tx("tut.welcome.body"), todo: { kind: "ack" } };
    case "clear": {
      if (!arr) return { title: tx("tut.clear.waitTitle"), body: tx("tut.clear.waitBody"), todo: null };
      const cs = arr.callsign;
      if (arr.phase === "GO_AROUND") {
        return { title: tx("tut.clear.goAroundTitle"), body: tx("tut.clear.goAroundBody", { cs }), todo: null };
      }
      const why = arr.phase === "HOLDING" ? tx("tut.clear.holding", { cs }) : tx("tut.clear.approach", { cs, rwy });
      return { title: tx("tut.clear.title"), ...order(view, arr, "CLEAR_TO_LAND", why) };
    }
    case "gate": {
      const a = arr!;
      if (view.selectedId !== a.id) {
        return {
          title: tx("tut.gate.title"),
          body: tx("tut.gate.select", { cs: a.callsign }),
          todo: { kind: "select", aircraftId: a.id },
        };
      }
      return { title: tx("tut.gate.title"), body: tx("tut.gate.pick"), todo: { kind: "gate", aircraftId: a.id } };
    }
    case "land":
      return { title: tx("tut.land.title"), body: tx("tut.land.body", { cs: arr!.callsign, rwy }), todo: { kind: "speed" } };
    case "pushback": {
      if (!dep || dep.phase === "TURNAROUND") {
        const p: Record<string, string> = {};
        if (dep) p.cs = dep.callsign;
        if (dep?.gate) p.gate = dep.gate;
        return { title: tx("tut.pushback.waitTitle"), body: tx("tut.pushback.waitBody", p), todo: { kind: "speed" } };
      }
      return {
        title: tx("tut.pushback.title"),
        ...order(view, dep, "PUSHBACK", tx("tut.pushback.why", { cs: dep.callsign })),
      };
    }
    case "taxi": {
      const d = dep!;
      if (d.phase === "PUSHBACK") {
        return { title: tx("tut.taxi.pushingTitle"), body: tx("tut.taxi.pushingBody", { cs: d.callsign }), todo: null };
      }
      return { title: tx("tut.taxi.title"), ...order(view, d, "TAXI_TO_RUNWAY", tx("tut.taxi.why", { cs: d.callsign, rwy })) };
    }
    case "lineup": {
      const d = dep!;
      if (d.phase !== "HOLD_SHORT") {
        return {
          title: tx("tut.lineup.movingTitle"),
          body: tx("tut.lineup.movingBody", { cs: d.callsign, label: quote("HOLD_POSITION") }),
          todo: null,
        };
      }
      const busy = view.aircraft.some((a) => a.id !== d.id && (a.phase === "FINAL" || a.phase === "LANDING"));
      return {
        title: tx("tut.lineup.title"),
        ...order(view, d, "LINE_UP_AND_WAIT", tx(busy ? "tut.lineup.busy" : "tut.lineup.free", { cs: d.callsign })),
      };
    }
    case "takeoff": {
      const d = dep!;
      return {
        title: tx("tut.takeoff.title"),
        ...order(view, d, "CLEARED_FOR_TAKEOFF", tx("tut.takeoff.why", { cs: d.callsign, rwy })),
      };
    }
    case "done":
      return { title: tx("tut.done.title"), body: tx("tut.done.body", dep ? { cs: dep.callsign } : undefined), todo: null };
  }
}

/** The step the player is on and what to tell them. */
export function coachStep(view: CoachView): Coach {
  const arr = view.aircraft.find((a) => a.id === TUTORIAL_ARRIVAL);
  const dep = view.aircraft.find((a) => a.id === TUTORIAL_DEPARTURE);
  const step = COACH_STEPS.find((s) => !stepDone(s, view, arr, dep)) ?? "done";
  const number = step === "done" ? COACH_STEPS.length : COACH_STEPS.indexOf(step) + 1;
  return { step, number, ...content(step, view, arr, dep) };
}

/** CSS selectors for the controls a todo points at. */
export function coachFocus(todo: CoachTodo | null): string[] {
  if (!todo) return [];
  switch (todo.kind) {
    case "ack":
      return [];
    case "select":
      return [`.strip[data-aircraft="${todo.aircraftId}"]`];
    case "command":
      return [`.detail [data-command="${todo.command}"]`];
    case "gate":
      return [".detail .gates .sign-location:not(:disabled)"];
    case "speed":
      return ['[data-ui="speed"]'];
  }
}

const SAVE_KEY = "tutorial";

export async function tutorialDone(): Promise<boolean> {
  try {
    return (await saves().get<{ done: boolean }>(SAVE_KEY))?.done === true;
  } catch {
    return false;
  }
}

export async function markTutorialDone(): Promise<void> {
  try {
    await saves().set(SAVE_KEY, { done: true });
  } catch {
    // Not remembering only means the menu suggests the tutorial again.
  }
}
