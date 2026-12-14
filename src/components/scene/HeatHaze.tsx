"use client";
/**
 * Heat haze behind running engines: a post-processing pass that ripples the
 * picture inside each exhaust plume. The plumes are found on the CPU each
 * frame (engines from the airframe table, thrust from the flight phase),
 * projected to the screen and handed to the shader as segments; only the
 * nearest few are kept, since distant ones would shimmer by less than a pixel.
 */
import { useFrame } from "@react-three/fiber";
import { Effect } from "postprocessing";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { AIRFRAME, engineExhausts, type Local } from "@/client/airframe";
import { interpolatedPose } from "@/client/interpolate";
import { useGame } from "@/client/store";
import type { AircraftTypeCode, Phase } from "@/sim/types";
import { forwardOf, poseMatrix, toWorldPoint } from "./aircraftFrame";

const MAX_PLUMES = 12;

const fragmentShader = /* glsl */ `
#define MAX_PLUMES ${MAX_PLUMES}
uniform vec4 plumeA[MAX_PLUMES]; // nozzle uv (xy), plume end uv (zw)
uniform vec4 plumeB[MAX_PLUMES]; // half-width at the nozzle and at the end, strength, phase
uniform int plumeCount;

void mainUv(inout vec2 uv) {
  vec2 p = vec2(uv.x * aspect, uv.y);
  vec2 shift = vec2(0.0);
  for (int i = 0; i < MAX_PLUMES; i++) {
    if (i >= plumeCount) break;
    vec4 A = plumeA[i];
    vec4 B = plumeB[i];
    vec2 a = vec2(A.x * aspect, A.y);
    vec2 ab = vec2(A.z * aspect, A.w) - a;
    float len2 = max(dot(ab, ab), 1e-8);
    float along = dot(p - a, ab) / len2;
    float t = clamp(along, 0.0, 1.0);
    float d = length(p - (a + ab * t)) / mix(B.x, B.y, t);
    if (d >= 1.0 || along <= 0.0 || along >= 1.0) continue;
    // Strongest at the nozzle, dying out downstream and toward the plume's edges.
    float env = (1.0 - d * d) * smoothstep(0.0, 0.06, along) * (1.0 - along) * (1.0 - along);
    vec2 dir = ab * inversesqrt(len2);
    vec2 across = vec2(-dir.y, dir.x);
    float k = 1.0 / max(B.x, 1e-4);
    // Ripples that run downstream with the hot gas.
    float phase = along * 14.0 - time * 9.0 + B.w;
    float r1 = sin(phase + dot(p, across) * k * 5.0);
    float r2 = sin(phase * 1.7 + 1.3 - dot(p, across) * k * 8.0);
    shift += (across * r1 + dir * r2 * 0.5) * env * B.z;
  }
  uv += shift / vec2(aspect, 1.0);
}
`;

export class HeatHazeEffect extends Effect {
  readonly plumeA: THREE.Vector4[];
  readonly plumeB: THREE.Vector4[];
  constructor() {
    const plumeA = Array.from({ length: MAX_PLUMES }, () => new THREE.Vector4());
    const plumeB = Array.from({ length: MAX_PLUMES }, () => new THREE.Vector4());
    super("HeatHazeEffect", fragmentShader, {
      uniforms: new Map<string, THREE.Uniform>([
        ["plumeA", new THREE.Uniform(plumeA)],
        ["plumeB", new THREE.Uniform(plumeB)],
        ["plumeCount", new THREE.Uniform(0)],
      ]),
    });
    this.plumeA = plumeA;
    this.plumeB = plumeB;
  }

  set count(n: number) {
    this.uniforms.get("plumeCount")!.value = n;
  }
}

/** Engine thrust by phase, 0 idle-off … 1 takeoff power. */
function thrust(phase: Phase, speed: number, alt: number): number {
  switch (phase) {
    case "TAKEOFF_ROLL":
      return 1;
    case "LINE_UP":
      return 0.45;
    case "CLIMB":
    case "GO_AROUND":
      return alt < 250 ? 0.9 * (1 - alt / 250) : 0;
    case "LANDING":
      // Reverse thrust in the rollout.
      return speed > 20 ? 0.35 : 0.15;
    case "TAXI_OUT":
    case "TAXI_IN":
      return speed > 0.5 ? 0.28 : 0.18;
    case "HOLD_SHORT":
      return 0.18;
    case "PUSHBACK":
      return 0.1;
    default:
      return 0;
  }
}

