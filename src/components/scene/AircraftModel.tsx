"use client";
/**
 * Airliners exported from blender/aircraft.py: nose along +x, port wing
 * toward −z, origin on the ground under the main gear. Each instance is a
 * clone of its type's GLB with the airline's livery swapped in by material
 * name (Livery_Tail, Livery_Stripe) and the light objects (NavPort,
 * NavStarboard, Beacon) given the shared unlit materials.
 *
 * Far away an aircraft swaps (THREE.LOD) to a baked copy: airframe and gear
 * each merged into one vertex-coloured mesh, the nav lights kept as they are.
 * That is 5 draw calls instead of 13, and 2 shadow casters instead of 8.
 */
import { useGLTF } from "@react-three/drei";
import { useMemo } from "react";
import * as THREE from "three";
import type { AircraftTypeCode } from "@/sim/types";
import { publicFile } from "@/client/bundle";
import { bakeMeshes } from "./bakeMeshes";
import { NAV_LIGHTS } from "./materials";

const MODELS: Record<AircraftTypeCode, string> = {
  A320: publicFile("/models/a320.glb"),
  B737: publicFile("/models/b737.glb"),
  B777: publicFile("/models/b777.glb"),
  B787: publicFile("/models/b787.glb"),
  A380: publicFile("/models/a380.glb"),
};
for (const path of Object.values(MODELS)) useGLTF.preload(path, false, true);

/** Tail colours of the fictional carriers. */
export const LIVERY: Record<string, { tail: string; stripe: string }> = {
  AXR: { tail: "#1f8a8f", stripe: "#1f8a8f" },
  KST: { tail: "#d9682b", stripe: "#7a3415" },
  NMB: { tail: "#1e3a6e", stripe: "#6c8fd1" },
  SLR: { tail: "#f2b705", stripe: "#c23a2b" },
  PGN: { tail: "#16191d", stripe: "#f2b705" },
};

const liveryMaterials = new Map<string, THREE.MeshStandardMaterial>();
function liveryMaterial(color: string): THREE.MeshStandardMaterial {
  let m = liveryMaterials.get(color);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.1 });
    liveryMaterials.set(color, m);
  }
  return m;
}

/** Burnt airframe after a crash. */
const CHARRED: Record<string, THREE.Material> = {
  Body: liveryMaterial("#3a3532"),
  Wing: liveryMaterial("#2f2b29"),
  Livery_Tail: liveryMaterial("#2a2522"),
  Livery_Stripe: liveryMaterial("#2a2522"),
};

const LIGHTS: Record<string, THREE.Material> = {
  NavPort: NAV_LIGHTS.port,
  NavStarboard: NAV_LIGHTS.starboard,
  Beacon: NAV_LIGHTS.beacon,
};

/** Name of the landing-gear objects (one per LOD level); Traffic retracts them in flight. */
export const GEAR = "Gear";

/** The far copy takes over beyond this many bounding radii (≈ 700 m for an A320). */
const FAR_RADII = 35;

/** One material for every baked aircraft: the colours live in the vertices. */
const FAR_MATERIAL = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.2 });

interface FarParts {
  body: THREE.BufferGeometry;
  gear: THREE.BufferGeometry;
  /** Distance at which the far copy is used, m. */
  distance: number;
}

/** Baked geometry per type and colour scheme, shared by every instance. */
const farParts = new Map<string, FarParts>();

function bakeFar(near: THREE.Object3D): FarParts {
  const body: THREE.Mesh[] = [];
  const gear: THREE.Mesh[] = [];
  near.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || LIGHTS[o.name]) return;
    let inGear = false;
    for (let p: THREE.Object3D | null = o; p && p !== near; p = p.parent) if (p.name === GEAR) inGear = true;
    (inGear ? gear : body).push(o);
  });
  const baked = bakeMeshes(near, body);
  return { body: baked, gear: bakeMeshes(near, gear), distance: baked.boundingSphere!.radius * FAR_RADII };
}

/** The far level: the baked meshes plus copies of the near level's light objects. */
function farLevel(near: THREE.Object3D, parts: FarParts): THREE.Object3D {
  const root = new THREE.Group();
  const body = new THREE.Mesh(parts.body, FAR_MATERIAL);
  const gear = new THREE.Mesh(parts.gear, FAR_MATERIAL);
  gear.name = GEAR;
  body.castShadow = gear.castShadow = true;
  root.add(body, gear);
  near.updateWorldMatrix(true, true);
  const toNear = near.matrixWorld.clone().invert();
  near.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || !LIGHTS[o.name]) return;
    const light = o.clone();
    light.matrix.multiplyMatrices(toNear, o.matrixWorld).decompose(light.position, light.quaternion, light.scale);
    root.add(light);
  });
  return root;
}

export function AircraftModel({ type, airline, crashed }: { type: AircraftTypeCode; airline: string; crashed: boolean }) {
  const { scene } = useGLTF(MODELS[type], false, true);
  const object = useMemo(() => {
    const livery = LIVERY[airline] ?? LIVERY.AXR!;
    const swap: Record<string, THREE.Material> = crashed
      ? CHARRED
      : { Livery_Tail: liveryMaterial(livery.tail), Livery_Stripe: liveryMaterial(livery.stripe) };
    const near = scene.clone(true);
    near.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const light = LIGHTS[o.name];
      if (light) {
        o.material = light;
        o.visible = !crashed;
        return;
      }
      o.material = swap[(o.material as THREE.Material).name] ?? o.material;
      o.castShadow = true;
    });
    const key = `${type}|${crashed ? "charred" : `${livery.tail}|${livery.stripe}`}`;
    let parts = farParts.get(key);
    if (!parts) {
      parts = bakeFar(near);
      farParts.set(key, parts);
    }
    const lod = new THREE.LOD();
    lod.addLevel(near, 0);
    lod.addLevel(farLevel(near, parts), parts.distance, 0.1);
    return lod;
  }, [scene, type, airline, crashed]);
  return <primitive object={object} />;
}
