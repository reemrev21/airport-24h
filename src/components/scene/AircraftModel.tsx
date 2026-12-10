"use client";
/**
 * Procedural airliner built from type dimensions (nose along +x).
 * A stand-in until the Blender GLB models arrive in Phase 2.
 */
import { useMemo } from "react";
import * as THREE from "three";
import { AIRCRAFT_TYPES } from "@/sim/constants";
import type { AircraftTypeCode } from "@/sim/types";

/** Tail colours of the fictional carriers. */
export const LIVERY: Record<string, { tail: string; stripe: string }> = {
  AXR: { tail: "#1f8a8f", stripe: "#1f8a8f" },
  KST: { tail: "#d9682b", stripe: "#7a3415" },
  NMB: { tail: "#1e3a6e", stripe: "#6c8fd1" },
  SLR: { tail: "#f2b705", stripe: "#c23a2b" },
  PGN: { tail: "#16191d", stripe: "#f2b705" },
};

interface Geometries {
  fuselage: THREE.BufferGeometry;
  nose: THREE.BufferGeometry;
  tailCone: THREE.BufferGeometry;
  wing: THREE.BufferGeometry;
  stab: THREE.BufferGeometry;
  fin: THREE.BufferGeometry;
  engine: THREE.BufferGeometry;
  stripe: THREE.BufferGeometry;
  radius: number;
  length: number;
  span: number;
}

const cache = new Map<AircraftTypeCode, Geometries>();

function planform(points: Array<[number, number]>, thickness: number): THREE.BufferGeometry {
  const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
  g.translate(0, 0, -thickness / 2);
  return g;
}

function buildGeometries(code: AircraftTypeCode): Geometries {
  const cached = cache.get(code);
  if (cached) return cached;
  const { length: L, wingspan: S } = AIRCRAFT_TYPES[code];
  const r = code === "B777" ? 3.1 : 1.98;
  const bodyLen = L * 0.74;

  const fuselage = new THREE.CylinderGeometry(r, r, bodyLen, 24, 1, true);
  fuselage.rotateZ(Math.PI / 2);

  const nose = new THREE.SphereGeometry(r, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2);
  nose.scale(1, L * 0.1 / r, 1);
  nose.rotateZ(-Math.PI / 2);
  nose.translate(bodyLen / 2, 0, 0);

  // Tail cone tapers up toward the APU.
  const tailCone = new THREE.CylinderGeometry(r * 0.25, r, L * 0.16, 24, 1, true);
  tailCone.rotateZ(Math.PI / 2);
  tailCone.translate(-bodyLen / 2 - L * 0.08, r * 0.35, 0);

  // Wing planform (x forward, y = span), laid flat into x/z.
  const root = L * 0.2;
  const sweep = S * 0.24;
  const tip = root * 0.28;
  const rootX = L * 0.06;
  const wing = planform(
    [
      [rootX, 0],
      [rootX - sweep, S / 2],
      [rootX - sweep - tip, S / 2],
      [rootX - root, r * 0.6],
      [rootX - root, -r * 0.6],
      [rootX - sweep - tip, -S / 2],
      [rootX - sweep, -S / 2],
    ],
    0.45,
  );
  wing.rotateX(-Math.PI / 2);
  wing.translate(0, -r * 0.45, 0);

  const stabSpan = S * 0.36;
  const stabRoot = L * 0.11;
  const stabX = -bodyLen / 2 - L * 0.02;
  const stab = planform(
    [
      [stabX, 0],
      [stabX - stabSpan * 0.4, stabSpan / 2],
      [stabX - stabSpan * 0.4 - stabRoot * 0.35, stabSpan / 2],
      [stabX - stabRoot, 0],
      [stabX - stabSpan * 0.4 - stabRoot * 0.35, -stabSpan / 2],
      [stabX - stabSpan * 0.4, -stabSpan / 2],
    ],
    0.3,
  );
  stab.rotateX(-Math.PI / 2);
  stab.translate(0, r * 0.3, 0);

  const finH = L * 0.2;
  const finRoot = L * 0.16;
  const finX = -bodyLen / 2 + L * 0.02;
  const fin = planform(
    [
      [finX, 0],
      [finX - finH * 0.75, finH],
      [finX - finH * 0.75 - finRoot * 0.45, finH],
      [finX - finRoot - L * 0.06, 0],
    ],
    0.35,
  );
  fin.translate(0, r * 0.7, 0);

  const engineR = code === "B777" ? 1.7 : 1.0;
  const engine = new THREE.CylinderGeometry(engineR, engineR * 0.85, L * (code === "B777" ? 0.1 : 0.12), 18);
  engine.rotateZ(Math.PI / 2);

  const stripe = new THREE.CylinderGeometry(r * 1.005, r * 1.005, bodyLen * 0.98, 24, 1, true, Math.PI * 0.42, Math.PI * 0.16);
  stripe.rotateZ(Math.PI / 2);

  const geo: Geometries = { fuselage, nose, tailCone, wing, stab, fin, engine, stripe, radius: r, length: L, span: S };
  cache.set(code, geo);
  return geo;
}

