import type { CommandResult } from "./engine";
import type { Command, SimSnapshot } from "./types";

/** Messages main thread → simulation worker. */
export type ToWorker =
  | { type: "init"; seed: number }
  | { type: "command"; command: Command }
  | { type: "setTimeScale"; value: number }
  | { type: "setPaused"; value: boolean };

/** Messages simulation worker → main thread. */
export type FromWorker =
  | { type: "snapshot"; snapshot: SimSnapshot }
  | { type: "commandResult"; command: Command; result: CommandResult };

/** Snapshot cadence, ms. The renderer interpolates between snapshots. */
export const SNAPSHOT_INTERVAL_MS = 50;
