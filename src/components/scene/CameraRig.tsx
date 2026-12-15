"use client";
import { OrbitControls } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { framing, nextShot, type Shot, shouldCut, TOWER_CAB, TOWER_OUTSIDE } from "@/client/director";
import { interpolatedPose } from "@/client/interpolate";
import { prefersReducedMotion } from "@/client/motion";
import { useGame } from "@/client/store";
import { AIRCRAFT_TYPES } from "@/sim/constants";

const AIRPORT_HOME = new THREE.Vector3(-260, 420, 700);
const AIRPORT_TARGET = new THREE.Vector3(-60, 0, -230);

/**
 * Airport view: free orbit. Tower view: from the cab, tracking the selected
 * aircraft (or the runway). Aircraft view: chase camera behind the selection.
 * Auto: the director picks the aircraft and the shot.
 */
export function CameraRig() {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const mode = useGame((s) => s.camera);
  const controls = useRef<OrbitControlsImpl>(null);
  const look = useRef(new THREE.Vector3(0, 0, 0));
  const chase = useRef(new THREE.Vector3());
  const shot = useRef<Shot | null>(null);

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
    } else if (mode === "follow") {
      camera.fov = 55;
      chase.current.copy(camera.position);
    } else {
      // A fresh cut on entering auto.
      shot.current = null;
    }
    camera.updateProjectionMatrix();
    if (mode !== "auto") useGame.getState().setDirected(null);
  }, [mode, camera]);

  // Development: __camera([x, y, z], [x, y, z]) places the airport view (three.js coordinates).
  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    const w = window as { __camera?: (position: [number, number, number], target: [number, number, number]) => void };
    w.__camera = (position, target) => {
      camera.position.set(...position);
      controls.current?.target.set(...target);
      controls.current?.update();
    };
    return () => {
      delete w.__camera;
    };
  }, [camera]);

  useFrame((state, delta) => {
    if (mode === "airport") return;
    if (mode === "auto") {
      direct(state.clock.elapsedTime, delta);
      return;
    }
    const { selectedId, snapshot } = useGame.getState();
    const pose = selectedId ? interpolatedPose(selectedId) : null;
    const k = 1 - Math.exp(-delta * 4);

    if (mode === "tower") {
      const target = pose ? new THREE.Vector3(pose.x, pose.alt + 5, -pose.y) : new THREE.Vector3(-200, 0, 0);
      look.current.lerp(target, k);
      // Stand at the glass on the side being watched, so no window frame crosses the view.
      const dx = look.current.x - TOWER_CAB[0];
      const dz = look.current.z - TOWER_CAB[2];
      const h = Math.hypot(dx, dz) || 1;
      camera.position.set(TOWER_CAB[0] + (dx / h) * TOWER_OUTSIDE, TOWER_CAB[1], TOWER_CAB[2] + (dz / h) * TOWER_OUTSIDE);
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

  function direct(now: number, delta: number) {
    const { snapshot, setDirected } = useGame.getState();
    if (!snapshot) return;
    const aircraft = snapshot.aircraft;
    let cut = false;
    if (!shot.current || shouldCut(shot.current, aircraft, now)) {
      shot.current = nextShot(shot.current, aircraft, snapshot.runway, now, Math.random, prefersReducedMotion());
      setDirected({ kind: shot.current.kind, subject: shot.current.subject });
      cut = true;
    }
    const s = shot.current;
    const a = s.subject ? aircraft.find((x) => x.id === s.subject) : undefined;
    const p = a ? interpolatedPose(a.id) : null;
    if (s.subject && !p) return; // pose not in yet: hold the last frame
    const f = framing(s, p && a ? { ...p, length: AIRCRAFT_TYPES[a.type].length } : null, now);

    // Hard cuts between shots; moving shots ease along within one.
    if (cut || !f.smooth) chase.current.set(...f.position);
    else chase.current.lerp(new THREE.Vector3(...f.position), 1 - Math.exp(-delta * 3));
    if (cut || !f.smooth) look.current.set(...f.look);
    else look.current.lerp(new THREE.Vector3(...f.look), 1 - Math.exp(-delta * 8));
    camera.position.copy(chase.current);
    camera.lookAt(look.current);
    if (Math.abs(camera.fov - f.fov) > 0.01) {
      camera.fov = cut ? f.fov : THREE.MathUtils.lerp(camera.fov, f.fov, 1 - Math.exp(-delta * 4));
      camera.updateProjectionMatrix();
    }
  }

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
