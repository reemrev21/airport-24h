"use client";
import { create } from "zustand";
import { clockStart, setClockStart } from "@/sim/clock";
import type { ShotKind } from "./director";
import type { RandomEventKind } from "@/sim/engine";
import type { GameSetup, ScenarioId } from "@/sim/modes";
import { SIM_STEP } from "@/sim/constants";
import type { FromWorker, ToWorker } from "@/sim/protocol";
import { report } from "./report";
import { arrive, createPlayback, PLAYBACK_HISTORY, type Playback } from "./playback";
import type { Command, ModeId, SimEvent, SimSnapshot, WeatherKind } from "@/sim/types";
import { tx, type Words } from "@/i18n/text";

/** auto: the director cuts between shots on its own. */
export type CameraMode = "airport" | "tower" | "follow" | "auto";

/** What the automatic director is showing. */
export interface DirectedShot {
  kind: ShotKind;
  subject: string | null;
}

/** The menu runs the automatic controller behind it; a game is the player's session. */
export type Screen = "menu" | "game";

export function newSeed(): number {
  return Math.floor(Math.random() * 1e9);
}

/** Hours the field looks good behind the menu. */
const ATTRACT_HOURS = [7, 9, 11, 14, 16, 18];

function attractSetup(): GameSetup {
  return { mode: "observe", seed: newSeed(), startHour: ATTRACT_HOURS[Math.floor(Math.random() * ATTRACT_HOURS.length)]! };
}

interface Toast {
  id: number;
  message: Words;
  /** The aircraft a refused command was for; null for a sandbox notice. */
  aircraftId: string | null;
}

interface GameState {
  snapshot: SimSnapshot | null;
  /** The last few snapshots with distinct sim times (oldest first) and the playhead over them, for render interpolation. */
  history: SimSnapshot[];
  playback: Playback;
  events: SimEvent[];
  selectedId: string | null;
  camera: CameraMode;
  /** The director's current shot while the camera is on auto. */
  directed: DirectedShot | null;
  radarExpanded: boolean;
  /** The full radio log is open (otherwise only the ticker shows). */
  logOpen: boolean;
  /** The controller's guide is open, over whatever screen is up. */
  guideOpen: boolean;
  /** Counts sessions, so per-session view parts can start over. */
  epoch: number;
  toast: Toast | null;
  /** Last command the simulation accepted (drives the radio readback). */
  ack: { seq: number; command: Command } | null;
  screen: Screen;
  /** What the current game was started with (null on the menu). */
  setup: GameSetup | null;
  /**
   * The setup the shown snapshot was simulated from. Right after a start the
   * previous session's last snapshot is still up, so this lags behind setup
   * until the new session reports in.
   */
  snapshotSetup: GameSetup | null;
  /** The mode last started: the menu opens on it (null before the first game). */
  lastMode: ModeId | null;
  /** The scenario last started this visit, for the first screen to come back to. */
  lastScenario: ScenarioId | null;
  /** The pause menu is open. */
  menuOpen: boolean;
  /** It was opened by the browser's Back button, to ask before the game is left. */
  leaveAsked: boolean;
  connect: () => () => void;
  /** Starts a game. */
  start: (setup: GameSetup) => void;
  /** Starts the current game again with fresh traffic. */
  restart: () => void;
  returnToMenu: () => void;
  openMenu: () => void;
  /** Back was pressed during a game: pauses and asks, if there is a game to lose. False if there was nothing to ask. */
  askLeave: () => boolean;
  closeMenu: () => void;
  setAutopilot: (on: boolean) => void;
  inject: (m: { event?: RandomEventKind; weather?: WeatherKind }) => void;
  send: (command: Command) => void;
  setTimeScale: (value: number) => void;
  togglePause: () => void;
  select: (id: string | null) => void;
  setCamera: (mode: CameraMode) => void;
  setDirected: (shot: DirectedShot | null) => void;
  toggleRadar: () => void;
  toggleLog: () => void;
  closeLog: () => void;
  openGuide: () => void;
  closeGuide: () => void;
}

let worker: Worker | null = null;
let toastSeq = 0;
let ackSeq = 0;
let session = 0;

function post(msg: ToWorker): void {
  worker?.postMessage(msg);
}

/** Per-session view state, cleared whenever a new session starts. */
const FRESH = {
  // The last snapshot stays up until the new session's first one replaces it.
  history: [] as SimSnapshot[],
  playback: createPlayback(),
  events: [] as SimEvent[],
  selectedId: null,
  toast: null,
  ack: null,
  menuOpen: false,
  leaveAsked: false,
  directed: null,
  guideOpen: false,
};

/** Appends a snapshot, replacing the last one when the sim has not moved on since. */
function nextHistory(history: SimSnapshot[], snapshot: SimSnapshot): SimSnapshot[] {
  const last = history[history.length - 1];
  if (last && snapshot.time < last.time) return [snapshot]; // a new session
  const kept = last && snapshot.time === last.time ? history.slice(0, -1) : history;
  return [...kept.slice(-(PLAYBACK_HISTORY - 1)), snapshot];
}

