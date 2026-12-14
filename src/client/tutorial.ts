/**
 * First-play tutorial: a coach that reads the live snapshot and says what to
 * do next. It walks one arrival in (clearance, gate, landing) and one
 * departure out (pushback, taxi, line-up, takeoff). Each step is done when
 * the simulation shows it done, so the player can work ahead or out of order
 * and the coach simply catches up.
 */
import { TUTORIAL_ARRIVAL, TUTORIAL_DEPARTURE } from "@/sim/modes";
import type { AircraftSnapshot, CommandType, Phase, RunwayId } from "@/sim/types";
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
  title: string;
  body: string;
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

/** Digits read with a final consonant: 영, 일, 삼, 육, 칠, 팔. */
const CLOSED_DIGITS = new Set(["0", "1", "3", "6", "7", "8"]);

/** Whether the word, read aloud in Korean, ends in a final consonant (callsigns end in digits). */
export function closedSyllable(word: string): boolean {
  const last = word.at(-1) ?? "";
  const code = last.charCodeAt(0);
  if (code >= 0xac00 && code <= 0xd7a3) return (code - 0xac00) % 28 !== 0;
  return CLOSED_DIGITS.has(last);
}

/** Word plus 이/가. */
const ga = (w: string) => `${w}${closedSyllable(w) ? "이" : "가"}`;
/** Word plus 을/를. */
const ul = (w: string) => `${w}${closedSyllable(w) ? "을" : "를"}`;

const quote = (c: CommandType) => `‘${COMMAND_LABEL[c]}’`;

/**
 * Select the aircraft first, then press the button. Returns the todo and the
 * sentence for whichever half is still to do.
 */
function order(
  view: CoachView,
  ac: AircraftSnapshot,
  command: Order,
  why: string,
): { body: string; todo: CoachTodo } {
  if (view.selectedId !== ac.id) {
    return {
      body: `${why} 왼쪽 스트립에서 ${ul(ac.callsign)} 누르세요. 화면 속 항공기를 눌러도 됩니다.`,
      todo: { kind: "select", aircraftId: ac.id },
    };
  }
  const label = command === "TAXI_TO_RUNWAY" ? `‘${COMMAND_LABEL[command]} ${view.runway}’` : quote(command);
  return { body: `${why} 오른쪽 패널에서 ${label} 버튼을 누르세요.`, todo: { kind: "command", aircraftId: ac.id, command } };
}

