"use client";
/**
 * Paint and fittings of the terminal apron: stand safety lines, stand
 * numbers on the pavement and on the terminal face, keep-clear hatching
 * under each bridge, equipment staging bays, the service road along the
 * terminal and the floodlights on its roof edge. All of it follows the
 * layout's gates, so an extended terminal gets its own.
 */
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { Boxes, type BoxItem } from "./Boxes";
import { LAMPS } from "./materials";
import { useLayout } from "@/client/layout";

const WHITE = "#f1f1ec";
const YELLOW = "#e8b923";
const RED = "#b3262b";

/** Paint sits just above the apron slab and the taxi pavement laid on it. */
const PAINT_Y = 0.17;
const PAINT_H = 0.04;

/** Stand envelope: half width, tail end and head-of-stand line, sim metres. */
const STAND_HALF = 44;
const STAND_TAIL = 330;
const STAND_HEAD = 452;
/** Service road between the stand heads and the terminal columns. */
const ROAD_SOUTH = 455;
const ROAD_NORTH = 465;
const ROAD_HALF_LENGTH = 545;
/** Terminal glass line and roof edge (blender/buildings.py: terminal at y = 520). */
const FACADE_Y = 482;
const ROOF_EDGE_Y = 462;
const ROOF_UNDERSIDE = 19.1;

/** A painted line between two sim points. */
function line(ax: number, ay: number, bx: number, by: number, width: number, c: string): BoxItem {
  const len = Math.hypot(bx - ax, by - ay);
  return {
    p: [(ax + bx) / 2, PAINT_Y + PAINT_H / 2, -(ay + by) / 2],
    s: [len, PAINT_H, width],
    r: Math.atan2(by - ay, bx - ax),
    c,
  };
}

/** Yellow on black, as stand identification is painted and signed. */
function standTexture(id: string): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 128;
  const g = canvas.getContext("2d")!;
  g.fillStyle = "#101010";
  g.fillRect(0, 0, 256, 128);
  g.strokeStyle = "#e8b923";
  g.lineWidth = 6;
  g.strokeRect(5, 5, 246, 118);
  g.fillStyle = "#f2c230";
  g.font = 'bold 96px "Helvetica Neue", Arial, sans-serif';
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(id, 128, 70);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

export function ApronMarkings() {
  const layout = useLayout();
  const gates = useMemo(() => Object.values(layout.gates), [layout]);

  const { paint, housings, lenses } = useMemo(() => {
    const paint: BoxItem[] = [];
    for (const g of gates) {
      // Equipment restraint line round the stand, open toward the taxilane.
      paint.push(line(g.x - STAND_HALF, STAND_TAIL, g.x - STAND_HALF, STAND_HEAD, 0.5, RED));
      paint.push(line(g.x + STAND_HALF, STAND_TAIL, g.x + STAND_HALF, STAND_HEAD, 0.5, RED));
      paint.push(line(g.x - STAND_HALF, STAND_HEAD, g.x + STAND_HALF, STAND_HEAD, 0.5, RED));
      // Nose-wheel stop marks for shorter types, short of the main stop bar.
      for (const y of [g.y + 32, g.y + 38]) paint.push(line(g.x - 2.5, y, g.x + 2.5, y, 0.4, YELLOW));
      // Keep clear under the bridge's sweep: red hatching west of the nose.
      for (let x = g.x - 36; x < g.x - 8; x += 5) {
        paint.push(line(x, 420, Math.min(x + 30, g.x - 6), 420 + Math.min(30, g.x - 6 - x), 0.45, RED));
      }
      paint.push(line(g.x - 36, 418, g.x - 6, 418, 0.4, RED));
      paint.push(line(g.x - 36, 418, g.x - 36, STAND_HEAD, 0.4, RED));
      // Equipment staging bays east of the nose.
      const x0 = g.x + 50;
      const x1 = g.x + 82;
      paint.push(line(x0, 426, x1, 426, 0.3, WHITE));
      paint.push(line(x0, 448, x1, 448, 0.3, WHITE));
      for (let x = x0; x <= x1 + 0.1; x += 6.4) paint.push(line(x, 426, x, 448, 0.3, WHITE));
    }
    // Service road: edge lines, a broken centre line, and a crossing under each bridge.
    paint.push(line(-ROAD_HALF_LENGTH, ROAD_SOUTH, ROAD_HALF_LENGTH, ROAD_SOUTH, 0.3, WHITE));
    paint.push(line(-ROAD_HALF_LENGTH, ROAD_NORTH, ROAD_HALF_LENGTH, ROAD_NORTH, 0.3, WHITE));
    const mid = (ROAD_SOUTH + ROAD_NORTH) / 2;
    for (let x = -ROAD_HALF_LENGTH + 4; x < ROAD_HALF_LENGTH; x += 12) paint.push(line(x, mid, x + 4, mid, 0.25, WHITE));
    for (const g of gates) {
      for (let k = 0; k < 5; k++) {
        const y = ROAD_SOUTH + 1.2 + k * 1.9;
        paint.push(line(g.x - 30, y, g.x - 24, y, 0.9, WHITE));
      }
    }

    // Floodlights under the roof edge, between stands and at the ends of the row.
    const xs = new Set<number>();
    for (const g of gates) {
      xs.add(g.x - 90);
      xs.add(g.x + 90);
    }
    const housings: BoxItem[] = [];
    const lenses: BoxItem[] = [];
    for (const x of xs) {
      for (const dx of [-7, 0, 7]) {
        housings.push({ p: [x + dx, ROOF_UNDERSIDE - 0.45, -(ROOF_EDGE_Y + 0.9)], s: [4.2, 0.9, 1.8] });
        lenses.push({ p: [x + dx, ROOF_UNDERSIDE - 0.95, -(ROOF_EDGE_Y + 0.7)], s: [3.6, 0.12, 1.2] });
      }
    }
    return { paint, housings, lenses };
  }, [gates]);

  const stands = useMemo(
    () => gates.map((g) => ({ id: g.id, x: g.x, texture: standTexture(g.id) })),
    [gates],
  );
  useEffect(() => () => stands.forEach((s) => s.texture.dispose()), [stands]);

  return (
    <group>
      <Boxes items={paint} color="#ffffff" />
      <Boxes items={housings} color="#3c4046" />
      <Boxes items={lenses} material={LAMPS.flood.material} />
      {stands.map((s) => (
        <group key={s.id}>
          {/* Painted beside the lead-in line, read from the taxilane */}
          <mesh position={[s.x + 22, PAINT_Y + 0.03, -318]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[14, 7]} />
            <meshStandardMaterial map={s.texture} roughness={0.9} />
          </mesh>
          {/* Lit board on the terminal face, east of the bridge */}
          <mesh position={[s.x + 12, 10.5, -(FACADE_Y - 0.9)]}>
            <boxGeometry args={[10.4, 5.4, 0.5]} />
            <meshStandardMaterial color="#15171a" roughness={0.6} />
          </mesh>
          <mesh position={[s.x + 12, 10.5, -(FACADE_Y - 1.2)]}>
            <planeGeometry args={[10, 5]} />
            <meshStandardMaterial map={s.texture} emissive="#ffffff" emissiveMap={s.texture} emissiveIntensity={1.8} roughness={0.5} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
