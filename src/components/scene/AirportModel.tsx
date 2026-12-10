"use client";
/**
 * Procedural stand-in for the Blender airport (Phase 2 replaces this with GLB
 * assets). Everything is built from the same layout data the simulation uses,
 * so what you see is exactly where aircraft move.
 */
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { GATES, RUNWAY, buildAirportGraph, drawableEdges } from "@/sim/airport";
import { Rng } from "@/sim/rng";

const ASPHALT = "#34373a";
const TAXI_ASPHALT = "#3e4144";
const CONCRETE = "#a3a39c";
const MARK_WHITE = "#f1f1ec";
const MARK_YELLOW = "#e8b923";

/** Flat box lying on the ground in sim coordinates. */
function Flat({
  x,
  y,
  w,
  d,
  h = 0.2,
  rot = 0,
  color,
  elevation = 0,
}: {
  x: number;
  y: number;
  w: number;
  d: number;
  h?: number;
  rot?: number;
  color: string;
  elevation?: number;
}) {
  return (
    <mesh position={[x, elevation + h / 2, -y]} rotation={[0, rot, 0]} receiveShadow>
      <boxGeometry args={[w, h, d]} />
      <meshStandardMaterial color={color} roughness={0.95} />
    </mesh>
  );
}

/** Many identical boxes in one draw call. Matrices in three.js space. */
function Boxes({
  items,
  color,
  emissive,
  castShadow = false,
}: {
  items: Array<{ p: [number, number, number]; s: [number, number, number]; r?: number; c?: string }>;
  color: string;
  emissive?: string;
  castShadow?: boolean;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const col = new THREE.Color();
    items.forEach((it, i) => {
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), it.r ?? 0);
      m.compose(new THREE.Vector3(...it.p), q, new THREE.Vector3(...it.s));
      mesh.setMatrixAt(i, m);
      if (it.c) mesh.setColorAt(i, col.set(it.c));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [items]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, items.length]} castShadow={castShadow} receiveShadow>
      <boxGeometry />
      <meshStandardMaterial
        color={items.some((i) => i.c) ? "#ffffff" : color}
        emissive={emissive ?? "#000000"}
        emissiveIntensity={emissive ? 1.5 : 0}
        roughness={0.8}
      />
    </instancedMesh>
  );
}

function RunwayNumber({ text, x, rot }: { text: string; x: number; rot: number }) {
  const texture = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 256;
    const g = c.getContext("2d")!;
    g.fillStyle = MARK_WHITE;
    g.font = "bold 200px B612, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(text, 128, 138);
    const t = new THREE.CanvasTexture(c);
    t.anisotropy = 8;
    return t;
  }, [text]);
  return (
    <mesh position={[x, 0.26, 0]} rotation={[-Math.PI / 2, 0, rot]}>
      <planeGeometry args={[34, 34]} />
      <meshStandardMaterial map={texture} transparent depthWrite={false} roughness={0.9} />
    </mesh>
  );
}

