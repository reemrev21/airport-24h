"use client";
/**
 * Airfield furniture: taxiway and distance-remaining signs, PAPI, windsocks,
 * the ILS antennas and the surveillance radar. Layout and rules live in
 * client/airfield; this draws them in a handful of draw calls.
 */
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { Boxes, type BoxItem } from "./Boxes";
import { GLOW_TEXTURE, LAMPS, NAV_LIGHTS, sceneLight } from "./materials";
import {
  GLIDE_SLOPES,
  LOCALIZERS,
  PAPI_HEIGHT,
  RADAR,
  SIGNS,
  WINDSOCKS,
  papiElevation,
  papiUnits,
  PAPI_ANGLES,
  windsockPose,
  type Sign,
  type SignPart,
} from "@/client/airfield";
import { useGame } from "@/client/store";

const METAL = "#c9ccce";
const SHELTER = "#dedbd2";

// ---------------------------------------------------------------- signs

/** Atlas pixels per panel height. */
const SIGN_PX = 128;
/** Panel thickness and the height of the legs under it, m. */
const SIGN_DEPTH = 0.35;
const SIGN_LEG = 0.55;
const SIGN_FONT = `bold ${Math.round(SIGN_PX * 0.72)}px "Helvetica Neue", Arial, sans-serif`;

const SIGN_COLOURS: Record<SignPart["kind"], { bg: string; fg: string; frame?: string }> = {
  mandatory: { bg: "#c4161c", fg: "#ffffff", frame: "#111111" },
  location: { bg: "#141414", fg: "#f5c400", frame: "#f5c400" },
  direction: { bg: "#f5c400", fg: "#141414" },
  distance: { bg: "#141414", fg: "#ffffff" },
};

const ARROWS = new Set(["↖", "↗"]);
const ARROW_PX = SIGN_PX * 0.62;

/** Width in atlas pixels of one panel of a sign face. */
function partWidth(g: CanvasRenderingContext2D, part: SignPart): number {
  let w = 0;
  for (const ch of part.text) w += ARROWS.has(ch) ? ARROW_PX : g.measureText(ch).width;
  return Math.max(SIGN_PX * 0.8, w + SIGN_PX * 0.5);
}

function faceWidth(g: CanvasRenderingContext2D, parts: SignPart[]): number {
  return parts.reduce((w, p) => w + partWidth(g, p), 0);
}

/** A 45° arrow drawn as a path, so it never depends on a font having the glyph. */
function drawArrow(g: CanvasRenderingContext2D, x: number, mid: number, left: boolean): void {
  const s = ARROW_PX * 0.8;
  g.save();
  g.translate(x + ARROW_PX / 2, mid);
  g.rotate(left ? -Math.PI / 4 : Math.PI / 4);
  g.beginPath();
  g.moveTo(0, -s / 2);
  g.lineTo(s * 0.36, -s * 0.08);
  g.lineTo(s * 0.1, -s * 0.08);
  g.lineTo(s * 0.1, s / 2);
  g.lineTo(-s * 0.1, s / 2);
  g.lineTo(-s * 0.1, -s * 0.08);
  g.lineTo(-s * 0.36, -s * 0.08);
  g.closePath();
  g.fill();
  g.restore();
}

function drawFace(g: CanvasRenderingContext2D, parts: SignPart[], x0: number, y0: number): void {
  let x = x0;
  const mid = y0 + SIGN_PX / 2;
  for (const part of parts) {
    const w = partWidth(g, part);
    const c = SIGN_COLOURS[part.kind];
    g.fillStyle = c.bg;
    g.fillRect(x, y0, w, SIGN_PX);
    if (c.frame) {
      g.strokeStyle = c.frame;
      g.lineWidth = SIGN_PX * 0.05;
      g.strokeRect(x + SIGN_PX * 0.06, y0 + SIGN_PX * 0.06, w - SIGN_PX * 0.12, SIGN_PX * 0.88);
    }
    g.fillStyle = c.fg;
    let tw = 0;
    for (const ch of part.text) tw += ARROWS.has(ch) ? ARROW_PX : g.measureText(ch).width;
    let cx = x + (w - tw) / 2;
    for (const ch of part.text) {
      if (ARROWS.has(ch)) {
        drawArrow(g, cx, mid, ch === "↖");
        cx += ARROW_PX;
      } else {
        g.fillText(ch, cx, mid + SIGN_PX * 0.04);
        cx += g.measureText(ch).width;
      }
    }
    x += w;
  }
}

