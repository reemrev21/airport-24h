"use client";
/**
 * Puffs at the wheels: a burst of tyre smoke where the main gear touches
 * down, and on wet pavement the spray kicked up behind the wheels in the
 * landing and takeoff runs.
 *
 * Particles live in sim time (they speed up with the time scale and stop
 * when paused), drift with the wind and are drawn as one instanced set of
 * camera-facing sprites.
 */
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { mainWheels } from "@/client/airframe";
import { interpolatedPose } from "@/client/interpolate";
import { useGame } from "@/client/store";
import type { Phase, SimSnapshot } from "@/sim/types";
import { forwardOf, poseMatrix, toWorldPoint } from "./aircraftFrame";
import { sceneLight } from "./materials";

const CAPACITY = 900;
/** Sim seconds of smoke after the wheels touch. */
const TOUCHDOWN_BURST = 0.6;
/** Puffs per wheel per sim second. */
const SMOKE_RATE = 55;
const SPRAY_RATE = 50;
/** Spray needs real speed on the ground, m/s (about 30 kt). */
const SPRAY_SPEED = 15;
const KT = 0.5144;

const vertexShader = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
#include <logdepthbuf_pars_vertex>
attribute vec3 iPos;
attribute vec4 iData; // size, opacity, shade, spin
varying vec2 vUv;
varying float vAlpha;
varying float vShade;
varying float vSeed;
void main() {
  vec4 mvPosition = viewMatrix * vec4(iPos, 1.0);
  float c = cos(iData.w);
  float s = sin(iData.w);
  mvPosition.xy += mat2(c, s, -s, c) * position.xy * iData.x;
  vUv = position.xy * 2.0;
  vAlpha = iData.y;
  vShade = iData.z;
  vSeed = iData.w;
  gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
  #include <fog_vertex>
}
`;

const fragmentShader = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
uniform vec3 uLight;
varying vec2 vUv;
varying float vAlpha;
varying float vShade;
varying float vSeed;
void main() {
  #include <logdepthbuf_fragment>
  float r = length(vUv);
  if (r > 1.0) discard;
  // A lumpy edge so the puffs don't read as discs.
  float a = atan(vUv.y, vUv.x);
  float lump = 0.82 + 0.1 * sin(a * 3.0 + vSeed * 7.0) + 0.08 * sin(a * 5.0 - vSeed * 3.0);
  float body = smoothstep(lump, lump * 0.25, r);
  gl_FragColor = vec4(uLight * vShade, body * vAlpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`;

interface Pool {
  pos: Float32Array;
  vel: Float32Array;
  age: Float32Array;
  life: Float32Array;
  /** start size, end size, opacity, shade, drag, spin */
  look: Float32Array;
  next: number;
}

const LOOK = 6;

function spawn(
  pool: Pool,
  p: THREE.Vector3,
  v: [number, number, number],
  life: number,
  size: [number, number],
  opacity: number,
  shade: number,
  drag: number,
): void {
  const i = pool.next;
  pool.next = (i + 1) % CAPACITY;
  pool.pos.set([p.x, p.y, p.z], i * 3);
  pool.vel.set(v, i * 3);
  pool.age[i] = 0;
  pool.life[i] = life;
  pool.look.set([size[0], size[1], opacity, shade, drag, Math.random() * Math.PI * 2], i * LOOK);
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);