function Runway() {
  const marks = useMemo(() => {
    const out: Array<{ p: [number, number, number]; s: [number, number, number] }> = [];
    const y = 0.22;
    // Centreline.
    for (let x = RUNWAY.thresholdX + 120; x < RUNWAY.endX - 120; x += 60) out.push({ p: [x + 15, y, 0], s: [30, 0.05, 0.9] });
    // Edge lines.
    out.push({ p: [0, y, RUNWAY.width / 2 - 1], s: [RUNWAY.endX - RUNWAY.thresholdX, 0.05, 0.9] });
    out.push({ p: [0, y, -RUNWAY.width / 2 + 1], s: [RUNWAY.endX - RUNWAY.thresholdX, 0.05, 0.9] });
    for (const [end, dir] of [
      [RUNWAY.thresholdX, 1],
      [RUNWAY.endX, -1],
    ] as const) {
      // Threshold piano keys.
      for (let i = 0; i < 6; i++) {
        const z = 3 + i * 3.2;
        out.push({ p: [end + dir * 22, y, z], s: [30, 0.05, 1.8] });
        out.push({ p: [end + dir * 22, y, -z], s: [30, 0.05, 1.8] });
      }
      // Aiming point and touchdown zone.
      out.push({ p: [end + dir * 330, y, 8], s: [50, 0.05, 8] });
      out.push({ p: [end + dir * 330, y, -8], s: [50, 0.05, 8] });
      for (const d of [160, 480, 640]) {
        out.push({ p: [end + dir * d, y, 9], s: [22, 0.05, 1.8] });
        out.push({ p: [end + dir * d, y, -9], s: [22, 0.05, 1.8] });
      }
    }
    return out;
  }, []);

  const lights = useMemo(() => {
    const out: Array<{ p: [number, number, number]; s: [number, number, number]; c: string }> = [];
    for (let x = RUNWAY.thresholdX; x <= RUNWAY.endX; x += 60) {
      for (const z of [RUNWAY.width / 2 + 1.5, -RUNWAY.width / 2 - 1.5]) {
        out.push({ p: [x, 0.5, z], s: [0.8, 0.8, 0.8], c: "#fff6dc" });
      }
    }
    // Approach lighting: centre bars west of the threshold, crossbar at 300 m.
    for (let d = 60; d <= 900; d += 30) out.push({ p: [RUNWAY.thresholdX - d, 0.9, 0], s: [1, 1, 8], c: "#fff6dc" });
    out.push({ p: [RUNWAY.thresholdX - 300, 0.9, 0], s: [1, 1, 30], c: "#fff6dc" });
    for (let z = -20; z <= 20; z += 4) out.push({ p: [RUNWAY.thresholdX - 3, 0.5, z], s: [0.8, 0.8, 0.8], c: "#5dff8a" });
    for (let z = -20; z <= 20; z += 4) out.push({ p: [RUNWAY.endX + 3, 0.5, z], s: [0.8, 0.8, 0.8], c: "#ff4a4a" });
    return out;
  }, []);

  const length = RUNWAY.endX - RUNWAY.thresholdX;
  return (
    <group>
      <Flat x={0} y={0} w={length + 120} d={RUNWAY.width + 14} h={0.1} color="#5c6157" />
      <Flat x={0} y={0} w={length} d={RUNWAY.width} color={ASPHALT} />
      <Boxes items={marks} color={MARK_WHITE} />
      <Boxes items={lights} color="#fff6dc" emissive="#fff1c4" />
      <RunwayNumber text="09" x={RUNWAY.thresholdX + 75} rot={-Math.PI / 2} />
      <RunwayNumber text="27" x={RUNWAY.endX - 75} rot={Math.PI / 2} />
    </group>
  );
}

function Taxiways() {
  const graph = useMemo(() => buildAirportGraph(), []);
  const { pavement, centre, joints } = useMemo(() => {
    const pavement: Array<{ p: [number, number, number]; s: [number, number, number]; r: number }> = [];
    const centre: typeof pavement = [];
    for (const [[ax, ay], [bx, by]] of drawableEdges(graph)) {
      const len = Math.hypot(bx - ax, by - ay);
      const r = Math.atan2(by - ay, bx - ax);
      const mid: [number, number] = [(ax + bx) / 2, (ay + by) / 2];
      pavement.push({ p: [mid[0], 0.07, -mid[1]], s: [len, 0.14, 23], r });
      centre.push({ p: [mid[0], 0.2, -mid[1]], s: [len, 0.04, 0.6], r });
    }
    const joints = [...graph.nodes.values()].filter((n) => n.y !== 0);
    return { pavement, centre, joints };
  }, [graph]);

  const edgeLights = useMemo(() => {
    const out: Array<{ p: [number, number, number]; s: [number, number, number]; c: string }> = [];
    for (const [[ax, ay], [bx, by]] of drawableEdges(graph)) {
      const len = Math.hypot(bx - ax, by - ay);
      const nx = -(by - ay) / len;
      const ny = (bx - ax) / len;
      for (let d = 20; d < len - 10; d += 45) {
        const x = ax + ((bx - ax) * d) / len;
        const y = ay + ((by - ay) * d) / len;
        if (Math.abs(y) < 60) continue;
        out.push({ p: [x + nx * 13, 0.45, -(y + ny * 13)], s: [0.6, 0.6, 0.6], c: "#4f8cff" });
        out.push({ p: [x - nx * 13, 0.45, -(y - ny * 13)], s: [0.6, 0.6, 0.6], c: "#4f8cff" });
      }
    }
    return out;
  }, [graph]);

  // Hold-short bars across the taxiway at HS09.
  const hs = graph.node("HS09");
  const holdBars: Array<{ p: [number, number, number]; s: [number, number, number] }> = [-1.5, 1.5, 4.5, 7.5].map((o) => ({
    p: [hs.x, 0.22, -(hs.y + o)],
    s: [23, 0.05, 0.4],
  }));

  return (
    <group>
      <Boxes items={pavement} color={TAXI_ASPHALT} />
      {joints.map((n) => (
        <mesh key={n.id} position={[n.x, 0.075, -n.y]} receiveShadow>
          <cylinderGeometry args={[11.5, 11.5, 0.15, 24]} />
          <meshStandardMaterial color={TAXI_ASPHALT} roughness={0.95} />
        </mesh>
      ))}
      <Boxes items={centre} color={MARK_YELLOW} />
      <Boxes items={holdBars} color={MARK_YELLOW} />
      <Boxes items={edgeLights} color="#4f8cff" emissive="#3a6dff" />
    </group>
  );
}