/** Where the sign's faces sit, in metres and three.js space. */
function signFrame(sign: Sign, widthM: number) {
  const f = new THREE.Vector3(sign.face[0], 0, -sign.face[1]);
  // The reader faces −f; their right hand is f × up turned around: (fz, 0, −fx).
  const right = new THREE.Vector3(f.z, 0, -f.x);
  const centre = new THREE.Vector3(sign.x, SIGN_LEG + sign.height / 2, -sign.y);
  return { f, right, centre, rot: Math.atan2(f.x, f.z), w: widthM };
}

/**
 * All sign faces in one canvas atlas and one geometry, the panels and legs
 * as instanced boxes.
 */
function buildSigns() {
  const g = document.createElement("canvas").getContext("2d")!;
  g.font = SIGN_FONT;
  const faces = SIGNS.map((s) => ({ front: faceWidth(g, s.front), back: s.back.length ? faceWidth(g, s.back) : 0 }));

  // Shelf-pack every face into a 2048-wide atlas.
  const ATLAS_W = 2048;
  const slots: Array<{ sign: number; back: boolean; x: number; y: number; w: number }> = [];
  let x = 0;
  let y = 0;
  SIGNS.forEach((s, i) => {
    for (const back of [false, true]) {
      const w = Math.ceil(back ? faces[i]!.back : faces[i]!.front);
      if (!w) continue;
      if (x + w > ATLAS_W) {
        x = 0;
        y += SIGN_PX + 4;
      }
      slots.push({ sign: i, back, x, y, w });
      x += w + 4;
    }
  });
  const canvas = document.createElement("canvas");
  canvas.width = ATLAS_W;
  canvas.height = THREE.MathUtils.ceilPowerOfTwo(y + SIGN_PX);
  const ctx = canvas.getContext("2d")!;
  ctx.font = SIGN_FONT;
  ctx.textBaseline = "middle";
  for (const s of slots) drawFace(ctx, s.back ? SIGNS[s.sign]!.back : SIGNS[s.sign]!.front, s.x, s.y);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;

  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const panels: BoxItem[] = [];
  const legs: BoxItem[] = [];
  SIGNS.forEach((sign, i) => {
    const m = sign.height / SIGN_PX;
    const fr = signFrame(sign, Math.max(faces[i]!.front, faces[i]!.back) * m);
    panels.push({ p: fr.centre.toArray(), s: [fr.w + 0.12, sign.height + 0.12, SIGN_DEPTH], r: fr.rot });
    for (const side of [-1, 1]) {
      const leg = fr.centre.clone().addScaledVector(fr.right, side * (fr.w / 2 - 0.25));
      legs.push({ p: [leg.x, SIGN_LEG / 2, leg.z], s: [0.1, SIGN_LEG, 0.1] });
    }
  });
  for (const s of slots) {
    const sign = SIGNS[s.sign]!;
    const fr = signFrame(sign, (s.w * sign.height) / SIGN_PX);
    const normal = s.back ? fr.f.clone().negate() : fr.f;
    const right = s.back ? fr.right.clone().negate() : fr.right;
    const c = fr.centre.clone().addScaledVector(normal, SIGN_DEPTH / 2 + 0.01);
    const base = pos.length / 3;
    for (const [sx, sy] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ] as const) {
      const p = c
        .clone()
        .addScaledVector(right, (sx * fr.w) / 2)
        .add(new THREE.Vector3(0, (sy * sign.height) / 2, 0));
      pos.push(p.x, p.y, p.z);
      nor.push(normal.x, normal.y, normal.z);
      const u = (s.x + (sx < 0 ? 0 : s.w)) / canvas.width;
      const v = 1 - (s.y + (sy < 0 ? SIGN_PX : 0)) / canvas.height;
      uv.push(u, v);
    }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(idx);
  // Signs are lit from inside: the face glows with its own colours after dark.
  const material = new THREE.MeshStandardMaterial({
    map: texture,
    emissiveMap: texture,
    emissive: "#ffffff",
    emissiveIntensity: 0,
    roughness: 0.6,
  });
  return { geometry, material, texture, panels, legs };
}