export function TireSmoke() {
  const parts = useMemo(() => {
    const quad = new THREE.PlaneGeometry(1, 1);
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.index = quad.index;
    geometry.setAttribute("position", quad.getAttribute("position"));
    const iPos = new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY * 3), 3).setUsage(
      THREE.DynamicDrawUsage,
    );
    const iData = new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY * 4), 4).setUsage(
      THREE.DynamicDrawUsage,
    );
    geometry.setAttribute("iPos", iPos);
    geometry.setAttribute("iData", iData);
    geometry.instanceCount = CAPACITY;
    const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uLight: { value: new THREE.Color() } }]);
    const material = new THREE.ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader,
      fog: true,
      transparent: true,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = 4;
    const pool: Pool = {
      pos: new Float32Array(CAPACITY * 3),
      vel: new Float32Array(CAPACITY * 3),
      age: new Float32Array(CAPACITY).fill(1),
      life: new Float32Array(CAPACITY).fill(0),
      look: new Float32Array(CAPACITY * LOOK),
      next: 0,
    };
    return { mesh, iPos, iData, uniforms, pool, quad };
  }, []);

  useEffect(
    () => () => {
      parts.mesh.geometry.dispose();
      parts.quad.dispose();
      (parts.mesh.material as THREE.Material).dispose();
    },
    [parts],
  );

  /** Last phase seen per aircraft, and sim seconds of touchdown smoke still to come. */
  const track = useRef({
    snapshot: null as SimSnapshot | null,
    time: 0,
    phases: new Map<string, Phase>(),
    burst: new Map<string, number>(),
  });
  const tmp = useMemo(
    () => ({ m: new THREE.Matrix4(), q: new THREE.Quaternion(), fwd: new THREE.Vector3(), p: new THREE.Vector3() }),
    [],
  );

  useFrame((_, delta) => {
    const snap = useGame.getState().snapshot;
    const { pool, mesh, iPos, iData, uniforms } = parts;
    const t = track.current;
    if (!snap) {
      mesh.visible = false;
      return;
    }

    // Touchdowns: the sim puts an aircraft on the ground and into LANDING in the same step.
    if (snap !== t.snapshot) {
      if (snap.time < t.time) {
        // A new session.
        t.phases.clear();
        t.burst.clear();
        pool.age.fill(1);
        pool.life.fill(0);
      }
      t.snapshot = snap;
      t.time = snap.time;
      const seen = new Set<string>();
      for (const a of snap.aircraft) {
        seen.add(a.id);
        const before = t.phases.get(a.id);
        if (a.phase === "LANDING" && before && before !== "LANDING") t.burst.set(a.id, TOUCHDOWN_BURST);
        t.phases.set(a.id, a.phase);
      }
      for (const id of t.phases.keys()) if (!seen.has(id)) t.phases.delete(id);
    }

    const dt = snap.paused ? 0 : Math.min(delta, 0.1) * snap.timeScale;
    const wet = sceneLight.wet;
    const wind = snap.weather;
    const from = (wind.windFrom * Math.PI) / 180;
    // Wind blows from `windFrom`: toward −(sin, cos) in east/north, i.e. (−sin, +cos) in three.js x/z.
    const windX = -Math.sin(from) * wind.windSpeed * KT;
    const windZ = Math.cos(from) * wind.windSpeed * KT;

    if (dt > 0) {
      for (const a of snap.aircraft) {
        const burst = t.burst.get(a.id) ?? 0;
        const spraying =
          wet > 0.2 && a.onGround && a.speed > SPRAY_SPEED && (a.phase === "LANDING" || a.phase === "TAKEOFF_ROLL");
        if (burst <= 0 && !spraying) continue;
        const pose = interpolatedPose(a.id);
        if (!pose) continue;
        poseMatrix(pose, tmp.m, tmp.q);
        forwardOf(tmp.q, tmp.fwd);
        const fx = tmp.fwd.x * a.speed;
        const fz = tmp.fwd.z * a.speed;
        for (const wheel of mainWheels(a.type)) {
          // Outboard: +1 for the starboard leg (model +z), whose world direction is (−fwd.z, fwd.x).
          const out = Math.sign(wheel[2]);
          if (burst > 0) {
            const n = Math.round(SMOKE_RATE * Math.min(dt, burst) + Math.random() * 0.8);
            for (let i = 0; i < n; i++) {
              toWorldPoint(tmp.m, wheel, tmp.p);
              tmp.p.x += rand(-1.5, 1.5);
              tmp.p.z += rand(-1.5, 1.5);
              tmp.p.y = rand(0.4, 1.2);
              // Rubber smoke barely keeps up with the aircraft and billows up and out.
              const side = rand(0.5, 2.2) * out;
              spawn(
                pool,
                tmp.p,
                [fx * 0.12 - tmp.fwd.z * side, rand(0.8, 2.2), fz * 0.12 + tmp.fwd.x * side],
                rand(2.4, 4),
                [rand(1.6, 2.6), rand(10, 16)],
                rand(0.45, 0.6),
                rand(0.86, 0.96),
                0.9,
              );
            }
          }
          if (spraying) {
            const speedK = Math.min(1, a.speed / 70);
            const n = Math.round(SPRAY_RATE * wet * speedK * dt + Math.random() * 0.6);
            for (let i = 0; i < n; i++) {
              toWorldPoint(tmp.m, [wheel[0] - 1.5, wheel[1], wheel[2]], tmp.p);
              tmp.p.x += rand(-0.8, 0.8);
              tmp.p.z += rand(-0.8, 0.8);
              tmp.p.y = rand(0.3, 0.9);
              // Thrown up and out of the tyres, then left behind as the aircraft runs on.
              const side = rand(1, 4.5) * out;
              spawn(
                pool,
                tmp.p,
                [fx * 0.35 - tmp.fwd.z * side, rand(1.5, 3.8), fz * 0.35 + tmp.fwd.x * side],
                rand(1, 1.8),
                [rand(1, 1.6), rand(7, 11) * (0.6 + 0.4 * speedK)],
                0.3 * Math.min(1, wet * 1.3),
                rand(0.78, 0.88),
                1.7,
              );
            }
          }
        }
        if (burst > 0) t.burst.set(a.id, burst - dt);
        if (burst - dt <= 0) t.burst.delete(a.id);
      }
    }

    // Age, drift and draw.
    let alive = 0;
    const pa = iPos.array as Float32Array;
    const da = iData.array as Float32Array;
    for (let i = 0; i < CAPACITY; i++) {
      const life = pool.life[i]!;
      if (life <= 0 || pool.age[i]! >= life) {
        da[i * 4] = 0;
        da[i * 4 + 1] = 0;
        continue;
      }
      alive++;
      const o = i * 3;
      const L = i * LOOK;
      if (dt > 0) {
        pool.age[i]! += dt;
        // Drag pulls each puff toward the wind, rising slowly.
        const k = 1 - Math.exp(-pool.look[L + 4]! * dt);
        pool.vel[o]! += (windX - pool.vel[o]!) * k;
        pool.vel[o + 1]! += (0.4 - pool.vel[o + 1]!) * k;
        pool.vel[o + 2]! += (windZ - pool.vel[o + 2]!) * k;
        pool.pos[o]! += pool.vel[o]! * dt;
        pool.pos[o + 1]! += pool.vel[o + 1]! * dt;
        pool.pos[o + 2]! += pool.vel[o + 2]! * dt;
      }
      const u = Math.min(1, pool.age[i]! / life);
      pa[o] = pool.pos[o]!;
      pa[o + 1] = pool.pos[o + 1]!;
      pa[o + 2] = pool.pos[o + 2]!;
      // Grows quickly then slowly; fades in fast and out gently.
      da[i * 4] = pool.look[L]! + (pool.look[L + 1]! - pool.look[L]!) * Math.sqrt(u);
      da[i * 4 + 1] = pool.look[L + 2]! * Math.min(1, u * 12) * (1 - u) ** 1.5;
      da[i * 4 + 2] = pool.look[L + 3]!;
      da[i * 4 + 3] = pool.look[L + 5]! + u * 0.6;
    }
    iPos.needsUpdate = true;
    iData.needsUpdate = true;
    mesh.visible = alive > 0;
    // Lit by the sky: pale by day, dim grey at night, white in a lightning flash.
    const light = 0.1 + 0.9 * (1 - sceneLight.night) + 0.8 * sceneLight.flash;
    uniforms.uLight!.value.setScalar(light);
  });

  return <primitive object={parts.mesh} />;
}
