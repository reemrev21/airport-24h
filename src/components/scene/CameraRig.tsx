"use client";
import { OrbitControls } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { interpolatedPose } from "@/client/interpolate";
import { useGame } from "@/client/store";
import { AIRCRAFT_TYPES } from "@/sim/constants";
import { TOWER_CAB } from "./AirportModel";

const AIRPORT_HOME = new THREE.Vector3(-260, 420, 700);
const AIRPORT_TARGET = new THREE.Vector3(-60, 0, -230);

/**
 * Airport view: free orbit. Tower view: from the cab, tracking the selected
 * aircraft (or the runway). Aircraft view: chase camera behind the selection.
 */
export function CameraRig() {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const mode = useGame((s) => s.camera);
  const controls = useRef<OrbitControlsImpl>(null);
  const look = useRef(new THREE.Vector3(0, 0, 0));
  const chase = useRef(new THREE.Vector3());

  useEffect(() => {
    if (mode === "airport") {
      camera.fov = 45;
      camera.position.copy(AIRPORT_HOME);
      controls.current?.target.copy(AIRPORT_TARGET);
      controls.current?.update();
    } else if (mode === "tower") {
      camera.fov = 38;
      camera.position.set(...TOWER_CAB);
      look.current.set(0, 0, 0);
    } else {
      camera.fov = 55;
      chase.current.copy(camera.position);
    }
    camera.updateProjectionMatrix();
  }, [mode, camera]);

  useFrame((_, delta) => {
    if (mode === "airport") return;
    const { selectedId, snapshot } = useGame.getState();
    const pose = selectedId ? interpolatedPose(selectedId) : null;
    const k = 1 - Math.exp(-delta * 4);

    if (mode === "tower") {
      const target = pose ? new THREE.Vector3(pose.x, pose.alt + 5, -pose.y) : new THREE.Vector3(-200, 0, 0);
      look.current.lerp(target, k);
      camera.position.set(...TOWER_CAB);
      camera.lookAt(look.current);
      // Zoom like binoculars: keep about 260 m of scene around the target, widening
      // with altitude so airborne traffic keeps the horizon in frame.
      const d = camera.position.distanceTo(look.current);
      const half = pose ? Math.max(130, pose.alt * 1.3) : 130;
      const fov = THREE.MathUtils.radToDeg(2 * Math.atan(half / Math.max(d, 1)));
      camera.fov = THREE.MathUtils.clamp(pose ? fov : 40, 2.5, 50);
      camera.updateProjectionMatrix();
      return;
    }

    if (!pose || !selectedId) return;
    const type = snapshot?.aircraft.find((a) => a.id === selectedId)?.type ?? "A320";
    const L = AIRCRAFT_TYPES[type].length;
    const fwd = new THREE.Vector3(Math.cos(pose.heading), 0, -Math.sin(pose.heading));
    const at = new THREE.Vector3(pose.x, pose.alt + L * 0.15, -pose.y);
    const desired = at.clone().addScaledVector(fwd, -L * 2.6).add(new THREE.Vector3(0, L * 0.7, 0));
    chase.current.lerp(desired, 1 - Math.exp(-delta * 3));
    camera.position.copy(chase.current);
    camera.lookAt(at.addScaledVector(fwd, L));
  });

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enabled={mode === "airport"}
      enableDamping
      dampingFactor={0.08}
      maxPolarAngle={Math.PI / 2 - 0.04}
      minDistance={120}
      maxDistance={26000}
      target={AIRPORT_TARGET.toArray()}
    />
  );
}
