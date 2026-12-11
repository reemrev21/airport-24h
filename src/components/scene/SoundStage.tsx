"use client";
import { useFrame, useThree } from "@react-three/fiber";
import { useRef } from "react";
import * as THREE from "three";
import { engineState } from "@/client/audio/mix";
import { sound, type EngineSource } from "@/client/audio/soundSystem";
import { toWorld } from "@/client/interpolate";
import { useGame } from "@/client/store";

/** Engines are a few metres above the ground under the wings. */
const ENGINE_HEIGHT = 3;
/** Engine and weather updates per second; the listener follows every frame. */
const RATE = 10;

/**
 * Puts the listener at the camera and feeds the sound system the aircraft
 * engines and the weather. Renders nothing.
 */
export function SoundStage() {
  const camera = useThree((s) => s.camera);
  const since = useRef(0);
  const tmp = useRef({ fwd: new THREE.Vector3(), up: new THREE.Vector3() });

  useFrame((_, dt) => {
    if (!sound.running) return;
    const { fwd, up } = tmp.current;
    camera.getWorldDirection(fwd);
    up.copy(camera.up).applyQuaternion(camera.quaternion);
    const p = camera.position;
    sound.setListener([p.x, p.y, p.z], [fwd.x, fwd.y, fwd.z], [up.x, up.y, up.z]);

    since.current += dt;
    if (since.current < 1 / RATE) return;
    since.current = 0;
    const { snapshot, camera: mode } = useGame.getState();
    if (!snapshot) return;
    const sources: EngineSource[] = snapshot.aircraft.map((a) => ({
      id: a.id,
      type: a.type,
      position: toWorld(a.x, a.y, a.alt + ENGINE_HEIGHT),
      // A paused simulation is a frozen picture: engines fall silent.
      state: snapshot.paused ? { thrust: 0, reverse: false } : engineState(a),
    }));
    sound.updateEngines(sources, [p.x, p.y, p.z]);
    sound.setAmbience(snapshot.weather, mode === "tower");
  });

  return null;
}
