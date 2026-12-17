"use client";
/**
 * Sky, sun, fog and precipitation driven by the simulation clock and weather.
 * Everything updates inside useFrame from the store, so the scene never
 * re-renders for it; weather changes blend over a few seconds.
 */
import { Sky, Stars } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { Sky as SkyImpl } from "three-stdlib";
import { sound } from "@/client/audio/soundSystem";
import { effectiveQuality, useGraphics } from "@/client/graphics";
import { useGame } from "@/client/store";
import type { WeatherKind } from "@/sim/types";
import { SNOW_BUILDUP, SNOW_MELT } from "@/sim/constants";
import { cloudMaterial, moonTexture } from "./skyClouds";
import { NAV_LIGHTS, applyGround, sceneLight, setLampLevel, terminalGlass, towerGlass } from "./materials";

/** Sunrise and sunset, game hours. */
const SUNRISE = 5;
const SUNSET = 20;
const MAX_ELEVATION = (62 * Math.PI) / 180;

const CLOUD: Record<WeatherKind, number> = { CLEAR: 0, CLOUDY: 0.55, RAIN: 0.85, FOG: 0.92, STORM: 1, SNOW: 0.8 };
const RAIN: Record<WeatherKind, number> = { CLEAR: 0, CLOUDY: 0, RAIN: 0.55, FOG: 0, STORM: 1, SNOW: 0 };
/** Sim seconds for rain to soak dry pavement, and for soaked pavement to dry out. */
const SOAK = 150;
const DRY = 2400;
/** How far airfield lighting is turned up for the weather, 0..1 (night is full). */
const MURK: Record<WeatherKind, number> = { CLEAR: 0, CLOUDY: 0.1, RAIN: 0.5, FOG: 1, STORM: 0.7, SNOW: 0.7 };

function fogFar(kind: WeatherKind, visibility: number): number {
  switch (kind) {
    case "CLEAR":
      return 60000;
    case "CLOUDY":
      return 32000;
    case "RAIN":
      return 10000;
    case "STORM":
      return 6000;
    case "FOG":
      return Math.max(700, visibility * 3);
    case "SNOW":
      return Math.max(2500, visibility * 4);
  }
}

const C = {
  fogClear: new THREE.Color("#c4d1d8"),
  fogOvercast: new THREE.Color("#8f999f"),
  fogNight: new THREE.Color("#0c141d"),
  skyDay: new THREE.Color("#dfe9f2"),
  skyNight: new THREE.Color("#2c3c5c"),
  groundDay: new THREE.Color("#59603f"),
  groundNight: new THREE.Color("#14170f"),
  sunHigh: new THREE.Color("#fff3e0"),
  sunLow: new THREE.Color("#ffa860"),
  moon: new THREE.Color("#9fb4d8"),
  flash: new THREE.Color("#e8eeff"),
  cloudLit: new THREE.Color("#ffffff"),
  cloudLitNight: new THREE.Color("#1c2534"),
  cloudShade: new THREE.Color("#b9c3ce"),
  cloudShadeHeavy: new THREE.Color("#4f565d"),
  cloudShadeNight: new THREE.Color("#070b11"),
  black: new THREE.Color("#000000"),
};

