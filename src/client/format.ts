import { CLOCK_FACTOR, START_CLOCK_MINUTES } from "@/sim/constants";
import type { CommandType, Phase } from "@/sim/types";

/** Formats game-clock minutes as HH:MM. */
export function clock(minutes: number): string {
  const m = Math.floor(minutes) % (24 * 60);
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/** Sim seconds → game clock HH:MM. */
export function simClock(simSeconds: number): string {
  return clock(START_CLOCK_MINUTES + (simSeconds * CLOCK_FACTOR) / 60);
}

/** Sim seconds difference → signed game minutes. */
export function gameMinutes(simSeconds: number): number {
  return Math.round((simSeconds * CLOCK_FACTOR) / 60);
}

export const PHASE_LABEL: Record<Phase, string> = {
  APPROACH: "접근",
  HOLDING: "체공 대기",
  FINAL: "최종 접근",
  GO_AROUND: "복행",
  LANDING: "착륙 활주",
  TAXI_IN: "지상 이동",
  AWAITING_GATE: "게이트 대기",
  TURNAROUND: "지상 조업",
  READY: "출발 준비",
  PUSHBACK: "푸시백",
  AWAITING_TAXI: "이동 허가 대기",
  TAXI_OUT: "활주로로 이동",
  HOLD_SHORT: "정지선 대기",
  LINE_UP: "활주로 진입",
  TAKEOFF_ROLL: "이륙 활주",
  CLIMB: "상승",
  DEPARTED: "출발",
  CRASHED: "사고",
};

/** ATC phraseology for the command buttons. */
export const COMMAND_LABEL: Record<CommandType, string> = {
  CLEAR_TO_LAND: "CLEARED TO LAND",
  HOLD: "HOLD",
  GO_AROUND: "GO AROUND",
  ASSIGN_GATE: "GATE",
  HOLD_POSITION: "HOLD POSITION",
  RESUME_TAXI: "CONTINUE TAXI",
  PUSHBACK: "PUSHBACK",
  TAXI_TO_RUNWAY: "TAXI RWY 09",
  LINE_UP_AND_WAIT: "LINE UP AND WAIT",
  CLEARED_FOR_TAKEOFF: "CLEARED FOR TAKEOFF",
};

/** Mandatory (stop-type) instructions get the red sign style. */
export const STOP_COMMANDS: ReadonlySet<CommandType> = new Set(["HOLD", "GO_AROUND", "HOLD_POSITION"]);

export const M_TO_FT = 3.28084;
export const MS_TO_KT = 1.94384;

export function isArrivalSide(phase: Phase): boolean {
  return ["APPROACH", "HOLDING", "FINAL", "GO_AROUND", "LANDING", "TAXI_IN", "AWAITING_GATE"].includes(phase);
}
