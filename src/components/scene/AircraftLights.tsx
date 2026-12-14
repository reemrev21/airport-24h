"use client";
/**
 * Landing and taxi lights. Aircraft switch their wing-root landing lights on
 * for the approach, the landing and the takeoff, and the nose-gear taxi light
 * whenever they roll on the ground. Each lit lamp draws:
 * - a glare sprite, brighter than white so bloom catches it, and strongest
 *   when the aircraft points at the camera;
 * - near the ground, a pool of light on the pavement ahead (night and murk);
 * - a faint beam through the air (night and murk);
 * - on wet pavement, its reflection streaking toward the camera.
 *
 * Everything is instanced and rebuilt each frame from the interpolated poses.
 */
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { lightSpots, type Local } from "@/client/airframe";
import { interpolatedPose } from "@/client/interpolate";
import { useGame } from "@/client/store";
import type { AircraftSnapshot, AircraftTypeCode, Phase } from "@/sim/types";
import { forwardOf, metresPerPixel, poseMatrix, toWorldPoint } from "./aircraftFrame";
import { GLOW_TEXTURE, sceneLight } from "./materials";
import { createStreakField } from "./WetReflections";

const MAX_AIRCRAFT = 64;
const MAX_LAMPS = MAX_AIRCRAFT * 3;

const LANDING_PHASES = new Set<Phase>(["FINAL", "LANDING", "GO_AROUND", "LINE_UP", "TAKEOFF_ROLL"]);
const TAXI_PHASES = new Set<Phase>(["TAXI_IN", "TAXI_OUT"]);

/** Which lights an aircraft shows: landing lights low in the arrival and departure, taxi light on the ground. */
export function lightsOn(a: Pick<AircraftSnapshot, "phase" | "speed">, alt: number): { landing: boolean; taxi: boolean } {
  const landing =
    LANDING_PHASES.has(a.phase) || (a.phase === "CLIMB" && alt < 2500) || (a.phase === "APPROACH" && alt < 1200);
  const taxi = landing || (TAXI_PHASES.has(a.phase) && a.speed > 0.5);
  return { landing, taxi };
}

/** Warm white of a halogen / LED landing light. */
const WARM = new THREE.Color("#fff2dc");