/** Hermite step from 0 at `e0` to 1 at `e1` (either order). */
function smooth(e0: number, e1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** `v` wrapped into a span of `size` centred on zero. */
function wrapAround(v: number, size: number): number {
  return ((((v + size / 2) % size) + size) % size) - size / 2;
}

const RAIN_DROPS = 3000;
const RAIN_BOX = 320;
const RAIN_HEIGHT = 220;

/**
 * Streaks of rain. Like the snow, each drop has its place in the world and the box
 * around the camera only chooses which are drawn, so a camera chasing an aircraft
 * flies through the rain instead of carrying it along.
 */
function Rain({ amount }: { amount: React.RefObject<number> }) {
  const group = useRef<THREE.Group>(null);
  const { geometry, material, seeds } = useMemo(() => {
    const pos = new Float32Array(RAIN_DROPS * 6);
    const seeds = new Float32Array(RAIN_DROPS * 3);
    for (let i = 0; i < RAIN_DROPS; i++) {
      seeds[i * 3] = (Math.random() - 0.5) * RAIN_BOX;
      seeds[i * 3 + 1] = Math.random() * RAIN_HEIGHT;
      seeds[i * 3 + 2] = (Math.random() - 0.5) * RAIN_BOX;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const material = new THREE.LineBasicMaterial({ color: "#b8c6d2", transparent: true, opacity: 0, fog: false });
    return { geometry, material, seeds };
  }, []);
  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material],
  );
  /** How far the rain has fallen, metres, kept within the box's height. */
  const fallen = useRef(0);

  useFrame(({ camera }, dt) => {
    const g = group.current;
    const a = amount.current ?? 0;
    if (!g) return;
    g.visible = a > 0.02;
    if (!g.visible) return;
    fallen.current = (fallen.current + 70 * Math.min(dt, 0.05)) % RAIN_HEIGHT;
    const { x: cx, y: cy, z: cz } = camera.position;
    g.position.set(cx, cy, cz);
    const pos = geometry.attributes.position as THREE.BufferAttribute;
    const arr = pos.array as Float32Array;
    const n = Math.floor(RAIN_DROPS * a);
    for (let i = 0; i < n; i++) {
      // Where the drop is in the world, taken from the camera: wrapped, so the box is always full.
      const x = wrapAround(seeds[i * 3]! - cx, RAIN_BOX);
      const y = wrapAround(seeds[i * 3 + 1]! - fallen.current - cy, RAIN_HEIGHT);
      const z = wrapAround(seeds[i * 3 + 2]! - cz, RAIN_BOX);
      arr[i * 6] = x;
      arr[i * 6 + 1] = y;
      arr[i * 6 + 2] = z;
      arr[i * 6 + 3] = x + 0.5;
      arr[i * 6 + 4] = y + 5;
      arr[i * 6 + 5] = z;
    }
    pos.needsUpdate = true;
    geometry.setDrawRange(0, n * 2);
    // Lit streaks against a dark field read as scratches across the picture, so the rain
    // falls back at night; how much of it there is stays the weather's.
    material.opacity = (0.18 + 0.27 * a) * (1 - 0.45 * sceneLight.night);
  });

  return (
    <group ref={group}>
      <lineSegments geometry={geometry} material={material} frustumCulled={false} />
    </group>
  );
}

const FLAKES = 4000;
const SNOW_BOX = 260;
const SNOW_HEIGHT = 160;

/** A soft round flake: bright in the middle, fading to nothing at the rim. */
function flakeTexture(): THREE.Texture {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.35, "rgba(255,255,255,0.85)");
  g.addColorStop(0.7, "rgba(255,255,255,0.25)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

/**
 * Slow, drifting snowflakes. Each one has its place in the world, and the box around
 * the camera only chooses which of them are drawn: a camera chasing an aircraft flies
 * through the snow instead of carrying it along.
 */
function Snow({ amount }: { amount: React.RefObject<number> }) {
  const group = useRef<THREE.Group>(null);
  const { geometry, material, seeds, map } = useMemo(() => {
    const pos = new Float32Array(FLAKES * 3);
    const seeds = new Float32Array(FLAKES * 3);
    const sizes = new Float32Array(FLAKES);
    for (let i = 0; i < FLAKES; i++) {
      seeds[i * 3] = (Math.random() - 0.5) * SNOW_BOX;
      seeds[i * 3 + 1] = Math.random() * SNOW_HEIGHT;
      seeds[i * 3 + 2] = (Math.random() - 0.5) * SNOW_BOX;
      pos.set([seeds[i * 3]!, seeds[i * 3 + 1]!, seeds[i * 3 + 2]!], i * 3);
      // Mostly small flakes, a few big ones.
      sizes[i] = 0.45 + 1.1 * Math.random() ** 2.5;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geometry.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
    const map = flakeTexture();
    const material = new THREE.PointsMaterial({
      color: "#ffffff",
      map,
      size: 1.1,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: false,
    });
    material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nattribute float aSize;")
        .replace("gl_PointSize = size;", "gl_PointSize = size * aSize;")
        // A flake drifting past the lens would otherwise grow into a white disc over the view:
        // none is drawn larger than 1.5% of the picture's height.
        .replace("#include <logdepthbuf_vertex>", "gl_PointSize = min(gl_PointSize, scale * 0.03);\n#include <logdepthbuf_vertex>");
    };
    material.customProgramCacheKey = () => "snowflake-capped";
    return { geometry, material, seeds, map };
  }, []);
  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
      map.dispose();
    },
    [geometry, material, map],
  );
  const t = useRef(0);

  useFrame(({ camera }, dt) => {
    const g = group.current;
    const a = amount.current ?? 0;
    if (!g) return;
    g.visible = a > 0.02;
    if (!g.visible) return;
    t.current += Math.min(dt, 0.05);
    const time = t.current;
    const { x: cx, y: cy, z: cz } = camera.position;
    g.position.set(cx, cy, cz);
    const pos = geometry.attributes.position as THREE.BufferAttribute;
    const arr = pos.array as Float32Array;
    const n = Math.floor(FLAKES * a);
    for (let i = 0; i < n; i++) {
      // Each flake falls at about 2 m/s and sways on its own phase.
      const wx = seeds[i * 3]! + Math.sin(time * 0.7 + i) * 1.5;
      const wy = seeds[i * 3 + 1]! - time * (1.6 + (i % 7) * 0.12);
      const wz = seeds[i * 3 + 2]! + Math.cos(time * 0.5 + i * 1.3) * 1.5;
      // Where it is in the world, taken from the camera: wrapped, so the box is always full.
      arr[i * 3] = wrapAround(wx - cx, SNOW_BOX);
      arr[i * 3 + 1] = wrapAround(wy - cy, SNOW_HEIGHT);
      arr[i * 3 + 2] = wrapAround(wz - cz, SNOW_BOX);
    }
    pos.needsUpdate = true;
    geometry.setDrawRange(0, n);
    material.opacity = 0.55 + 0.35 * a;
  });

  return (
    <group ref={group}>
      <points geometry={geometry} material={material} frustumCulled={false} />
    </group>
  );
}

