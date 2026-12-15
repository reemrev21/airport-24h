"use client";
/**
 * The airfield. Pavement, markings and scenery are built here from the same
 * layout data the simulation uses, so what you see is exactly where aircraft
 * move; the buildings are Blender models (Buildings.tsx), and so is the
 * country around the field (Terrain.tsx).
 */
import { Suspense, useMemo } from "react";
import * as THREE from "three";
import {
  CARGO_AT,
  Cargo,
  ControlTower,
  FUEL_FARM_AT,
  FireStation,
  FuelFarm,
  HANGAR_AT,
  Hangar,
  JetBridges,
  Terminal,
} from "./Buildings";
import { AirfieldDetails } from "./AirfieldDetails";
import { ApronMarkings } from "./ApronMarkings";
import { Boxes } from "./Boxes";
import { LAMPS, SURFACES } from "./materials";
import { FlatGround, Land3D, Scenery } from "./Terrain";
import { LampReflections } from "./WetReflections";
import { STATION, STATION_ROAD } from "@/client/airsideOps";
import { useGame } from "@/client/store";
import { RUNWAY } from "@/sim/airport";
import { edgesFor, useLayout } from "@/client/layout";
import { Rng } from "@/sim/rng";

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
  material,
  elevation = 0,
}: {
  x: number;
  y: number;
  w: number;
  d: number;
  h?: number;
  rot?: number;
  color?: string;
  /** Shared material (snow-covered surfaces) in place of `color`. */
  material?: THREE.Material;
  elevation?: number;
}) {
  return (
    <mesh position={[x, elevation + h / 2, -y]} rotation={[0, rot, 0]} receiveShadow material={material}>
      <boxGeometry args={[w, h, d]} />
      {!material && <meshStandardMaterial color={color} roughness={0.95} />}
    </mesh>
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

  const edgeLights = useMemo(() => {
    const out: Array<{ p: [number, number, number]; s: [number, number, number] }> = [];
    for (let x = RUNWAY.thresholdX; x <= RUNWAY.endX; x += 60) {
      for (const z of [RUNWAY.width / 2 + 1.5, -RUNWAY.width / 2 - 1.5]) out.push({ p: [x, 0.5, z], s: [0.8, 0.8, 0.8] });
    }
    return out;
  }, []);

  // Approach and threshold lighting follow the runway in use.
  const runway = useGame((s) => s.snapshot?.runway ?? "09");
  const endLights = useMemo(() => {
    const dir = runway === "27" ? -1 : 1;
    const threshold = dir * RUNWAY.thresholdX;
    const far = dir * RUNWAY.endX;
    const out: Array<{ p: [number, number, number]; s: [number, number, number]; c: string }> = [];
    // Centre bars before the threshold, crossbar at 300 m.
    for (let d = 60; d <= 900; d += 30) out.push({ p: [threshold - dir * d, 0.9, 0], s: [1, 1, 8], c: "#fff6dc" });
    out.push({ p: [threshold - dir * 300, 0.9, 0], s: [1, 1, 30], c: "#fff6dc" });
    for (let z = -20; z <= 20; z += 4) out.push({ p: [threshold - dir * 3, 0.5, z], s: [0.8, 0.8, 0.8], c: "#5dff8a" });
    for (let z = -20; z <= 20; z += 4) out.push({ p: [far + dir * 3, 0.5, z], s: [0.8, 0.8, 0.8], c: "#ff4a4a" });
    return out;
  }, [runway]);

  const length = RUNWAY.endX - RUNWAY.thresholdX;
  return (
    <group>
      <Flat x={0} y={0} w={length + 120} d={RUNWAY.width + 14} h={0.1} material={SURFACES.shoulder.material} />
      <Flat x={0} y={0} w={length} d={RUNWAY.width} material={SURFACES.runway.material} />
      <Boxes items={marks} color={MARK_WHITE} />
      <Boxes items={edgeLights} material={LAMPS.runway.material} />
      <Boxes key={runway} items={endLights} material={LAMPS.approach.material} />
      <LampReflections items={edgeLights} lamp={LAMPS.runway} />
      <LampReflections items={endLights} lamp={LAMPS.approach} />
      <RunwayNumber text="09" x={RUNWAY.thresholdX + 75} rot={-Math.PI / 2} />
      <RunwayNumber text="27" x={RUNWAY.endX - 75} rot={Math.PI / 2} />
    </group>
  );
}

function Taxiways() {
  const layout = useLayout();
  const graph = layout.graphs["09"];
  const { pavement, centre, joints } = useMemo(() => {
    const pavement: Array<{ p: [number, number, number]; s: [number, number, number]; r: number }> = [];
    const centre: typeof pavement = [];
    for (const [[ax, ay], [bx, by]] of edgesFor(layout)) {
      const len = Math.hypot(bx - ax, by - ay);
      const r = Math.atan2(by - ay, bx - ax);
      const mid: [number, number] = [(ax + bx) / 2, (ay + by) / 2];
      pavement.push({ p: [mid[0], 0.07, -mid[1]], s: [len, 0.14, 23], r });
      centre.push({ p: [mid[0], 0.2, -mid[1]], s: [len, 0.04, 0.6], r });
    }
    const joints = [...graph.nodes.values()].filter((n) => n.y !== 0);
    return { pavement, centre, joints };
  }, [layout, graph]);

  const edgeLights = useMemo(() => {
    const out: Array<{ p: [number, number, number]; s: [number, number, number] }> = [];
    for (const [[ax, ay], [bx, by]] of edgesFor(layout)) {
      const len = Math.hypot(bx - ax, by - ay);
      const nx = -(by - ay) / len;
      const ny = (bx - ax) / len;
      for (let d = 20; d < len - 10; d += 45) {
        const x = ax + ((bx - ax) * d) / len;
        const y = ay + ((by - ay) * d) / len;
        if (Math.abs(y) < 60) continue;
        out.push({ p: [x + nx * 13, 0.45, -(y + ny * 13)], s: [0.6, 0.6, 0.6] });
        out.push({ p: [x - nx * 13, 0.45, -(y - ny * 13)], s: [0.6, 0.6, 0.6] });
      }
    }
    return out;
  }, [layout]);

  // Hold-short bars across the taxiway at each runway entry.
  const holdBars = ["HS09", "HS27"].flatMap((id) => {
    const hs = graph.node(id);
    return [-1.5, 1.5, 4.5, 7.5].map((o) => ({
      p: [hs.x, 0.22, -(hs.y + o)] as [number, number, number],
      s: [23, 0.05, 0.4] as [number, number, number],
    }));
  });

  return (
    <group>
      <Boxes items={pavement} material={SURFACES.taxi.material} />
      {joints.map((n) => (
        <mesh key={n.id} position={[n.x, 0.075, -n.y]} receiveShadow material={SURFACES.taxi.material}>
          <cylinderGeometry args={[11.5, 11.5, 0.15, 24]} />
        </mesh>
      ))}
      <Boxes items={centre} color={MARK_YELLOW} />
      <Boxes items={holdBars} color={MARK_YELLOW} />
      <Boxes items={edgeLights} material={LAMPS.taxi.material} />
      <LampReflections items={edgeLights} lamp={LAMPS.taxi} />
    </group>
  );
}

function TerminalArea() {
  const gates = Object.entries(useLayout().gates);
  return (
    <group>
      {/* Apron */}
      <Flat x={0} y={355} w={1120} d={250} h={0.12} material={SURFACES.apron.material} />
      {/* Stand stop bars and lead-in lines */}
      {gates.map(([id, g]) => (
        <group key={id}>
          <Flat x={g.x} y={g.y + 44} w={8} d={0.8} h={0.05} elevation={0.12} color={MARK_YELLOW} />
          {/* Lead-in line from the taxilane to the stop bar */}
          <Flat x={g.x} y={(300 + g.y + 44) / 2} w={0.6} d={g.y + 44 - 300} h={0.05} elevation={0.12} color={MARK_YELLOW} />
        </group>
      ))}
      <ApronMarkings />
      {/* Landside road and car park */}
      <Flat x={150} y={600} w={2200} d={22} h={0.1} color="#45474a" />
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

/** Pads and roads around the buildings that stand off the main apron. */
function Outbuildings() {
  const { x, doorY, width } = STATION;
  return (
    <group>
      {/* Fire station forecourt (the shed runs 16 m past its nominal east end) and its road to the runway */}
      <Flat x={x + 8} y={doorY + 14} w={width + 26} d={28} h={0.12} material={SURFACES.apron.material} />
      <Flat
        x={STATION_ROAD.x}
        y={(doorY - 30) / 2}
        w={STATION_ROAD.width}
        d={-doorY - 30}
        h={0.1}
        material={SURFACES.apron.material}
      />
      {/* Hangar apron, and the freight apron joining it to the main one */}
      <Flat x={HANGAR_AT.x} y={HANGAR_AT.y - 70} w={200} d={60} h={0.12} material={SURFACES.apron.material} />
      <Flat x={CARGO_AT.x + 10} y={CARGO_AT.y - 87} w={240} d={120} h={0.11} material={SURFACES.apron.material} />
      {/* Fuel farm hardstanding */}
      <Flat x={FUEL_FARM_AT.x + 8} y={FUEL_FARM_AT.y} w={136} d={74} h={0.08} material={SURFACES.taxi.material} />
    </group>
  );
}

export function AirportModel() {
  return (
    <group>
      {/* Ground: the terrain, with the mown airfield slightly lighter on its flat middle */}
      <Suspense fallback={<FlatGround />}>
        <Land3D />
      </Suspense>
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[-150, -0.02, -230]}
        receiveShadow
        material={SURFACES.airfield.material}
      >
        <planeGeometry args={[4200, 1200]} />
      </mesh>
      <Runway />
      <Taxiways />
      <AirfieldDetails />
      <TerminalArea />
      <Suspense fallback={null}>
        <Terminal />
        <JetBridges />
        <ControlTower />
        <Hangar />
        <FireStation />
        <Cargo />
        <FuelFarm />
      </Suspense>
      <Outbuildings />
      <Suspense fallback={null}>
        <Scenery />
      </Suspense>
    </group>
  );
}
