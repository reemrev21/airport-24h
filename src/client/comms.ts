/** What the radio ticker, the full log and the callouts show. */
import type { SimEvent } from "@/sim/types";

/** A transmission from the tower, as opposed to a report about the field. */
export function fromTower(e: SimEvent): boolean {
  return typeof e.message !== "string" && e.message.k.startsWith("sim.atc.");
}

/** The full log's lines, oldest first; warnings and alerts only if asked. */
export function logLines(events: readonly SimEvent[], alertsOnly: boolean, max: number): SimEvent[] {
  return (alertsOnly ? events.filter((e) => e.level !== "info") : events).slice(-max);
}

/**
 * Callouts to show, newest first: of the last `max` alerts since `since`,
 * those not dismissed (or timed out). An alert pushed out by newer ones is
 * not brought back later; it stays in the log.
 */
export function calloutsFor(
  events: readonly SimEvent[],
  since: number,
  gone: ReadonlySet<number>,
  max: number,
): SimEvent[] {
  return events
    .filter((e) => e.level === "alert" && e.id > since)
    .slice(-max)
    .filter((e) => !gone.has(e.id))
    .reverse();
}