function Signs() {
  const signs = useMemo(() => buildSigns(), []);
  useEffect(
    () => () => {
      signs.geometry.dispose();
      signs.material.dispose();
      signs.texture.dispose();
    },
    [signs],
  );
  useFrame(() => {
    signs.material.emissiveIntensity = 0.08 + 0.75 * Math.max(sceneLight.night, sceneLight.murk * 0.6);
  });
  return (
    <group>
      <mesh geometry={signs.geometry} material={signs.material} />
      <Boxes items={signs.panels} color="#222426" />
      <Boxes items={signs.legs} color="#e8e8e4" shape="cylinder" />
    </group>
  );
}

// ---------------------------------------------------------------- PAPI

const PAPI_WHITE = new THREE.Color("#fff4e0");
// Pure red, so bright HDR red doesn't tone-map toward orange.
const PAPI_RED = new THREE.Color(1, 0.02, 0.008);
const PAPI_OFF = new THREE.Color("#000000");

function Papi() {
  const units = useMemo(() => [...papiUnits("09"), ...papiUnits("27")], []);
  const housings = useMemo<BoxItem[]>(
    () => units.map((u) => ({ p: [u.x, PAPI_HEIGHT, -u.y], s: [1.3, 0.8, 1.6] })),
    [units],
  );
  const lens = useRef<THREE.InstancedMesh>(null);
  const glow = useMemo(() => {
    const geometry = new THREE.BufferGeometry();
    const p = units.flatMap((u) => [u.x + u.face[0] * 0.7, PAPI_HEIGHT, -u.y]);
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(new Float32Array(p.length), 3));
    const material = new THREE.PointsMaterial({
      size: 16,
      map: GLOW_TEXTURE,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    return new THREE.Points(geometry, material);
  }, [units]);

  useEffect(() => {
    const mesh = lens.current;
    if (!mesh) return;
    const m = new THREE.Matrix4();
    units.forEach((u, i) => {
      mesh.setMatrixAt(i, m.makeTranslation(u.x + u.face[0] * 0.67, PAPI_HEIGHT, -u.y));
      mesh.setColorAt(i, PAPI_OFF);
    });
    mesh.instanceMatrix.needsUpdate = true;
    return () => {
      glow.geometry.dispose();
      (glow.material as THREE.Material).dispose();
    };
  }, [units, glow]);

  const col = useMemo(() => new THREE.Color(), []);
  useFrame(({ camera }) => {
    const mesh = lens.current;
    if (!mesh) return;
    // Follow the airfield lighting's brightness, with PAPI a touch brighter by day.
    const level = Math.max(1.2, LAMPS.runway.material.color.r * 1.3);
    const halo = 0.25 + 0.75 * Math.max(sceneLight.night, sceneLight.murk);
    const colours = glow.geometry.getAttribute("color") as THREE.BufferAttribute;
    units.forEach((u, i) => {
      // Units come in bars of four, outer first; each shows white above its own setting.
      const e = papiElevation(u, camera.position.x, -camera.position.z, camera.position.y);
      const white = e !== null && e >= PAPI_ANGLES[i % 4]!;
      if (e === null) col.copy(PAPI_OFF);
      else col.copy(white ? PAPI_WHITE : PAPI_RED).multiplyScalar(level);
      mesh.setColorAt(i, col);
      // Red reads dimmer than white for the same energy; its halo is boosted to match.
      col.multiplyScalar((halo / level) * (white ? 1 : 1.8));
      colours.setXYZ(i, col.r, col.g, col.b);
    });
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    colours.needsUpdate = true;
  });

  return (
    <group>
      <Boxes items={housings} color="#5b5f63" />
      <instancedMesh ref={lens} args={[undefined, undefined, units.length]}>
        <boxGeometry args={[0.08, 0.36, 1.3]} />
        <meshBasicMaterial color="#ffffff" />
      </instancedMesh>
      <primitive object={glow} />
    </group>
  );
}

// ---------------------------------------------------------------- windsocks

const SOCK_POLE = 6.5;
const SOCK_LENGTH = 3.8;

function sockGeometry() {
  // Wide mouth at the origin, tapering along +x.
  const g = new THREE.CylinderGeometry(0.22, 0.45, SOCK_LENGTH, 16, 1, true);
  g.rotateZ(-Math.PI / 2);
  g.translate(SOCK_LENGTH / 2, 0, 0);
  return g;
}

function stripeTexture() {
  const bands = [
    [242, 106, 27],
    [245, 245, 240],
    [242, 106, 27],
    [245, 245, 240],
    [242, 106, 27],
  ];
  const data = new Uint8Array(bands.flatMap(([r, g, b]) => [r!, g!, b!, 255]));
  const t = new THREE.DataTexture(data, 1, bands.length);
  t.magFilter = THREE.NearestFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

function Windsocks() {
  const { geometry, material } = useMemo(
    () => ({
      geometry: sockGeometry(),
      material: new THREE.MeshStandardMaterial({ map: stripeTexture(), side: THREE.DoubleSide, roughness: 0.9 }),
    }),
    [],
  );
  const socks = useRef<Array<THREE.Object3D | null>>([]);
  // Current attitude, eased toward the wind so weather changes swing the sock round.
  const pose = useRef<{ heading: number; droop: number } | null>(null);
  useEffect(
    () => () => {
      geometry.dispose();
      material.map?.dispose();
      material.dispose();
    },
    [geometry, material],
  );

  const poles = useMemo<BoxItem[]>(
    () => WINDSOCKS.map(([x, y]) => ({ p: [x, SOCK_POLE / 2, -y], s: [0.16, SOCK_POLE, 0.16] })),
    [],
  );
  const tops = useMemo<BoxItem[]>(
    () => WINDSOCKS.map(([x, y]) => ({ p: [x, SOCK_POLE + 0.35, -y], s: [0.25, 0.25, 0.25] })),
    [],
  );

  useFrame(({ clock }, delta) => {
    const weather = useGame.getState().snapshot?.weather;
    if (!weather) return;
    const target = windsockPose(weather.windFrom, weather.windSpeed);
    const p = (pose.current ??= { ...target });
    const k = 1 - Math.exp(-Math.min(delta, 0.1) * 1.5);
    // Turn the short way round.
    const turn = Math.atan2(Math.sin(target.heading - p.heading), Math.cos(target.heading - p.heading));
    p.heading += turn * k;
    p.droop += (target.droop - p.droop) * k;
    const t = clock.elapsedTime;
    const gust = Math.min(1, weather.windSpeed / 10);
    socks.current.forEach((sock, i) => {
      if (!sock) return;
      sock.rotation.set(0, p.heading + Math.sin(t * 2.3 + i * 1.7) * 0.07 * gust, -p.droop + Math.sin(t * 3.1 + i) * 0.05 * gust);
    });
  });

  return (
    <group>
      <Boxes items={poles} color="#e8e8e4" shape="cylinder" />
      <Boxes items={tops} material={NAV_LIGHTS.obstruction} />
      {WINDSOCKS.map(([x, y], i) => (
        <group key={i} position={[x, SOCK_POLE, -y]}>
          {/* Hoop at the mouth */}
          <mesh rotation={[0, 0, Math.PI / 2]}>
            <torusGeometry args={[0.45, 0.03, 6, 16]} />
            <meshStandardMaterial color="#7a7d80" />
          </mesh>
          <group
            ref={(o) => {
              socks.current[i] = o;
            }}
          >
            <mesh geometry={geometry} material={material} castShadow />
          </group>
        </group>
      ))}
    </group>
  );
}

// ---------------------------------------------------------------- navaids

function Navaids() {
  const { masts, bars, shelters, gsBands, gsAntennas, lights } = useMemo(() => {
    const masts: BoxItem[] = [];
    const bars: BoxItem[] = [];
    const shelters: BoxItem[] = [];
    const gsBands: BoxItem[] = [];
    const gsAntennas: BoxItem[] = [];
    const lights: BoxItem[] = [];
    // Localizer: a row of log-periodic antennas across the extended centreline.
    for (const { x } of LOCALIZERS) {
      const out = Math.sign(x);
      for (let y = -24; y <= 24; y += 4) {
        masts.push({ p: [x, 1.4, -y], s: [0.12, 2.8, 0.12] });
        bars.push({ p: [x - out * 0.6, 2.6, -y], s: [1.8, 0.1, 0.1] });
        bars.push({ p: [x - out * 0.6, 2.0, -y], s: [1.4, 0.08, 0.08] });
      }
      // Ground frame along the array.
      bars.push({ p: [x, 0.9, 0], s: [0.15, 0.15, 50] });
      shelters.push({ p: [x + out * 10, 1.5, 40], s: [5, 3, 3.5] });
    }
    // Glide slope: a red-and-white mast with its antennas facing the runway.
    for (const [x, y] of GLIDE_SLOPES) {
      for (let i = 0; i < 5; i++) {
        gsBands.push({ p: [x, 1.6 + i * 3.2, -y], s: [0.6, 3.2, 0.6], c: i % 2 ? "#f1f1ec" : "#cf3a2c" });
      }
      for (const h of [5, 9, 13]) gsAntennas.push({ p: [x, h, -(y + 0.55)], s: [1.6, 1, 0.3] });
      shelters.push({ p: [x + 8, 1.5, -(y - 6)], s: [4, 3, 3] });
      lights.push({ p: [x, 16.25, -y], s: [0.3, 0.3, 0.3] });
    }
    return { masts, bars, shelters, gsBands, gsAntennas, lights };
  }, []);
  return (
    <group>
      <Boxes items={masts} color={METAL} />
      <Boxes items={bars} color={METAL} />
      <Boxes items={shelters} color={SHELTER} castShadow />
      <Boxes items={gsBands} color="#ffffff" castShadow />
      <Boxes items={gsAntennas} color="#e6e6e1" />
      <Boxes items={lights} material={NAV_LIGHTS.obstruction} />
    </group>
  );
}

/** Surveillance radar on its tower; the antenna turns with sim time. */
function Radar() {
  const head = useRef<THREE.Group>(null);
  useFrame((_, delta) => {
    const snap = useGame.getState().snapshot;
    if (!head.current || !snap || snap.paused) return;
    // Capped so fast-forward doesn't turn it into a strobe.
    const dt = Math.min(delta, 0.1) * Math.min(snap.timeScale, 4);
    head.current.rotation.y -= dt * ((RADAR.rpm * Math.PI * 2) / 60);
  });
  const { x, y, height } = RADAR;
  return (
    <group position={[x, 0, -y]}>
      {/* Lattice tower: four legs, bracing rings and a platform */}
      <Boxes
        items={[
          ...[-1, 1].flatMap((a) => [-1, 1].map((b): BoxItem => ({ p: [a * 2, height / 2, b * 2], s: [0.35, height, 0.35] }))),
          ...[0.25, 0.5, 0.75].map((f): BoxItem => ({ p: [0, height * f, 0], s: [4.4, 0.3, 4.4] })),
          { p: [0, height, 0], s: [6, 0.5, 6] },
        ]}
        color={METAL}
        castShadow
      />
      <mesh position={[0, height + 0.9, 0]} castShadow>
        <cylinderGeometry args={[0.7, 0.9, 1.4, 12]} />
        <meshStandardMaterial color="#9aa0a4" metalness={0.4} roughness={0.5} />
      </mesh>
      <group ref={head} position={[0, height + 1.6, 0]}>
        {/* Reflector: a wide, gently curved panel tilted up, with the feed horn on an arm */}
        <mesh position={[0, 1.6, 7.5]} rotation={[0, Math.PI, 0]} castShadow>
          <cylinderGeometry args={[7, 7, 2.8, 12, 1, true, -0.4, 0.8]} />
          <meshStandardMaterial color="#eeeeea" side={THREE.DoubleSide} metalness={0.3} roughness={0.4} />
        </mesh>
        <mesh position={[0, 0.9, 2.2]} rotation={[-0.4, 0, 0]}>
          <boxGeometry args={[0.25, 0.25, 4]} />
          <meshStandardMaterial color="#9aa0a4" />
        </mesh>
        <mesh position={[0, 0.2, 0]}>
          <boxGeometry args={[2, 0.4, 1.2]} />
          <meshStandardMaterial color="#9aa0a4" />
        </mesh>
      </group>
      <mesh position={[2.8, height + 0.6, 2.8]} material={NAV_LIGHTS.obstruction}>
        <boxGeometry args={[0.3, 0.3, 0.3]} />
      </mesh>
    </group>
  );
}

export function AirfieldDetails() {
  return (
    <group>
      <Signs />
      <Papi />
      <Windsocks />
      <Navaids />
      <Radar />
    </group>
  );
}