export const useGame = create<GameState>((set, get) => ({
  snapshot: null,
  history: [],
  playback: createPlayback(),
  events: [],
  selectedId: null,
  // The menu shows the field through the director.
  camera: "auto",
  directed: null,
  radarExpanded: false,
  logOpen: false,
  guideOpen: false,
  epoch: 0,
  toast: null,
  ack: null,
  screen: "menu",
  setup: null,
  snapshotSetup: null,
  lastMode: null,
  lastScenario: null,
  menuOpen: false,
  leaveAsked: false,

  connect: () => {
    const w = new Worker(new URL("../sim/worker.ts", import.meta.url), { type: "module" });
    worker = w;
    w.onmessage = (e: MessageEvent<FromWorker>) => {
      const msg = e.data;
      if (msg.session !== session) return; // from the session before a restart
      if (msg.type === "snapshot") {
        if (msg.snapshot.clockStart !== clockStart()) setClockStart(msg.snapshot.clockStart);
        const now = performance.now();
        const { history, playback, events, selectedId } = get();
        const merged = msg.snapshot.events.length ? [...events, ...msg.snapshot.events].slice(-150) : events;
        const stillThere = selectedId && msg.snapshot.aircraft.some((a) => a.id === selectedId);
        set({
          history: nextHistory(history, msg.snapshot),
          playback: arrive(playback, now, msg.snapshot.time, msg.snapshot.timeScale, SIM_STEP),
          snapshot: msg.snapshot,
          snapshotSetup: get().setup,
          events: merged,
          selectedId: stillThere ? selectedId : null,
        });
      } else if (msg.type === "notice") {
        set({ toast: { id: ++toastSeq, message: msg.message, aircraftId: null } });
      } else if (msg.result.ok) {
        set({ ack: { seq: ++ackSeq, command: msg.command } });
      } else {
        set({
          toast: {
            id: ++toastSeq,
            message: msg.result.reason ?? tx("ui.toast.refused"),
            aircraftId: msg.command.aircraftId,
          },
        });
      }
    };
    post({ type: "init", session: ++session, setup: get().setup ?? attractSetup() });
    if (process.env.NODE_ENV !== "production") {
      // Console hook for trying events: __airport({ event: "FUEL_EMERGENCY" }) / __airport({ weather: "FOG" })
      (window as unknown as { __airport: GameState["inject"] }).__airport = (m) => post({ type: "inject", ...m });
      // And for starting any setup directly: __start({ mode: "endless", seed: 1, facilities: ["EXTRA_GATES"] })
      (window as unknown as { __start: GameState["start"] }).__start = (setup) => get().start(setup);
    }
    return () => {
      w.terminate();
      if (worker === w) worker = null;
    };
  },
  start: (setup) => {
    // Watching is what observation is for: start it on the director.
    const camera: CameraMode = setup.mode === "observe" ? "auto" : "airport";
    set((s) => ({
      ...FRESH,
      camera,
      screen: "game",
      setup,
      lastMode: setup.mode,
      lastScenario: setup.mode === "scenario" ? setup.scenario : s.lastScenario,
      epoch: s.epoch + 1,
    }));
    post({ type: "init", session: ++session, setup });
    report("start", { mode: setup.mode });
  },
  restart: () => {
    const setup = get().setup;
    // A career shift replays as planned; the other modes get new traffic.
    if (setup) get().start(setup.mode === "career" ? setup : { ...setup, seed: newSeed() });
  },
  returnToMenu: () => {
    set((s) => ({ ...FRESH, camera: "auto", screen: "menu", setup: null, epoch: s.epoch + 1 }));
    post({ type: "init", session: ++session, setup: attractSetup() });
  },
  openMenu: () => {
    if (get().screen !== "game" || get().snapshot?.session.result) return;
    set({ menuOpen: true, selectedId: null });
    post({ type: "setPaused", value: true });
  },
  askLeave: () => {
    const s = get();
    // Asked once already, or nothing to lose: a finished game, or one that was only being watched.
    if (s.screen !== "game" || s.leaveAsked || s.snapshot?.session.result || s.setup?.mode === "observe") return false;
    set({ menuOpen: true, leaveAsked: true, selectedId: null, guideOpen: false });
    post({ type: "setPaused", value: true });
    return true;
  },
  closeMenu: () => {
    set({ menuOpen: false, leaveAsked: false });
    post({ type: "setPaused", value: false });
  },
  setAutopilot: (value) => post({ type: "setAutopilot", value }),
  inject: (m) => post({ type: "inject", ...m }),
  send: (command) => post({ type: "command", command }),
  setTimeScale: (value) => {
    post({ type: "setTimeScale", value });
    if (get().snapshot?.paused) post({ type: "setPaused", value: false });
  },
  togglePause: () => {
    if (!get().menuOpen) post({ type: "setPaused", value: !get().snapshot?.paused });
  },
  select: (id) => set((s) => ({ selectedId: id, camera: id === null && s.camera === "follow" ? "airport" : s.camera })),
  setCamera: (camera) => set({ camera }),
  setDirected: (directed) => set({ directed }),
  toggleRadar: () => set((s) => ({ radarExpanded: !s.radarExpanded })),
  toggleLog: () => set((s) => ({ logOpen: !s.logOpen })),
  closeLog: () => set({ logOpen: false }),
  openGuide: () => set({ guideOpen: true }),
  closeGuide: () => set({ guideOpen: false }),
}));
