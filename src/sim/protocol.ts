import type { CommandResult, RandomEventKind } from "./engine";
import type { GameSetup } from "./modes";
import type { Words } from "@/i18n/text";
import type { Command, SimSnapshot, WeatherKind } from "./types";

/** Messages main thread → simulation worker. */
export type ToWorker =
  /** Starts a new session; `session` tags every reply so stale ones can be dropped. */
  | { type: "init"; session: number; setup: GameSetup; timeScale?: number }
  | { type: "command"; command: Command }
  | { type: "setTimeScale"; value: number }
  | { type: "setPaused"; value: boolean }
  | { type: "setAutopilot"; value: boolean }
  /** Sandbox tools (and a console hook in development): force an event or weather. */
  | { type: "inject"; event?: RandomEventKind; weather?: WeatherKind };

/** Messages simulation worker → main thread. */
export type FromWorker =
  | { type: "snapshot"; session: number; snapshot: SimSnapshot }
  | { type: "commandResult"; session: number; command: Command; result: CommandResult }
  /** Something the player asked for that could not happen, in plain words. */
  | { type: "notice"; session: number; message: Words };

/** Snapshot cadence, ms. The renderer interpolates between snapshots. */
export const SNAPSHOT_INTERVAL_MS = 50;