const MATERIALS = {
  body: new THREE.MeshStandardMaterial({ color: "#f4f5f6", roughness: 0.35, metalness: 0.15 }),
  wing: new THREE.MeshStandardMaterial({ color: "#c9cdd2", roughness: 0.4, metalness: 0.3 }),
  engine: new THREE.MeshStandardMaterial({ color: "#b8bcc1", roughness: 0.3, metalness: 0.5 }),
  window: new THREE.MeshStandardMaterial({ color: "#1b2530", roughness: 0.2 }),
};

const tailMaterials = new Map<string, THREE.MeshStandardMaterial>();
function liveryMaterial(color: string): THREE.MeshStandardMaterial {
  let m = tailMaterials.get(color);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.1 });
    tailMaterials.set(color, m);
  }
  return m;
}

export function AircraftModel({ type, airline, crashed }: { type: AircraftTypeCode; airline: string; crashed: boolean }) {
  const g = useMemo(() => buildGeometries(type), [type]);
  const livery = LIVERY[airline] ?? LIVERY.AXR!;
  const tail = crashed ? liveryMaterial("#2a2522") : liveryMaterial(livery.tail);
  const stripe = liveryMaterial(livery.stripe);
  const body = crashed ? liveryMaterial("#3a3532") : MATERIALS.body;
  const engineX = g.length * 0.08;
  const engineZ = g.span * (type === "B777" ? 0.18 : 0.17);
  const gearHeight = g.radius + 1.6;

  return (
    <group position={[0, gearHeight, 0]}>
      <mesh geometry={g.fuselage} material={body} castShadow />
      <mesh geometry={g.nose} material={body} castShadow />
      <mesh geometry={g.tailCone} material={body} castShadow />
      <mesh geometry={g.stripe} material={stripe} />
      <mesh geometry={g.wing} material={MATERIALS.wing} castShadow />
      <mesh geometry={g.stab} material={MATERIALS.wing} castShadow />
      <mesh geometry={g.fin} material={tail} castShadow />
      {[engineZ, -engineZ].map((z) => (
        <mesh
          key={z}
          geometry={g.engine}
          material={MATERIALS.engine}
          position={[engineX, -g.radius * 0.95, z]}
          castShadow
        />
      ))}
      {/* Cockpit windows */}
      <mesh position={[g.length * 0.37 + g.length * 0.045, g.radius * 0.35, 0]} material={MATERIALS.window}>
        <boxGeometry args={[g.length * 0.02, g.radius * 0.3, g.radius * 1.2]} />
      </mesh>
      {/* Landing gear legs */}
      {[
        [g.length * 0.33, 0],
        [-g.length * 0.04, g.radius * 1.1],
        [-g.length * 0.04, -g.radius * 1.1],
      ].map(([x, z], i) => (
        <mesh key={i} position={[x!, -g.radius - 0.8, z!]}>
          <cylinderGeometry args={[0.55, 0.55, 1.4, 10]} />
          <meshStandardMaterial color="#1c1c1c" />
        </mesh>
      ))}
    </group>
  );
}