const beamVertex = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
#include <logdepthbuf_pars_vertex>
varying vec3 vColor;
varying float vAlong;
varying float vFace;
void main() {
  mat4 m = modelMatrix * instanceMatrix;
  vec4 wp = m * vec4(position, 1.0);
  vec3 wn = normalize(transpose(inverse(mat3(m))) * normal);
  vFace = abs(dot(wn, normalize(cameraPosition - wp.xyz)));
  vAlong = uv.y;
  vColor = instanceColor;
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
  #include <fog_vertex>
}
`;

const beamFragment = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
varying vec3 vColor;
varying float vAlong;
varying float vFace;
void main() {
  #include <logdepthbuf_fragment>
  // Dense in the middle of the cone, nothing at its rim; fading with distance from the lamp.
  vec3 col = vColor * pow(vFace, 1.6) * pow(vAlong, 1.4);
  #ifdef USE_FOG
    col *= 1.0 - smoothstep(fogNear, fogFar, vFogDepth);
  #endif
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

function instanced(geometry: THREE.BufferGeometry, material: THREE.Material, count: number): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
  mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.count = 0;
  return mesh;
}

function additive(map: THREE.Texture | null): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    map,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
}

const spotCache = new Map<AircraftTypeCode, ReturnType<typeof lightSpots>>();
function spotsFor(type: AircraftTypeCode) {
  let s = spotCache.get(type);
  if (!s) spotCache.set(type, (s = lightSpots(type)));
  return s;
}

export function AircraftLights() {
  const size = useThree((s) => s.size);
  const scene = useThree((s) => s.scene);

  const parts = useMemo(() => {
    const glare = instanced(new THREE.PlaneGeometry(1, 1), additive(GLOW_TEXTURE), MAX_LAMPS);
    glare.renderOrder = 3;

    const poolGeometry = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const pools = instanced(poolGeometry, additive(GLOW_TEXTURE), MAX_AIRCRAFT);
    pools.renderOrder = 2;

    // Apex at the origin, opening along +x to a unit radius at x = 1.
    const cone = new THREE.ConeGeometry(1, 1, 20, 1, true).translate(0, -0.5, 0).rotateZ(Math.PI / 2);
    const beamMaterial = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      vertexShader: beamVertex,
      fragmentShader: beamFragment,
      fog: true,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    const beams = instanced(cone, beamMaterial, MAX_LAMPS);
    beams.renderOrder = 2;

    const streaks = createStreakField(MAX_LAMPS, 0.28, WARM.clone());
    return { glare, pools, beams, streaks };
  }, []);

  useEffect(
    () => () => {
      for (const mesh of [parts.glare, parts.pools, parts.beams]) {
        mesh.geometry.dispose();
        (mesh.material as THREE.Material).dispose();
        mesh.dispose();
      }
      parts.streaks.dispose();
    },
    [parts],
  );

  const tmp = useMemo(
    () => ({
      m: new THREE.Matrix4(),
      q: new THREE.Quaternion(),
      fwd: new THREE.Vector3(),
      p: new THREE.Vector3(),
      toCam: new THREE.Vector3(),
      at: new THREE.Vector3(),
      scale: new THREE.Vector3(),
      tilt: new THREE.Quaternion(),
      beamQ: new THREE.Quaternion(),
      yaw: new THREE.Quaternion(),
      up: new THREE.Vector3(0, 1, 0),
      side: new THREE.Vector3(0, 0, 1),
      out: new THREE.Matrix4(),
      c: new THREE.Color(),
    }),
    [],
  );

  useFrame(({ camera }) => {
    const { glare, pools, beams, streaks } = parts;
    const aircraft = useGame.getState().snapshot?.aircraft ?? [];
    const dark = Math.max(sceneLight.night, sceneLight.murk);
    const fogFar = (scene.fog as THREE.Fog | null)?.far ?? 60000;
    // Without an HDR chain the renderer's tone mapping would wash bright lamps to flat white.
    const peak = sceneLight.hdr ? Infinity : 1.1;
    let nGlare = 0;
    let nPool = 0;
    let nBeam = 0;
    let nStreak = 0;

    for (const a of aircraft) {
      if (nPool >= MAX_AIRCRAFT) break;
      const pose = interpolatedPose(a.id);
      if (!pose) continue;
      const on = lightsOn(a, pose.alt);
      if (!on.taxi) continue;
      poseMatrix(pose, tmp.m, tmp.q);
      forwardOf(tmp.q, tmp.fwd);
      const spots = spotsFor(a.type);
      const lamps: Array<{ local: Local; landing: boolean }> = [{ local: spots.taxi, landing: false }];
      if (on.landing) for (const l of spots.landing) lamps.push({ local: l, landing: true });

      for (const lamp of lamps) {
        toWorldPoint(tmp.m, lamp.local, tmp.p);
        tmp.toCam.copy(camera.position).sub(tmp.p);
        const dist = Math.max(1, tmp.toCam.length());
        tmp.toCam.divideScalar(dist);
        // A narrow beam: dazzling head-on, a modest point from the side or behind.
        const facing = Math.max(0, tmp.fwd.dot(tmp.toCam));
        const cone = facing ** 8;
        const fade = THREE.MathUtils.clamp(1 - dist / (fogFar * 1.6), 0, 1);
        const strength = (lamp.landing ? 9 : 5) * (0.12 + 0.88 * cone) * (0.5 + 0.5 * dark) * fade;
        if (strength > 0.01) {
          const mpp = metresPerPixel(camera, dist, size.height);
          const worldSize = (lamp.landing ? 1.7 : 1.1) * (0.7 + 1.8 * cone);
          const s = Math.max(worldSize, (2.5 + 7 * cone) * mpp);
          // Nudged toward the camera so the sprite never cuts into the wing it sits on.
          tmp.at.copy(tmp.p).addScaledVector(tmp.toCam, Math.min(5, dist * 0.5));
          tmp.out.compose(tmp.at, camera.quaternion, tmp.scale.set(s, s, 1));
          glare.setMatrixAt(nGlare, tmp.out);
          tmp.c.copy(WARM).multiplyScalar(Math.min(strength, peak));
          glare.setColorAt(nGlare, tmp.c);
          nGlare++;
        }

        // A beam through the air, when there is murk or darkness to light up.
        const beam = (lamp.landing ? 0.05 : 0.03) * Math.max(sceneLight.murk, 0.45 * sceneLight.night);
        if (beam > 0.004 && pose.alt < 900) {
          const len = lamp.landing ? 75 : 32;
          const r = lamp.landing ? 8 : 4.5;
          // Landing lights aim a little below the flight path, the taxi light at the pavement ahead.
          tmp.tilt.setFromAxisAngle(tmp.side, lamp.landing ? -0.05 : -0.09);
          tmp.beamQ.copy(tmp.q).multiply(tmp.tilt);
          tmp.out.compose(tmp.p, tmp.beamQ, tmp.scale.set(len, r, r));
          beams.setMatrixAt(nBeam, tmp.out);
          beams.setColorAt(nBeam, tmp.c.copy(WARM).multiplyScalar(beam));
          nBeam++;
        }

        // Reflection in standing water, under lamps close to the ground.
        if (sceneLight.wet > 0.02 && pose.alt < 120) {
          streaks.pos.setXYZ(nStreak, tmp.p.x + tmp.fwd.x * 6, 0, tmp.p.z + tmp.fwd.z * 6);
          const k = (lamp.landing ? 1.4 : 0.8) * (1 - pose.alt / 120) * (0.5 + 0.8 * cone);
          streaks.color.setXYZ(nStreak, k, k, k);
          nStreak++;
        }
      }

      // One pool of light on the pavement ahead, from the strongest lamps lit.
      if (pose.alt < 60) {
        const k = (on.landing ? 0.7 : 0.28) * dark * (1 - pose.alt / 60);
        if (k > 0.01) {
          const ahead = spots.taxi[0] + (on.landing ? 42 : 22);
          const fx = Math.cos(pose.heading);
          const fz = -Math.sin(pose.heading);
          tmp.at.set(pose.x + fx * ahead, 0.3, -pose.y + fz * ahead);
          tmp.yaw.setFromAxisAngle(tmp.up, pose.heading);
          tmp.out.compose(tmp.at, tmp.yaw, tmp.scale.set(on.landing ? 78 : 38, 1, on.landing ? 28 : 16));
          pools.setMatrixAt(nPool, tmp.out);
          pools.setColorAt(nPool, tmp.c.copy(WARM).multiplyScalar(k));
          nPool++;
        }
      }
    }

    glare.count = nGlare;
    pools.count = nPool;
    beams.count = nBeam;
    for (const mesh of [glare, pools, beams]) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    streaks.mesh.geometry.instanceCount = nStreak;
    streaks.uniforms.uGain.value = sceneLight.wet * (0.2 + 0.6 * dark);
    streaks.mesh.visible = nStreak > 0;
    streaks.pos.needsUpdate = true;
    streaks.color.needsUpdate = true;
  });

  return (
    <>
      <primitive object={parts.glare} />
      <primitive object={parts.pools} />
      <primitive object={parts.beams} />
      <primitive object={parts.streaks.mesh} />
    </>
  );
}
