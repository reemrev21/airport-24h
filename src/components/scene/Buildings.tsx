"use client";
/**
 * Terminal, control tower and jet bridges exported from blender/buildings.py.
 * Blender models them in simulation metres (x east, y north, z up); the glTF
 * exporter's Y-up conversion maps that to three's (x, alt, -y), the same as
 * the rest of the scene, so each one only needs its sim origin.
 */
import { useGLTF } from "@react-three/drei";
import { useMemo } from "react";
import * as THREE from "three";
import { GATES } from "@/sim/airport";
import { NAV_LIGHTS, terminalGlass, towerGlass } from "./materials";

const TERMINAL = "/models/terminal.glb";
const TOWER = "/models/tower.glb";
const JET_BRIDGE = "/models/jetbridge.glb";
for (const path of [TERMINAL, TOWER, JET_BRIDGE]) useGLTF.preload(path, false, false);

/** Materials the app drives itself (day/night), keyed by Blender material name. */
const SHARED: Record<string, THREE.Material> = {
  TerminalGlass: terminalGlass,
  TowerGlass: towerGlass,
};

function prepare(root: THREE.Object3D, receiveShadow: boolean): THREE.Object3D {
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const name = (o.material as THREE.Material).name;
    o.material = SHARED[name] ?? o.material;
    if (o.name === "ObstructionLight") {
      o.material = NAV_LIGHTS.obstruction;
      return;
    }
    o.castShadow = true;
    o.receiveShadow = receiveShadow;
  });
  return root;
}

function useModel(path: string, receiveShadow = true, clone = false) {
  const { scene } = useGLTF(path, false, false);
  return useMemo(() => prepare(clone ? scene.clone(true) : scene, receiveShadow), [scene, receiveShadow, clone]);
}

export function Terminal() {
  const scene = useModel(TERMINAL);
  return <primitive object={scene} position={[0, 0, -520]} />;
}

export function ControlTower() {
  const scene = useModel(TOWER);
  return <primitive object={scene} position={[650, 0, -520]} />;
}

/** One bridge per gate, against the terminal facade, its cab beside the parked nose. */
function JetBridge({ x }: { x: number }) {
  const scene = useModel(JET_BRIDGE, false, true);
  return <primitive object={scene} position={[x, 0, -480]} />;
}

export function JetBridges() {
  return (
    <group>
      {Object.entries(GATES).map(([id, g]) => (
        <JetBridge key={id} x={g.x - 8} />
      ))}
    </group>
  );
}
