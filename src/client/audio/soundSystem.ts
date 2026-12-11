/**
 * Everything the player hears, synthesised with the Web Audio API (no sound
 * files):
 *
 *   engines   a few positional voices (filtered noise roar + turbine whine),
 *             given to the aircraft loudest at the camera
 *   ambience  wind gusts, rain, thunder and the airport's low rumble;
 *             muffled behind the tower glass
 *   radio     controller and pilot transmissions spoken with speechSynthesis,
 *             framed by squelch and static (garbled tones when no voice exists)
 *   ui        alert chime and command-rejected tone
 *
 * Nothing touches the browser until start() is called from a user gesture.
 */
import type { WeatherKind, Weather } from "@/sim/types";
import { ENGINE_CHARACTER, ENGINE_REF_DISTANCE, loudest, type EngineState, type Placed } from "./mix";
import { Frequency, type Transmission } from "./radio";

export interface EngineSource extends Placed {
  type: keyof typeof ENGINE_CHARACTER;
  state: EngineState;
}

type Vec3 = [number, number, number];

const VOICE_COUNT = 6;
/** Gap between transmissions, seconds. */
const RADIO_GAP = 0.35;
const RAIN_LEVEL: Record<WeatherKind, number> = { CLEAR: 0, CLOUDY: 0, FOG: 0, SNOW: 0, RAIN: 0.16, STORM: 0.3 };

function noiseBuffer(ctx: BaseAudioContext, seconds: number, brown: boolean): AudioBuffer {
  const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
  const d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < d.length; i++) {
    const white = Math.random() * 2 - 1;
    if (brown) {
      last = (last + 0.02 * white) / 1.02;
      d[i] = last * 3.5;
    } else {
      d[i] = white;
    }
  }
  return buf;
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

class EngineVoice {
  id: string | null = null;
  readonly out: GainNode;
  readonly panner: PannerNode;
  private readonly roar: GainNode;
  private readonly roarFilter: BiquadFilterNode;
  private readonly whine: OscillatorNode;
  private readonly whineFilter: BiquadFilterNode;
  private readonly whineGain: GainNode;

  constructor(ctx: AudioContext, noise: AudioBuffer, bus: AudioNode) {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    this.roarFilter = new BiquadFilterNode(ctx, { type: "lowpass", frequency: 400, Q: 0.6 });
    this.roar = new GainNode(ctx, { gain: 0 });
    this.whine = new OscillatorNode(ctx, { type: "sawtooth", frequency: 300 });
    this.whineFilter = new BiquadFilterNode(ctx, { type: "bandpass", frequency: 600, Q: 8 });
    this.whineGain = new GainNode(ctx, { gain: 0 });
    this.out = new GainNode(ctx, { gain: 0 });
    this.panner = new PannerNode(ctx, {
      panningModel: "HRTF",
      distanceModel: "inverse",
      refDistance: ENGINE_REF_DISTANCE,
      rolloffFactor: 1,
      maxDistance: 40000,
    });
    src.connect(this.roarFilter).connect(this.roar).connect(this.out);
    this.whine.connect(this.whineFilter).connect(this.whineGain).connect(this.out);
    this.out.connect(this.panner).connect(bus);
    src.start(0, Math.random() * noise.duration);
    this.whine.start();
  }

  place(p: Vec3, at: number, tc: number): void {
    this.panner.positionX.setTargetAtTime(p[0], at, tc);
    this.panner.positionY.setTargetAtTime(p[1], at, tc);
    this.panner.positionZ.setTargetAtTime(p[2], at, tc);
  }

  /** Engine parameters for this source; `at` delays the change (used when the voice changes hands). */
  drive(src: EngineSource, at: number): void {
    const { thrust: t, reverse } = src.state;
    const c = ENGINE_CHARACTER[src.type];
    // Idle is already loud up close; takeoff power adds level and much more high end.
    this.roar.gain.setTargetAtTime(c.loudness * 2 * (0.3 + 0.7 * t ** 1.2) * (reverse ? 1.25 : 1), at, 0.35);
    this.roarFilter.frequency.setTargetAtTime((220 + 2600 * t ** 1.2) * (reverse ? 1.4 : 1) * c.pitch, at, 0.35);
    const f = (260 + 700 * t) * c.pitch;
    this.whine.frequency.setTargetAtTime(f, at, 0.6);
    this.whineFilter.frequency.setTargetAtTime(f * 2, at, 0.6);
    this.whineGain.gain.setTargetAtTime(c.loudness * (0.08 + 0.2 * t), at, 0.35);
    this.out.gain.setTargetAtTime(t > 0 ? 1 : 0, at, 0.4);
  }

