"use client";
/**
 * Airliners exported from blender/aircraft.py: nose along +x, port wing
 * toward −z, origin on the ground under the main gear. Each instance is a
 * clone of its type's GLB with the airline's livery swapped in by material
 * name (Livery_Tail, Livery_Stripe) and the light objects (NavPort,
 * NavStarboard, Beacon) given the shared unlit materials.
 */
import { useGLTF } from "@react-three/drei";
import { useMemo } from "react";
import * as THREE from "three";
import type { AircraftTypeCode } from "@/sim/types";
import { NAV_LIGHTS } from "./materials";

const MODELS: Record<AircraftTypeCode, string> = {
  A320: "/models/a320.glb",
  B737: "/models/b737.glb",
  B777: "/models/b777.glb",
  B787: "/models/b787.glb",
  A380: "/models/a380.glb",
};
for (const path of Object.values(MODELS)) useGLTF.preload(path, false, false);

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

/** Name of the landing-gear object; Traffic retracts it in flight. */
export const GEAR = "Gear";

export function AircraftModel({ type, airline, crashed }: { type: AircraftTypeCode; airline: string; crashed: boolean }) {
  const { scene } = useGLTF(MODELS[type], false, false);
  const object = useMemo(() => {
    const livery = LIVERY[airline] ?? LIVERY.AXR!;
    const swap: Record<string, THREE.Material> = crashed
      ? CHARRED
      : { Livery_Tail: liveryMaterial(livery.tail), Livery_Stripe: liveryMaterial(livery.stripe) };
    const root = scene.clone(true);
    root.traverse((o) => {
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
    return root;
  }, [scene, airline, crashed]);
  return <primitive object={object} />;
}
