"use client";
/**
 * Terminal, control tower and jet bridges exported from blender/buildings.py,
 * and the hangar, fire station, freight shed and fuel farm from
 * blender/scenery.py.
 * Blender models them in simulation metres (x east, y north, z up); the glTF
 * exporter's Y-up conversion maps that to three's (x, alt, -y), the same as
 * the rest of the scene, so each one only needs its sim origin.
 */
import { useGLTF } from "@react-three/drei";
import { useMemo } from "react";
import * as THREE from "three";
import { STATION } from "@/client/airsideOps";
import { useLayout } from "@/client/layout";
import { publicFile } from "@/client/bundle";
import { NAV_LIGHTS, terminalGlass, towerGlass, wallLook } from "./materials";

const TERMINAL = publicFile("/models/terminal.glb");
const TOWER = publicFile("/models/tower.glb");
const JET_BRIDGE = publicFile("/models/jetbridge.glb");
const JET_BRIDGE_UPPER = publicFile("/models/jetbridge_upper.glb");
const HANGAR = publicFile("/models/hangar.glb");
const FIRE_STATION = publicFile("/models/firestation.glb");
const CARGO = publicFile("/models/cargo.glb");
const FUEL_FARM = publicFile("/models/fuelfarm.glb");
for (const path of [TERMINAL, TOWER, JET_BRIDGE, JET_BRIDGE_UPPER, HANGAR, FIRE_STATION, CARGO, FUEL_FARM]) {
  useGLTF.preload(path, false, true);
}

/** Sim positions of the buildings that only the scene knows about. */
export const HANGAR_AT = { x: -900, y: 440 };
export const CARGO_AT = { x: -690, y: 527 };
export const FUEL_FARM_AT = { x: 1000, y: 545 };

/** Materials the app drives itself (day/night), keyed by Blender material name. */
const SHARED: Record<string, THREE.Material> = {
  TerminalGlass: terminalGlass,
  TowerGlass: towerGlass,
};

const CLADDING = { ribs: { pitch: 0.4, depth: 0.2 }, weathering: 0.5, grime: 0.4 };
const ROOFING = { ribs: { pitch: 0.75, depth: 0.2 }, weathering: 0.55, grime: 0 };
const MASONRY = { weathering: 0.5, grime: 0.45 };
const PAINTED = { weathering: 0.3, grime: 0.25 };

/** Surface treatment by Blender material name (blender/scenery.py and the building scripts). */
const WALLS: Record<string, Parameters<typeof wallLook>[1]> = {
  CargoSkin: CLADDING,
  CargoSkinLow: CLADDING,
  HangarSkin: CLADDING,
  StationWall: CLADDING,
  StationRed: CLADDING,
  HangarDoor: { ribs: { pitch: 1.0, depth: 0.14 }, weathering: 0.35, grime: 0.3 },
  HangarRoof: ROOFING,
  Roof: ROOFING,
  Spandrel: PAINTED,
  RoofFlat: { weathering: 0.6, grime: 0 },
  Concrete: MASONRY,
  TowerConcrete: MASONRY,
  BundFloor: MASONRY,
  TankWhite: PAINTED,
  RollerDoor: PAINTED,
  StationDoor: PAINTED,
  StationDoorRed: PAINTED,
};
/** Materials already treated: a model's clones share them. */
const treated = new WeakSet<THREE.Material>();

function prepare(root: THREE.Object3D, receiveShadow: boolean): THREE.Object3D {
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const name = (o.material as THREE.Material).name;
    o.material = SHARED[name] ?? o.material;
    const walls = WALLS[name];
    if (walls && o.material instanceof THREE.MeshStandardMaterial && !treated.has(o.material)) {
      treated.add(o.material);
      wallLook(o.material, walls);
    }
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
  const { scene } = useGLTF(path, false, true);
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

/** Maintenance hangar west of the apron; its doors face the runway. */
export function Hangar() {
  const scene = useModel(HANGAR);
  return <primitive object={scene} position={[HANGAR_AT.x, 0, -HANGAR_AT.y]} />;
}

/** Fire station and airside ops base (client/airsideOps): bay doors on the north face. */
export function FireStation() {
  const scene = useModel(FIRE_STATION);
  return <primitive object={scene} position={[STATION.x, 0, -(STATION.doorY - STATION.depth / 2)]} />;
}

export function Cargo() {
  const scene = useModel(CARGO);
  return <primitive object={scene} position={[CARGO_AT.x, 0, -CARGO_AT.y]} />;
}

export function FuelFarm() {
  const scene = useModel(FUEL_FARM);
  return <primitive object={scene} position={[FUEL_FARM_AT.x, 0, -FUEL_FARM_AT.y]} />;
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