  release(now: number): void {
    this.id = null;
    this.out.gain.setTargetAtTime(0, now, 0.25);
  }
}

export class SoundSystem {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private muffle!: BiquadFilterNode;
  private engineBus!: GainNode;
  private ambienceBus!: GainNode;
  private radioBus!: GainNode;
  private uiBus!: GainNode;
  private white!: AudioBuffer;
  private brown!: AudioBuffer;
  private voices: EngineVoice[] = [];
  private wind!: { gain: GainNode; filter: BiquadFilterNode };
  private rain!: GainNode;
  private staticGain!: GainNode;
  private analysers = new Map<string, AnalyserNode>();

  private enabled = true;
  private radioOn = true;
  private windLevel = 0;
  private nextGust = 0;
  private lastChime = 0;

  private readonly frequency = new Frequency();
  private transmitting = false;
  /** Increments per transmission, so a late callback of an earlier one is ignored. */
  private tx = 0;
  private garbleOsc: OscillatorNode | null = null;
  private utterance: SpeechSynthesisUtterance | null = null;
  private watchdog: ReturnType<typeof setTimeout> | null = null;
  private englishVoices: SpeechSynthesisVoice[] = [];

  /** Create (or resume) the audio graph. Call from a user gesture. */
  start(): void {
    if (!this.enabled || typeof window === "undefined" || !("AudioContext" in window)) return;
    if (!this.ctx) this.build(new AudioContext({ latencyHint: "playback" }));
    if (this.ctx?.state === "suspended" && document.visibilityState === "visible") void this.ctx.resume();
  }

  get running(): boolean {
    return this.ctx?.state === "running";
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    if (on) {
      // Without a user gesture the browser would refuse; the next click starts it.
      if (this.ctx || navigator.userActivation?.isActive) this.start();
      return;
    }
    this.frequency.clear();
    this.hush();
    if (this.ctx?.state === "running") void this.ctx.suspend();
  }

  setRadio(on: boolean): void {
    this.radioOn = on;
    if (!on) {
      this.frequency.clear();
      this.hush();
    }
  }

  get radioEnabled(): boolean {
    return this.enabled && this.radioOn;
  }

  // ---------- engines ----------

