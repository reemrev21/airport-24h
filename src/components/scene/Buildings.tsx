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
import { useLayout } from "@/client/layout";
import { NAV_LIGHTS, terminalGlass, towerGlass } from "./materials";

const TERMINAL = "/models/terminal.glb";
const TOWER = "/models/tower.glb";
const JET_BRIDGE = "/models/jetbridge.glb";
const JET_BRIDGE_UPPER = "/models/jetbridge_upper.glb";
for (const path of [TERMINAL, TOWER, JET_BRIDGE, JET_BRIDGE_UPPER]) useGLTF.preload(path, false, false);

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
function JetBridge({ x, upper = false }: { x: number; upper?: boolean }) {
  const scene = useModel(upper ? JET_BRIDGE_UPPER : JET_BRIDGE, false, true);
  return <primitive object={scene} position={[x, 0, -480]} />;
}

export function JetBridges() {
  const { gates } = useLayout();
  return (
    <group>
      {Object.values(gates).map((g) =>
        g.heavy ? (
          // A code F stand: a second bridge from further along the facade up to the A380's upper deck.
          <group key={g.id}>
            <JetBridge x={g.x - 8} />
            <JetBridge x={g.x - 22} upper />
          </group>
        ) : (
          <JetBridge key={g.id} x={g.x - 8} />
        ),
      )}
    </group>
  );
}