export function Environment() {
  const { scene } = useThree();
  const sky = useRef<SkyImpl>(null);
  const stars = useRef<THREE.Points>(null);
  const starsGroup = useRef<THREE.Group>(null);
  const light = useRef<THREE.DirectionalLight>(null);
  const hemi = useRef<THREE.HemisphereLight>(null);
  const flood = useRef<THREE.SpotLight>(null);
  // The lights hang off the terminal roof and shine out over the stands. The target is
  // not in the scene graph, so its world matrix is set here once.
  const floodTarget = useMemo(() => {
    const target = new THREE.Object3D();
    target.position.set(0, 0, -370);
    target.updateMatrixWorld();
    return target;
  }, []);
  const dome = useRef<THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>>(null);
  const rain = useRef(0);
  const snow = useRef(0);
  /** Snow lying on grass and pavement; the runway's own cover comes from the sim. */
  const cover = useRef({ ground: -1, wet: -1, simTime: 0 });
  const blend = useRef({ cloud: -1, far: 60000, flash: 0, beacon: 0, murk: 0 });
  const tmp = useMemo(() => ({ dir: new THREE.Vector3(), fog: new THREE.Color(), c: new THREE.Color() }), []);
  const low = useGraphics((s) => effectiveQuality(s) === "low");
  const clouds = useRef<THREE.Mesh>(null);
  const moon = useRef<THREE.Sprite>(null);
  const cloudMat = useMemo(() => cloudMaterial(low), [low]);
  const moonMat = useMemo(
    () => new THREE.SpriteMaterial({ map: moonTexture(), transparent: true, depthWrite: false, fog: false, opacity: 0 }),
    [],
  );
  useEffect(() => () => cloudMat.dispose(), [cloudMat]);
  useEffect(
    () => () => {
      moonMat.map?.dispose();
      moonMat.dispose();
    },
    [moonMat],
  );
  // Stars sit behind the clouds, in front of the night veil.
  useEffect(() => {
    if (stars.current) stars.current.renderOrder = -0.8;
  }, []);

  useFrame(({ camera }, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    const snap = useGame.getState().snapshot;
    const minutes = snap?.clockMinutes ?? 360;
    const kind = snap?.weather.kind ?? "CLEAR";
    const b = blend.current;

    // Weather blends in over a few seconds (instantly on first frame).
    const k = b.cloud < 0 ? 1 : 1 - Math.exp(-dt * 0.6);
    if (b.cloud < 0) b.cloud = 0;
    b.cloud += (CLOUD[kind] - b.cloud) * k;
    rain.current += (RAIN[kind] - rain.current) * k;
    snow.current += ((kind === "SNOW" ? 1 : 0) - snow.current) * k;
    b.murk += (MURK[kind] - b.murk) * k;

    // Lying snow builds and melts at the sim's rates.
    const c = cover.current;
    const simTime = snap?.time ?? 0;
    if (c.ground < 0) c.ground = snap?.runwaySnow ?? 0;
    // Rain wets the pavement in a couple of minutes, harder rain faster; it dries slowly.
    if (c.wet < 0) c.wet = RAIN[kind] > 0 ? 1 : 0;
    const simDt = Math.max(0, Math.min(5, simTime - c.simTime));
    c.simTime = simTime;
    c.ground = THREE.MathUtils.clamp(
      c.ground + (kind === "SNOW" ? simDt / SNOW_BUILDUP : -simDt / SNOW_MELT),
      0,
      1,
    );
    c.wet = THREE.MathUtils.clamp(
      c.wet + (RAIN[kind] > 0 ? (simDt * (0.5 + RAIN[kind])) / SOAK : -simDt / DRY),
      0,
      1,
    );
    applyGround(Math.min(1, c.ground * 1.4), Math.min(1, (snap?.runwaySnow ?? 0) * 1.4), c.wet);
    sceneLight.wet = c.wet;
    b.far += (fogFar(kind, snap?.weather.visibility ?? 10000) - b.far) * k;

    // Sun path: rises in the east, crosses the south, sets in the west.
    // Development: window.__envHour = 21 previews another time of day.
    const override = process.env.NODE_ENV !== "production" ? (window as { __envHour?: number }).__envHour : undefined;
    const hour = override ?? (minutes / 60) % 24;
    const theta = (Math.PI * (hour - SUNRISE)) / (SUNSET - SUNRISE);
    const sinE = Math.sin(theta) * Math.sin(MAX_ELEVATION);
    const cosE = Math.sqrt(1 - sinE * sinE);
    tmp.dir.set(Math.cos(theta) * cosE, sinE, Math.sin(theta) * cosE).normalize();
    const day = smooth(-0.1, 0.12, sinE); // 0 night … 1 day, twilight in between
    const night = 1 - day;

    // Lightning in thunderstorms.
    if (kind === "STORM" && Math.random() < dt * 0.25) {
      b.flash = 1;
      sound.thunder();
    }
    b.flash = Math.max(0, b.flash - dt * 5);

    if (sky.current) {
      const u = sky.current.material.uniforms;
      (u.sunPosition!.value as THREE.Vector3).copy(tmp.dir);
      u.turbidity!.value = 2.5 + 13 * b.cloud;
      u.rayleigh!.value = 1.7 + 1.5 * (1 - Math.abs(sinE));
    }

    // Sun by day, moon by night: one shadow-casting light.
    const l = light.current;
    if (l) {
      const sunI = 2.6 * smooth(-0.02, 0.22, sinE) * (1 - 0.8 * b.cloud);
      const moonI = 0.3 * smooth(0.02, -0.15, sinE) * (1 - 0.85 * b.cloud);
      if (sunI >= moonI) {
        l.position.copy(tmp.dir).multiplyScalar(5000);
        l.color.copy(C.sunLow).lerp(C.sunHigh, smooth(0, 0.35, sinE));
        l.intensity = sunI;
      } else {
        l.position.set(-tmp.dir.x, Math.abs(sinE) + 0.4, -tmp.dir.z).normalize().multiplyScalar(5000);
        l.color.copy(C.moon);
        l.intensity = moonI;
      }
    }

    const h = hemi.current;
    if (h) {
      h.color.copy(C.skyNight).lerp(C.skyDay, day).lerp(C.flash, b.flash);
      h.groundColor.copy(C.groundNight).lerp(C.groundDay, day);
      h.intensity = (0.18 + 0.75 * day) * (1 - 0.15 * b.cloud) + 2.5 * b.flash;
    }
    if (flood.current) flood.current.intensity = 1.6 * night;

    // Fog and the overcast dome share one colour.
    tmp.fog.copy(C.fogClear).lerp(C.fogOvercast, b.cloud).lerp(C.fogNight, night).lerp(C.flash, b.flash * 0.5);
    const fog = scene.fog as THREE.Fog | null;
    if (fog) {
      fog.color.copy(tmp.fog);
      fog.far = b.far;
      fog.near = kind === "FOG" ? 10 : b.far * 0.12;
    }
    if (scene.background instanceof THREE.Color) scene.background.copy(tmp.fog);
    const d = dome.current;
    if (d) {
      d.position.copy(camera.position);
      d.material.color.copy(tmp.fog);
      d.material.opacity = Math.min(1, Math.max(b.cloud * 1.05, night * 0.92));
      d.visible = d.material.opacity > 0.01;
    }

    // Clouds: a few fair-weather ones on clear days, a textured deck when overcast.
    const sunColor = tmp.c.copy(C.sunLow).lerp(C.sunHigh, smooth(0, 0.35, sinE));
    const cu = cloudMat.uniforms;
    cu.uTime.value += dt;
    cu.uCover.value = 0.22 + 0.78 * b.cloud;
    // Low visibility hides the cloud base altogether.
    cu.uAlpha.value = smooth(1500, 7000, b.far);
    cu.uFlash.value = b.flash;
    cu.uLit.value.copy(sunColor).lerp(C.fogOvercast, 0.45 * b.cloud).lerp(C.cloudLitNight, night);
    cu.uShade.value.copy(C.cloudShade).lerp(C.cloudShadeHeavy, b.cloud * b.cloud).lerp(C.cloudShadeNight, night);
    // The daytime sky is far brighter than white, so sunlit cloud has to be too.
    const gain = 1 + 1.1 * smooth(0, 0.35, sinE) * (1 - 0.6 * b.cloud);
    cu.uLit.value.multiplyScalar(gain);
    cu.uShade.value.multiplyScalar(gain);
    cu.uHaze.value.copy(tmp.fog);
    cu.uBlueAmount.value = 0.8 * smooth(0.05, 0.4, sinE) * (1 - b.cloud);
    cu.uGlow.value.copy(C.black).lerp(sunColor, 0.35 * day * (1 - b.cloud));
    if (l) cu.uSun.value.copy(l.position).normalize();
    if (clouds.current) clouds.current.position.copy(camera.position);

    const m = moon.current;
    if (m && l) {
      moonMat.opacity = smooth(0.02, -0.15, sinE) * (1 - smooth(0.2, 0.7, b.cloud));
      m.visible = moonMat.opacity > 0.01;
      // Kept lower than the light it stands for, where the usual views can see it.
      if (m.visible) m.position.set(-tmp.dir.x, 0.22 + 0.2 * Math.abs(sinE), -tmp.dir.z).normalize().multiplyScalar(50000).add(camera.position);
    }

    if (starsGroup.current) {
      starsGroup.current.position.copy(camera.position);
      starsGroup.current.visible = night > 0.6 && b.cloud < 0.4;
    }

    // Lamps: their plain colour by day, well past white (so they bloom) at night or in murk.
    const lampLevel = 0.9 + 2.6 * Math.max(night, b.murk);
    setLampLevel(sceneLight.hdr ? lampLevel : Math.min(lampLevel, 1.4));
    sceneLight.night = night;
    sceneLight.flash = b.flash;
    sceneLight.murk = b.murk;

    terminalGlass.emissiveIntensity = 0.9 * night;
    towerGlass.emissiveIntensity = 0.25 * night;
    // Beacon: two short red flashes a second.
    b.beacon = (b.beacon + dt) % 1;
    NAV_LIGHTS.beacon.opacity = b.beacon < 0.08 || (b.beacon > 0.5 && b.beacon < 0.58) ? 1 : 0;
  });

  return (
    <>
      <color attach="background" args={["#b9cad6"]} />
      <fog attach="fog" args={["#c4d1d8", 9000, 60000]} />
      <Sky ref={sky} distance={80000} turbidity={6} rayleigh={1.2} mieCoefficient={0.004} mieDirectionalG={0.85} />
      {/* Overcast / night veil between the sky shader and the scene. */}
      <mesh ref={dome} renderOrder={-1}>
        <sphereGeometry args={[60000, 32, 16]} />
        <meshBasicMaterial side={THREE.BackSide} transparent depthWrite={false} fog={false} />
      </mesh>
      <group ref={starsGroup}>
        <Stars ref={stars} radius={2000} depth={400} count={3000} factor={60} saturation={0} fade />
      </group>
      <sprite ref={moon} material={moonMat} scale={[7000, 7000, 1]} renderOrder={-0.7} />
      <mesh ref={clouds} material={cloudMat} renderOrder={-0.5} frustumCulled={false}>
        <sphereGeometry args={[55000, 32, 16]} />
      </mesh>
      <hemisphereLight ref={hemi} args={["#dfe9f2", "#59603f", 0.9]} />
      <directionalLight
        ref={light}
        intensity={2.6}
        color="#fff3e0"
        castShadow
        shadow-mapSize={[4096, 4096]}
        shadow-camera-left={-1700}
        shadow-camera-right={1700}
        shadow-camera-top={1100}
        shadow-camera-bottom={-1100}
        shadow-camera-near={100}
        shadow-camera-far={9000}
        shadow-bias={-0.0004}
        shadow-normalBias={0.6}
      />
      {/* Apron floodlights, on after dusk. */}
      <spotLight
        ref={flood}
        position={[0, 170, -470]}
        angle={1.25}
        penumbra={0.6}
        decay={0}
        intensity={0}
        color="#ffe2b0"
        target={floodTarget}
      />
      <Rain amount={rain} />
      <Snow amount={snow} />
    </>
  );
}
