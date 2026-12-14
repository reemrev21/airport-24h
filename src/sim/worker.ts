/// <reference lib="webworker" />
/**
 * Runs the simulation off the main thread and streams snapshots at a fixed
 * cadence. Only new events are sent with each snapshot.
 */
import { Simulation } from "./engine";
import { sessionOptions } from "./modes";
import { SNAPSHOT_INTERVAL_MS, type FromWorker, type ToWorker } from "./protocol";
import { tx } from "@/i18n/text";

declare const self: DedicatedWorkerGlobalScope;

let sim: Simulation | null = null;
let session = 0;
let lastEventId = 0;
let last = performance.now();
let timer: ReturnType<typeof setInterval> | null = null;

function post(message: FromWorker): void {
  self.postMessage(message);
}

function tick(): void {
  if (!sim) return;
  const now = performance.now();
  sim.advance((now - last) / 1000);
  last = now;
  const snapshot = sim.snapshot(lastEventId);
  const lastEvent = snapshot.events.at(-1);
  if (lastEvent) lastEventId = lastEvent.id;
  post({ type: "snapshot", session, snapshot });
}

self.onmessage = (e: MessageEvent<ToWorker>) => {
  const msg = e.data;
  switch (msg.type) {
    case "init":
      session = msg.session;
      sim = new Simulation(sessionOptions(msg.setup));
      if (msg.timeScale) sim.timeScale = msg.timeScale;
      lastEventId = 0;
      last = performance.now();
      if (timer) clearInterval(timer);
      timer = setInterval(tick, SNAPSHOT_INTERVAL_MS);
      tick();
      break;
    case "command":
      if (sim) {
        post({ type: "commandResult", session, command: msg.command, result: sim.command(msg.command) });
        tick();
      }
      break;
    case "setTimeScale":
      if (sim) sim.timeScale = msg.value;
      break;
    case "setAutopilot":
      if (sim) sim.setAutopilot(msg.value);
      tick();
      break;
    case "inject":
      if (sim && !sim.ended) {
        if (msg.weather) sim.setWeather(msg.weather);
        if (msg.event && !sim.triggerEvent(msg.event)) {
          post({ type: "notice", session, message: tx("sim.injectUnavailable") });
        }
        tick();
      }
      break;
    case "setPaused":
      if (sim && !sim.ended) sim.paused = msg.value;
      tick();
      break;
  }
};
