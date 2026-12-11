import { CLOCK_FACTOR, START_CLOCK_MINUTES } from "./constants";

/**
 * Game clock at sim time 0, minutes since 00:00 of day 1. Each game mode can
 * start at its own hour; the engine (worker) and the UI (main thread) each set
 * it for their own thread when a session starts.
 */
let startMinutes = START_CLOCK_MINUTES;

export function setClockStart(minutes: number): void {
  startMinutes = minutes;
}

export function clockStart(): number {
  return startMinutes;
}

/** Formats game-clock minutes as HH:MM. */
export function clock(minutes: number): string {
  const m = Math.floor(minutes) % (24 * 60);
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/** Sim seconds → game clock minutes since 00:00 of day 1. */
export function clockMinutes(simSeconds: number): number {
  return startMinutes + (simSeconds * CLOCK_FACTOR) / 60;
}

/** Sim seconds → game clock HH:MM. */
export function simClock(simSeconds: number): string {
  return clock(clockMinutes(simSeconds));
}

/** Sim seconds difference → signed game minutes. */
export function gameMinutes(simSeconds: number): number {
  return Math.round((simSeconds * CLOCK_FACTOR) / 60);
}