function TerminalArea() {
  const gates = Object.entries(GATES);
  return (
    <group>
      {/* Apron */}
      <Flat x={0} y={355} w={1120} d={250} h={0.12} color={CONCRETE} />
      {/* Stand stop bars and lead-in lines */}
      {gates.map(([id, g]) => (
        <group key={id}>
          <Flat x={g.x} y={g.y + 44} w={8} d={0.8} h={0.05} elevation={0.12} color={MARK_YELLOW} />
          {/* Lead-in line from the taxilane to the stop bar */}
          <Flat x={g.x} y={(300 + g.y + 44) / 2} w={0.6} d={g.y + 44 - 300} h={0.05} elevation={0.12} color={MARK_YELLOW} />
        </group>
      ))}
      {/* Terminal: concrete base, glass curtain wall, overhanging roof */}
      <Flat x={0} y={520} w={980} d={80} h={6} color="#bdb8ad" />
      <mesh position={[0, 6 + 7, -518]} castShadow receiveShadow>
        <boxGeometry args={[960, 14, 76]} />
        <meshStandardMaterial color="#5f7d8f" metalness={0.6} roughness={0.15} />
      </mesh>
      <mesh position={[0, 21.5, -520]} castShadow>
        <boxGeometry args={[1010, 3, 96]} />
        <meshStandardMaterial color="#e4e1da" roughness={0.6} />
      </mesh>
      {/* Jet bridges */}
      {gates.map(([id, g]) => (
        <group key={`jb-${id}`}>
          <mesh position={[g.x - 10, 5.5, -(g.y + 62)]} castShadow>
            <boxGeometry args={[3.8, 3.6, 38]} />
            <meshStandardMaterial color="#d8d6d0" roughness={0.5} />
          </mesh>
          <mesh position={[g.x - 10, 2, -(g.y + 50)]}>
            <cylinderGeometry args={[0.4, 0.4, 4, 8]} />
            <meshStandardMaterial color="#555" />
          </mesh>
        </group>
      ))}
      {/* Landside road and car park */}
      <Flat x={0} y={600} w={1600} d={22} h={0.1} color="#45474a" />
      <Flat x={0} y={690} w={700} d={130} h={0.1} color="#57595b" />
      <CarPark />
    </group>
  );
}

function CarPark() {
  const cars = useMemo(() => {
    const rng = new Rng(4);
    const palette = ["#e9e9e9", "#1d1f22", "#8a8f96", "#a52a2a", "#2b4b7d", "#c9c3b5"];
    const out: Array<{ p: [number, number, number]; s: [number, number, number]; c: string }> = [];
    for (let row = 0; row < 6; row++) {
      for (let i = 0; i < 60; i++) {
        if (rng.next() < 0.3) continue;
        out.push({ p: [-330 + i * 11, 0.9, -(640 + row * 20)], s: [2, 1.5, 4.5], c: rng.pick(palette) });
      }
    }
    return out;
  }, []);
  return <Boxes items={cars} color="#ffffff" castShadow />;
}

function ControlTower() {
  const [x, y] = [650, 520];
  return (
    <group position={[x, 0, -y]}>
      <mesh position={[0, 3, 0]} castShadow receiveShadow>
        <boxGeometry args={[30, 6, 22]} />
        <meshStandardMaterial color="#bdb8ad" />
      </mesh>
      <mesh position={[0, 30, 0]} castShadow>
        <cylinderGeometry args={[4.5, 6, 54, 20]} />
        <meshStandardMaterial color="#dcd8cf" roughness={0.6} />
      </mesh>
      <mesh position={[0, 57, 0]} castShadow>
        <cylinderGeometry args={[9, 7, 2, 8]} />
        <meshStandardMaterial color="#dcd8cf" />
      </mesh>
      <mesh position={[0, 61.5, 0]}>
        <cylinderGeometry args={[10, 9, 7, 8]} />
        <meshStandardMaterial color="#29485a" metalness={0.7} roughness={0.1} />
      </mesh>
      <mesh position={[0, 66, 0]} castShadow>
        <cylinderGeometry args={[11.5, 10.5, 2, 8]} />
        <meshStandardMaterial color="#e9e6df" />
      </mesh>
      <mesh position={[0, 71, 0]}>
        <cylinderGeometry args={[0.3, 0.3, 8, 6]} />
        <meshStandardMaterial color="#cc3333" />
      </mesh>
    </group>
  );
}

