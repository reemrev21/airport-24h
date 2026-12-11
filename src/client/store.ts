"use client";
import { create } from "zustand";
import type { FromWorker, ToWorker } from "@/sim/protocol";
import type { Command, SimEvent, SimSnapshot } from "@/sim/types";

export type CameraMode = "airport" | "tower" | "follow";

interface Toast {
  id: number;
  message: string;
}

interface GameState {
  snapshot: SimSnapshot | null;
  /** Previous snapshot and arrival times, for render interpolation. */
  prev: SimSnapshot | null;
  receivedAt: number;
  interval: number;
  events: SimEvent[];
  selectedId: string | null;
  camera: CameraMode;
  radarExpanded: boolean;
  toast: Toast | null;
  /** Last command the simulation accepted (drives the radio readback). */
  ack: { seq: number; command: Command } | null;
  connect: (seed: number) => () => void;
  send: (command: Command) => void;
  setTimeScale: (value: number) => void;
  togglePause: () => void;
  select: (id: string | null) => void;
  setCamera: (mode: CameraMode) => void;
  toggleRadar: () => void;
}

let worker: Worker | null = null;
let toastSeq = 0;
let ackSeq = 0;

function post(msg: ToWorker): void {
  worker?.postMessage(msg);
}

export const useGame = create<GameState>((set, get) => ({
  snapshot: null,
  prev: null,
  receivedAt: 0,
  interval: 50,
  events: [],
  selectedId: null,
  camera: "airport",
  radarExpanded: false,
  toast: null,
  ack: null,

  connect: (seed) => {
    const w = new Worker(new URL("../sim/worker.ts", import.meta.url), { type: "module" });
    worker = w;
    w.onmessage = (e: MessageEvent<FromWorker>) => {
      const msg = e.data;
      if (msg.type === "snapshot") {
        const now = performance.now();
        const { snapshot, receivedAt, events, selectedId } = get();
        const merged = msg.snapshot.events.length ? [...events, ...msg.snapshot.events].slice(-150) : events;
        const stillThere = selectedId && msg.snapshot.aircraft.some((a) => a.id === selectedId);
        set({
          prev: snapshot,
          snapshot: msg.snapshot,
          receivedAt: now,
          interval: receivedAt ? Math.min(120, Math.max(16, now - receivedAt)) : 50,
          events: merged,
          selectedId: stillThere ? selectedId : null,
        });
      } else if (msg.result.ok) {
        set({ ack: { seq: ++ackSeq, command: msg.command } });
      } else {
        set({ toast: { id: ++toastSeq, message: msg.result.reason ?? "지시를 수행할 수 없습니다" } });
      }
    };
    post({ type: "init", seed });
    if (process.env.NODE_ENV !== "production") {
      // Console hook for trying events: __airport({ event: "FUEL_EMERGENCY" }) / __airport({ weather: "FOG" })
      (window as unknown as { __airport: (m: Omit<Extract<ToWorker, { type: "debug" }>, "type">) => void }).__airport = (m) =>
        post({ type: "debug", ...m });
    }
    return () => {
      w.terminate();
      if (worker === w) worker = null;
    };
  },
  send: (command) => post({ type: "command", command }),
  setTimeScale: (value) => {
    post({ type: "setTimeScale", value });
    if (get().snapshot?.paused) post({ type: "setPaused", value: false });
  },
  togglePause: () => post({ type: "setPaused", value: !get().snapshot?.paused }),
  select: (id) => set((s) => ({ selectedId: id, camera: id === null && s.camera === "follow" ? "airport" : s.camera })),
  setCamera: (camera) => set({ camera }),
  toggleRadar: () => set((s) => ({ radarExpanded: !s.radarExpanded })),
}));
