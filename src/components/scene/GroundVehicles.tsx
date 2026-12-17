"use client";
/**
 * Ground vehicles (blender/vehicles.py): the gate fleets (client/groundService)
 * and the fire station's fire trucks, snow plows and ops car
 * (client/airsideOps). Movement lives in those modules; this places one clone
 * per vehicle and flashes their beacons. The people who work around the gate
 * vehicles (client/groundCrew) are advanced here too, right after them.
 */
import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useMemo } from "react";
import * as THREE from "three";
import { createOpsFleet, updateOpsFleet } from "@/client/airsideOps";
import { createCrew, updateCrew } from "@/client/groundCrew";
import { CART_OFFSETS, createFleet, trailPose, updateFleet, type Pose2 } from "@/client/groundService";
import { useLayout } from "@/client/layout";
import { interpolatedPose } from "@/client/interpolate";
import { useGame } from "@/client/store";
import { publicFile } from "@/client/bundle";
import { GroundCrew } from "./GroundCrew";
import { GSE_LIGHTS } from "./materials";

const VEHICLES = publicFile("/models/vehicles.glb");
useGLTF.preload(VEHICLES, false, true);

/** Blender material name → light material the app animates. */
const LIGHTS: Record<string, THREE.Material> = {
  GSE_Beacon: GSE_LIGHTS.beacon,
  GSE_StrobeRed: GSE_LIGHTS.red,
  GSE_StrobeBlue: GSE_LIGHTS.blue,
};

function cloneVehicle(scene: THREE.Object3D, name: string): THREE.Object3D {
  const source = scene.getObjectByName(name);
  if (!source) throw new Error(`vehicles.glb has no ${name}`);
  const copy = source.clone(true);
  copy.position.set(0, 0, 0);
  copy.visible = false;
  copy.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const light = LIGHTS[(o.material as THREE.Material).name];
    if (light) {
      o.material = light;
      return;
    }
    o.castShadow = true;
  });
  return copy;
}

function place(obj: THREE.Object3D, p: Pose2) {
  obj.position.set(p.x, 0, -p.y);
  obj.rotation.set(0, p.h, 0);
}

export function GroundVehicles() {
  const { scene } = useGLTF(VEHICLES, false, true);
  const { gateIds } = useLayout();
  const fleet = useMemo(() => createFleet(gateIds), [gateIds]);
  const crew = useMemo(() => createCrew(gateIds), [gateIds]);
  const ops = useMemo(() => createOpsFleet(), []);
  const { root, items, opsItems } = useMemo(() => {
    const root = new THREE.Group();
    const items = fleet.map((v) => ({
      v,
      body: cloneVehicle(scene, v.kind),
      carts: v.role === "baggage" ? CART_OFFSETS.map((back) => ({ back, obj: cloneVehicle(scene, "BaggageCart") })) : [],
    }));
    for (const it of items) root.add(it.body, ...it.carts.map((c) => c.obj));
    const opsItems = ops.map((v) => ({ v, body: cloneVehicle(scene, v.kind) }));
    for (const it of opsItems) root.add(it.body);
    return { root, items, opsItems };
  }, [scene, fleet, ops]);

  useFrame(({ clock }, delta) => {
    const { snapshot } = useGame.getState();
    if (!snapshot) return;
    const dt = snapshot.paused ? 0 : Math.min(delta, 0.1) * snapshot.timeScale;
    updateFleet(fleet, snapshot, dt, (id) => interpolatedPose(id));
    updateCrew(crew, fleet, snapshot, dt, (id) => interpolatedPose(id));
    for (const { v, body, carts } of items) {
      const shown = v.status !== "idle";
      body.visible = shown;
      if (shown) place(body, v.pose);
      for (const cart of carts) {
        cart.obj.visible = shown;
        if (shown) place(cart.obj, trailPose(v, cart.back));
      }
    }
    updateOpsFleet(ops, snapshot, dt);
    for (const { v, body } of opsItems) {
      body.visible = v.status !== "idle";
      if (body.visible) place(body, v.pose);
    }
    // Rotating amber beacons read as a quick double pulse; strobes alternate.
    const t = clock.elapsedTime;
    GSE_LIGHTS.beacon.opacity = (t * 1.6) % 1 < 0.3 ? 1 : 0.25;
    const red = (t * 2.5) % 1 < 0.5;
    GSE_LIGHTS.red.opacity = red ? 1 : 0.15;
    GSE_LIGHTS.blue.opacity = red ? 0.15 : 1;
  });

  return (
    <>
      <primitive object={root} />
      <GroundCrew crew={crew} />
    </>
  );
}