  setListener(position: Vec3, forward: Vec3, up: Vec3): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const l = ctx.listener;
    const now = ctx.currentTime;
    if (l.positionX) {
      const set = (p: AudioParam, v: number) => p.setTargetAtTime(v, now, 0.03);
      set(l.positionX, position[0]);
      set(l.positionY, position[1]);
      set(l.positionZ, position[2]);
      set(l.forwardX, forward[0]);
      set(l.forwardY, forward[1]);
      set(l.forwardZ, forward[2]);
      set(l.upX, up[0]);
      set(l.upY, up[1]);
      set(l.upZ, up[2]);
    } else {
      // Older Firefox / Safari.
      l.setPosition(...position);
      l.setOrientation(...forward, ...up);
    }
  }

  updateEngines(sources: EngineSource[], listener: Vec3): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    const wanted = loudest(sources, listener, VOICE_COUNT);
    const ids = new Set(wanted.map((s) => s.id));
    for (const v of this.voices) if (v.id && !ids.has(v.id)) v.release(now);
    for (const src of wanted) {
      let v = this.voices.find((x) => x.id === src.id);
      let at = now;
      if (!v) {
        v = this.voices.find((x) => x.id === null);
        if (!v) continue;
        // Fade the voice out before it jumps to its new aircraft.
        v.id = src.id;
        v.out.gain.setTargetAtTime(0, now, 0.03);
        at = now + 0.15;
        v.panner.positionX.setValueAtTime(src.position[0], at);
        v.panner.positionY.setValueAtTime(src.position[1], at);
        v.panner.positionZ.setValueAtTime(src.position[2], at);
      } else {
        v.place(src.position, now, 0.08);
      }
      v.drive(src, at);
    }
  }

  // ---------- ambience ----------

  setAmbience(weather: Weather, interior: boolean): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    const w = Math.min(1, Math.max(0, (weather.windSpeed - 4) / 34));
    this.windLevel = 0.03 + 0.32 * w * w;
    this.wind.filter.frequency.setTargetAtTime(220 + 900 * w, now, 2);
    if (now >= this.nextGust) {
      this.wind.gain.gain.setTargetAtTime(this.windLevel * (0.55 + 0.9 * Math.random()), now, 1.2);
      this.nextGust = now + 1 + Math.random() * 2.5;
    }
    this.rain.gain.setTargetAtTime(RAIN_LEVEL[weather.kind], now, 3);
    this.muffle.frequency.setTargetAtTime(interior ? 650 : 18000, now, 0.4);
    this.ambienceBus.gain.setTargetAtTime(interior ? 0.7 : 1, now, 0.4);
  }

  /** Thunder after a lightning flash: the delay is the strike's distance. */
  thunder(): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== "running") return;
    const at = ctx.currentTime + 0.3 + Math.random() * 2.2;
    const near = at - ctx.currentTime < 1;
    const rumble = new AudioBufferSourceNode(ctx, { buffer: this.brown });
    const lp = new BiquadFilterNode(ctx, { type: "lowpass", frequency: near ? 260 : 140, Q: 0.7 });
    const g = new GainNode(ctx, { gain: 0 });
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(near ? 0.9 : 0.6, at + 0.12);
    g.gain.setTargetAtTime(0, at + 0.5, 1.1);
    rumble.connect(lp).connect(g).connect(this.ambienceBus);
    rumble.start(at, Math.random() * 2, 6);
    if (near) {
      const crack = new AudioBufferSourceNode(ctx, { buffer: this.white });
      const hp = new BiquadFilterNode(ctx, { type: "highpass", frequency: 1400 });
      const cg = new GainNode(ctx, { gain: 0 });
      cg.gain.setValueAtTime(0.35, at);
      cg.gain.setTargetAtTime(0, at + 0.02, 0.08);
      crack.connect(hp).connect(cg).connect(this.ambienceBus);
      crack.start(at, Math.random(), 0.6);
    }
  }

  // ---------- ui ----------

  /** Two-tone attention chime for alerts; at most one every 1.5 s. */
  chime(): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== "running" || ctx.currentTime - this.lastChime < 1.5) return;
    this.lastChime = ctx.currentTime;
    this.tone(1046.5, ctx.currentTime, 0.16, 0.12, "triangle");
    this.tone(784, ctx.currentTime + 0.18, 0.26, 0.12, "triangle");
  }

  /** Low blip when a command is refused. */
  reject(): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== "running") return;
    this.tone(196, ctx.currentTime, 0.14, 0.09, "square", 900);
  }

  private tone(freq: number, at: number, length: number, level: number, type: OscillatorType, cutoff = 6000): void {
    const ctx = this.ctx!;
    const osc = new OscillatorNode(ctx, { type, frequency: freq });
    const lp = new BiquadFilterNode(ctx, { type: "lowpass", frequency: cutoff });
    const g = new GainNode(ctx, { gain: 0 });
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(level, at + 0.01);
    g.gain.setTargetAtTime(0, at + length * 0.6, length * 0.25);
    osc.connect(lp).connect(g).connect(this.uiBus);
    osc.start(at);
    osc.stop(at + length * 2);
  }

  // ---------- radio ----------

  /** Queue an exchange (an instruction and its readback, or a single call). */
  say(group: Transmission[]): void {
    if (!this.radioEnabled || !this.running || !group.length) return;
    this.frequency.push(group, performance.now() / 1000);
    this.pump();
  }

  private pump(): void {
    if (this.transmitting || !this.ctx) return;
    const t = this.frequency.next(performance.now() / 1000);
    if (!t) return;
    this.transmitting = true;
    const id = ++this.tx;
    this.squelch(0.07, 0.1);
    this.staticGain.gain.setTargetAtTime(0.022, this.ctx.currentTime, 0.02);
    const done = () => {
      if (id !== this.tx || !this.transmitting) return;
      if (this.watchdog) clearTimeout(this.watchdog);
      this.watchdog = null;
      this.utterance = null;
      this.garbleOsc = null;
      if (this.ctx) {
        this.staticGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02);
        this.squelch(0.16, 0.08);
      }
      setTimeout(() => {
        if (id !== this.tx) return;
        this.transmitting = false;
        this.pump();
      }, RADIO_GAP * 1000);
    };
    // Words take about 70 ms a character; never wait forever for a voice that went quiet.
    this.watchdog = setTimeout(done, 3000 + t.text.length * 90);
    if (!this.speak(t, done)) this.garble(t.text, done);
  }

  private speak(t: Transmission, done: () => void): boolean {
    if (typeof speechSynthesis === "undefined") return false;
    const voices = this.englishVoices.length ? this.englishVoices : this.loadVoices();
    if (!voices.length) return false;
    const u = new SpeechSynthesisUtterance(t.text);
    const h = hash(t.callsign);
    u.lang = "en-US";
    if (t.speaker === "atc") {
      u.voice = voices[0]!;
      u.pitch = 0.9;
      u.rate = 1.12;
    } else {
      u.voice = voices[voices.length > 1 ? 1 + (h % (voices.length - 1)) : 0]!;
      u.pitch = 0.8 + ((h >>> 8) % 45) / 100;
      u.rate = 1.08 + ((h >>> 16) % 15) / 100;
    }
    u.volume = 0.9;
    u.onend = done;
    u.onerror = done;
    this.utterance = u; // keep a reference: Chrome drops events of collected utterances
    speechSynthesis.speak(u);
    return true;
  }

  private loadVoices(): SpeechSynthesisVoice[] {
    const all = speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith("en"));
    // Local voices first: they start without a network round trip.
    this.englishVoices = all.sort((a, b) => Number(b.localService) - Number(a.localService));
    return this.englishVoices;
  }

  /** Unintelligible radio voice: formant-filtered buzz with a syllable rhythm. */
  private garble(text: string, done: () => void): void {
    const ctx = this.ctx!;
    const start = ctx.currentTime + 0.08;
    const length = Math.min(4, 0.5 + text.length * 0.045);
    const pitch = 110 + (hash(text) % 90);
    const osc = new OscillatorNode(ctx, { type: "sawtooth", frequency: pitch });
    const f1 = new BiquadFilterNode(ctx, { type: "bandpass", frequency: 700, Q: 4 });
    const f2 = new BiquadFilterNode(ctx, { type: "bandpass", frequency: 1500, Q: 5 });
    const g = new GainNode(ctx, { gain: 0 });
    for (let t = 0; t < length; t += 0.11) {
      g.gain.setTargetAtTime(Math.random() < 0.2 ? 0.02 : 0.16 + Math.random() * 0.12, start + t, 0.025);
      osc.frequency.setTargetAtTime(pitch * (0.85 + Math.random() * 0.3), start + t, 0.05);
      f1.frequency.setTargetAtTime(500 + Math.random() * 500, start + t, 0.04);
    }
    g.gain.setTargetAtTime(0, start + length, 0.03);
    osc.connect(f1).connect(g);
    osc.connect(f2).connect(g);
    g.connect(this.radioBus);
    osc.start(start);
    osc.stop(start + length + 0.3);
    osc.onended = done;
    this.garbleOsc = osc;
  }

  private squelch(length: number, level: number): void {
    const ctx = this.ctx!;
    const src = new AudioBufferSourceNode(ctx, { buffer: this.white });
    const bp = new BiquadFilterNode(ctx, { type: "bandpass", frequency: 2600, Q: 0.8 });
    const g = new GainNode(ctx, { gain: 0 });
    const at = ctx.currentTime;
    g.gain.setValueAtTime(level, at);
    g.gain.setTargetAtTime(0, at + length * 0.6, length * 0.2);
    src.connect(bp).connect(g).connect(this.radioBus);
    src.start(at, Math.random(), length * 2);
  }

  /** Stop talking now. */
  private hush(): void {
    this.tx++;
    if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
    this.garbleOsc?.stop();
    this.garbleOsc = null;
    if (this.watchdog) clearTimeout(this.watchdog);
    this.watchdog = null;
    this.utterance = null;
    this.transmitting = false;
    if (this.ctx) this.staticGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02);
  }

  /** RMS output level of each bus, for checking the mix during development. */
  levels(): Record<string, number | string> {
    const out: Record<string, number | string> = { state: this.ctx?.state ?? "none", queued: this.frequency.length };
    const buf = new Float32Array(1024);
    for (const [name, a] of this.analysers) {
      a.getFloatTimeDomainData(buf);
      let sum = 0;
      for (const v of buf) sum += v * v;
      out[name] = Math.round(Math.sqrt(sum / buf.length) * 1000) / 1000;
    }
    return out;
  }

  // ---------- graph ----------

  private build(ctx: AudioContext): void {
    this.ctx = ctx;
    this.white = noiseBuffer(ctx, 3, false);
    this.brown = noiseBuffer(ctx, 8, true);

    const compressor = new DynamicsCompressorNode(ctx, { threshold: -16, knee: 12, ratio: 4, attack: 0.01, release: 0.25 });
    this.master = new GainNode(ctx, { gain: 0.8 });
    this.master.connect(compressor).connect(ctx.destination);
    this.muffle = new BiquadFilterNode(ctx, { type: "lowpass", frequency: 18000, Q: 0.5 });
    this.muffle.connect(this.master);

    this.engineBus = new GainNode(ctx, { gain: 0.9 });
    this.ambienceBus = new GainNode(ctx, { gain: 1 });
    this.engineBus.connect(this.muffle);
    this.ambienceBus.connect(this.muffle);

    // Radio is band-limited like an aviation receiver and not muffled indoors.
    this.radioBus = new GainNode(ctx, { gain: 0.9 });
    const radioHp = new BiquadFilterNode(ctx, { type: "highpass", frequency: 320 });
    const radioLp = new BiquadFilterNode(ctx, { type: "lowpass", frequency: 3200 });
    this.radioBus.connect(radioHp).connect(radioLp).connect(this.master);
    this.uiBus = new GainNode(ctx, { gain: 1 });
    this.uiBus.connect(this.master);

    for (const [name, node] of [
      ["engines", this.engineBus],
      ["ambience", this.ambienceBus],
      ["radio", this.radioBus],
      ["ui", this.uiBus],
    ] as const) {
      const a = new AnalyserNode(ctx, { fftSize: 1024 });
      node.connect(a);
      this.analysers.set(name, a);
    }

    for (let i = 0; i < VOICE_COUNT; i++) this.voices.push(new EngineVoice(ctx, this.white, this.engineBus));

    const loop = (buffer: AudioBuffer) => {
      const s = new AudioBufferSourceNode(ctx, { buffer, loop: true });
      s.start(0, Math.random() * buffer.duration);
      return s;
    };
    const windFilter = new BiquadFilterNode(ctx, { type: "bandpass", frequency: 300, Q: 0.5 });
    const windGain = new GainNode(ctx, { gain: 0 });
    loop(this.white).connect(windFilter).connect(windGain).connect(this.ambienceBus);
    this.wind = { gain: windGain, filter: windFilter };

    this.rain = new GainNode(ctx, { gain: 0 });
    loop(this.white)
      .connect(new BiquadFilterNode(ctx, { type: "highpass", frequency: 900 }))
      .connect(new BiquadFilterNode(ctx, { type: "lowpass", frequency: 6500 }))
      .connect(this.rain)
      .connect(this.ambienceBus);

    // The field's constant low rumble: APUs, ground power, distant traffic.
    loop(this.brown)
      .connect(new BiquadFilterNode(ctx, { type: "lowpass", frequency: 180 }))
      .connect(new GainNode(ctx, { gain: 0.05 }))
      .connect(this.ambienceBus);

    this.staticGain = new GainNode(ctx, { gain: 0 });
    loop(this.white)
      .connect(new BiquadFilterNode(ctx, { type: "bandpass", frequency: 1800, Q: 0.7 }))
      .connect(this.staticGain)
      .connect(this.radioBus);

    if (typeof speechSynthesis !== "undefined") {
      this.loadVoices();
      speechSynthesis.addEventListener("voiceschanged", () => this.loadVoices());
    }
    document.addEventListener("visibilitychange", () => {
      if (!this.ctx || !this.enabled) return;
      if (document.visibilityState === "hidden") {
        this.frequency.clear();
        this.hush();
        void this.ctx.suspend();
      } else {
        void this.ctx.resume();
      }
    });
  }
}

/** The page's one sound system. */
export const sound = new SoundSystem();