const exhaustCache = new Map<AircraftTypeCode, Local[]>();
function exhaustsOf(type: AircraftTypeCode): Local[] {
  let e = exhaustCache.get(type);
  if (!e) exhaustCache.set(type, (e = engineExhausts(type)));
  return e;
}

interface Plume {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  w0: number;
  w1: number;
  strength: number;
  phase: number;
}

/** Feeds the haze effect each frame. Render inside an EffectComposer. */
export function HeatHaze() {
  const effect = useMemo(() => new HeatHazeEffect(), []);
  useEffect(() => () => effect.dispose(), [effect]);
  const tmp = useMemo(
    () => ({
      m: new THREE.Matrix4(),
      q: new THREE.Quaternion(),
      fwd: new THREE.Vector3(),
      a: new THREE.Vector3(),
      b: new THREE.Vector3(),
      ndcA: new THREE.Vector3(),
      ndcB: new THREE.Vector3(),
      plumes: [] as Plume[],
    }),
    [],
  );

  useFrame(({ camera }) => {
    const aircraft = useGame.getState().snapshot?.aircraft ?? [];
    const fov = camera instanceof THREE.PerspectiveCamera ? camera.fov : 45;
    const viewH = 2 * Math.tan((fov * Math.PI) / 360);
    const plumes = tmp.plumes;
    plumes.length = 0;

    for (const a of aircraft) {
      const pose = interpolatedPose(a.id);
      if (!pose) continue;
      const power = thrust(a.phase, a.speed, pose.alt);
      if (power <= 0) continue;
      const frame = AIRFRAME[a.type];
      poseMatrix(pose, tmp.m, tmp.q);
      forwardOf(tmp.q, tmp.fwd);
      const length = frame.engineLength * (2.5 + 8 * power);
      exhaustsOf(a.type).forEach((nozzle, k) => {
        toWorldPoint(tmp.m, nozzle, tmp.a);
        tmp.b.copy(tmp.a).addScaledVector(tmp.fwd, -length);
        tmp.b.y += 1.2 * power; // hot gas rises
        const dist = tmp.a.distanceTo(camera.position);
        // On-screen half-width, in units of the screen height.
        const w0 = (frame.engineRadius * 0.9) / (dist * viewH);
        if (w0 < 0.0015) return;
        tmp.ndcA.copy(tmp.a).project(camera);
        tmp.ndcB.copy(tmp.b).project(camera);
        // Skip plumes behind the camera or wholly off screen.
        if (tmp.ndcA.z > 1 || tmp.ndcB.z > 1) return;
        const off = (v: THREE.Vector3) => Math.abs(v.x) > 1.3 || Math.abs(v.y) > 1.3;
        if (off(tmp.ndcA) && off(tmp.ndcB)) return;
        const w1 = (frame.engineRadius * (1.5 + 2.5 * power)) / (tmp.b.distanceTo(camera.position) * viewH);
        plumes.push({
          ax: (tmp.ndcA.x + 1) / 2,
          ay: (tmp.ndcA.y + 1) / 2,
          bx: (tmp.ndcB.x + 1) / 2,
          by: (tmp.ndcB.y + 1) / 2,
          w0,
          w1,
          strength: Math.min(0.006, 0.3 * w0 * power),
          phase: k * 1.9 + (a.id.charCodeAt(a.id.length - 1) % 7),
        });
      });
    }

    // The biggest shimmer wins the few slots.
    if (plumes.length > MAX_PLUMES) plumes.sort((p, q) => q.strength - p.strength);
    const n = Math.min(MAX_PLUMES, plumes.length);
    for (let i = 0; i < n; i++) {
      const p = plumes[i]!;
      effect.plumeA[i]!.set(p.ax, p.ay, p.bx, p.by);
      effect.plumeB[i]!.set(p.w0, Math.max(p.w0, p.w1), p.strength, p.phase);
    }
    effect.count = n;
  });

  return <primitive object={effect} dispose={null} />;
}