function content(step: CoachStepId, view: CoachView, arr: AircraftSnapshot | undefined, dep: AircraftSnapshot | undefined) {
  const rw = view.runway;
  switch (step) {
    case "welcome":
      return {
        title: "관제석에 앉았습니다",
        body:
          "왼쪽은 항공기마다 한 장씩 붙는 비행 스트립, 오른쪽은 고른 항공기의 정보와 지시 버튼입니다. 아래에 무전 기록과 레이더가 있습니다. 착륙기 한 대와 출발기 한 대를 함께 처리해 봅시다.",
        todo: { kind: "ack" } as CoachTodo,
      };
    case "clear": {
      if (!arr) return { title: "첫 항공기를 기다립니다", body: "접근 관제에서 착륙기를 넘겨받는 중입니다.", todo: null };
      if (arr.phase === "GO_AROUND") {
        return { title: "복행 중입니다", body: `${ga(arr.callsign)} 착륙을 포기하고 다시 올라갑니다. 접근을 다시 시작하면 착륙 허가를 주세요.`, todo: null };
      }
      const why =
        arr.phase === "HOLDING"
          ? `${ga(arr.callsign)} 허가를 기다리며 선회 중입니다.`
          : `${ga(arr.callsign)} 활주로 ${rw}로 접근하고 있습니다. 활주로가 비어 있으니 착륙을 허가합니다.`;
      return { title: "착륙을 허가하세요", ...order(view, arr, "CLEAR_TO_LAND", why) };
    }
    case "gate": {
      const a = arr!;
      if (view.selectedId !== a.id) {
        return {
          title: "게이트를 정하세요",
          body: `${ga(a.callsign)} 내린 뒤 들어갈 게이트가 필요합니다. 왼쪽 스트립에서 ${ul(a.callsign)} 누르세요.`,
          todo: { kind: "select", aircraftId: a.id } as CoachTodo,
        };
      }
      return {
        title: "게이트를 정하세요",
        body: "패널 아래 게이트 중 비어 있는 곳을 하나 고르세요. 흐리게 보이는 게이트는 다른 항공기가 쓰고 있습니다. 착륙 전이라도 미리 정해 두면 내리자마자 곧장 들어갑니다.",
        todo: { kind: "gate", aircraftId: a.id } as CoachTodo,
      };
    }
    case "land":
      return {
        title: "착륙을 지켜보세요",
        body: `${ga(arr!.callsign)} 활주로 ${rw}에 내립니다. 기다리는 동안 위쪽의 ×4, ×8로 시간을 빨리 감을 수 있습니다. 바쁠 때는 ‘정지’를 눌러 두고 생각해도 됩니다.`,
        todo: { kind: "speed" } as CoachTodo,
      };
    case "pushback": {
      if (!dep || dep.phase === "TURNAROUND") {
        return {
          title: "출발 준비를 기다립니다",
          body: `${ga(dep?.callsign ?? "출발기")} ${dep?.gate ?? "게이트"}에서 승객을 태우고 짐을 싣는 중입니다. 조업이 끝나면 출발 준비 완료로 바뀝니다. 시간을 빨리 감아도 좋습니다.`,
          todo: { kind: "speed" } as CoachTodo,
        };
      }
      return {
        title: "푸시백을 승인하세요",
        ...order(view, dep, "PUSHBACK", `${ga(dep.callsign)} 출발 준비를 마쳤습니다. 토잉카가 항공기를 게이트에서 뒤로 밀어냅니다.`),
      };
    }
    case "taxi": {
      const d = dep!;
      if (d.phase === "PUSHBACK") {
        return { title: "밀어내는 중입니다", body: `${ga(d.callsign)} 게이트에서 빠져나오고 있습니다. 엔진을 켜면 지상 유도를 지시합니다.`, todo: null };
      }
      return {
        title: "활주로로 보내세요",
        ...order(view, d, "TAXI_TO_RUNWAY", `${ga(d.callsign)} 엔진 시동을 마쳤습니다. 유도로를 따라 활주로 ${rw} 앞 대기선까지 보냅니다.`),
      };
    }
    case "lineup": {
      const d = dep!;
      if (d.phase !== "HOLD_SHORT") {
        return {
          title: "대기선으로 가는 중입니다",
          body: `${ga(d.callsign)} 유도로를 지나 활주로 앞 대기선에 멈춥니다. 다른 항공기와 부딪칠 것 같으면 ${quote("HOLD_POSITION")} 버튼으로 세울 수 있습니다.`,
          todo: null,
        };
      }
      const busy = view.aircraft.some((a) => a.id !== d.id && (a.phase === "FINAL" || a.phase === "LANDING"));
      return {
        title: "활주로에 들여보내세요",
        ...order(
          view,
          d,
          "LINE_UP_AND_WAIT",
          busy
            ? `${ga(d.callsign)} 대기선에 섰습니다. 착륙기가 활주로를 쓰는 중이니 내려서 빠져나갈 때까지 기다렸다가 진입시킵니다.`
            : `${ga(d.callsign)} 대기선에 섰습니다. 활주로에 진입해 이륙 위치에서 기다리게 합니다.`,
        ),
      };
    }
    case "takeoff": {
      const d = dep!;
      return {
        title: "이륙을 허가하세요",
        ...order(view, d, "CLEARED_FOR_TAKEOFF", `${ga(d.callsign)} 활주로 ${rw}에 정렬했습니다.`),
      };
    }
    case "done":
      return {
        title: "이륙 활주 중입니다",
        body: `${ga(dep?.callsign ?? "출발기")} 활주로를 달립니다. 바퀴가 뜨면 튜토리얼이 끝납니다.`,
        todo: null,
      };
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
      return [`.panel [data-command="${todo.command}"]`];
    case "gate":
      return [".panel .gates .sign-location:not(:disabled)"];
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