function Hangar() {
  return (
    <group position={[-900, 0, -440]}>
      <Flat x={0} y={-70} w={200} d={60} h={0.12} color={CONCRETE} />
      <mesh position={[0, 12, 0]} castShadow receiveShadow>
        <boxGeometry args={[140, 24, 80]} />
        <meshStandardMaterial color="#9aa3a8" metalness={0.3} roughness={0.5} />
      </mesh>
      <mesh position={[0, 24, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[40, 40, 140, 24, 1, false, 0, Math.PI]} />
        <meshStandardMaterial color="#8a949a" metalness={0.3} roughness={0.5} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

/** Trees, hills and a distant town, to give the field a sense of place and scale. */
function Surroundings() {
  const trees = useMemo(() => {
    const rng = new Rng(17);
    const out: Array<{ p: [number, number, number]; s: [number, number, number]; c: string }> = [];
    const greens = ["#3d5a32", "#46663a", "#354f2c", "#52703f"];
    while (out.length < 1400) {
      const x = rng.range(-7000, 7000);
      const y = rng.range(-3500, 4500);
      const insideField = x > -2300 && x < 2000 && y > -350 && y < 800;
      const onApproach = x < -1200 && Math.abs(y) < 250;
      if (insideField || onApproach) continue;
      const h = rng.range(9, 20);
      out.push({ p: [x, h / 2, -y], s: [h * 0.55, h, h * 0.55], c: rng.pick(greens) });
    }
    return out;
  }, []);

  const town = useMemo(() => {
    const rng = new Rng(29);
    const out: Array<{ p: [number, number, number]; s: [number, number, number]; c: string }> = [];
    const tones = ["#c9c4b8", "#b3b0a8", "#d8d3c6", "#9da3a6", "#e0dccf"];
    for (let i = 0; i < 260; i++) {
      const x = rng.range(3000, 6500);
      const y = rng.range(1400, 4200);
      const h = rng.range(8, 60) * (rng.next() < 0.1 ? 2.2 : 1);
      out.push({ p: [x, h / 2, -y], s: [rng.range(18, 40), h, rng.range(18, 40)], c: rng.pick(tones) });
    }
    return out;
  }, []);

  return (
    <group>
      <TreeInstances items={trees} />
      <Boxes items={town} color="#ffffff" castShadow />
      {[
        [-14000, 16000, 2600, 900],
        [-6000, 19000, 3200, 1300],
        [5000, 18000, 2800, 1000],
        [15000, 12000, 3000, 1100],
        [18000, -8000, 3500, 800],
      ].map(([x, y, r, h], i) => (
        <mesh key={i} position={[x!, h! / 2 - 5, -y!]}>
          <coneGeometry args={[r!, h!, 7]} />
          <meshStandardMaterial color="#64735a" roughness={1} flatShading />
        </mesh>
      ))}
    </group>
  );
}

function TreeInstances({
  items,
}: {
  items: Array<{ p: [number, number, number]; s: [number, number, number]; c: string }>;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const m = new THREE.Matrix4();
    const col = new THREE.Color();
    items.forEach((it, i) => {
      m.compose(new THREE.Vector3(...it.p), new THREE.Quaternion(), new THREE.Vector3(...it.s));
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, col.set(it.c));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [items]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, items.length]} castShadow>
      <coneGeometry args={[0.5, 1, 7]} />
      <meshStandardMaterial color="#ffffff" roughness={1} flatShading />
    </instancedMesh>
  );
}

export function AirportModel() {
  return (
    <group>
      {/* Ground: open country, with the mown airfield slightly lighter */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, 0]} receiveShadow>
        <planeGeometry args={[120000, 120000]} />
        <meshStandardMaterial color="#6b7a4f" roughness={1} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-150, -0.02, -230]} receiveShadow>
        <planeGeometry args={[4200, 1200]} />
        <meshStandardMaterial color="#7d8c5c" roughness={1} />
      </mesh>
      <Runway />
      <Taxiways />
      <TerminalArea />
      <ControlTower />
      <Hangar />
      <Surroundings />
    </group>
  );
}

export const TOWER_CAB: [number, number, number] = [650, 62, -520];
