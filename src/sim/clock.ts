import { CLOCK_FACTOR, START_CLOCK_MINUTES } from "./constants";

/** Formats game-clock minutes as HH:MM. */
export function clock(minutes: number): string {
  const m = Math.floor(minutes) % (24 * 60);
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/** Sim seconds → game clock minutes since 00:00 of day 1. */
export function clockMinutes(simSeconds: number): number {
  return START_CLOCK_MINUTES + (simSeconds * CLOCK_FACTOR) / 60;
}

/** Sim seconds → game clock HH:MM. */
export function simClock(simSeconds: number): string {
  return clock(clockMinutes(simSeconds));
}

/** Sim seconds difference → signed game minutes. */
export function gameMinutes(simSeconds: number): number {
  return Math.round((simSeconds * CLOCK_FACTOR) / 60);
}
