/**
 * Materials whose look follows the time of day. Environment updates them each
 * frame; models just reference them.
 */
import * as THREE from "three";

/** Terminal curtain wall: lit from inside after dusk. */
export const terminalGlass = new THREE.MeshStandardMaterial({
  color: "#5f7d8f",
  metalness: 0.6,
  roughness: 0.15,
  emissive: "#ffd79a",
  emissiveIntensity: 0,
});

/** Tower cab glazing: one-sided, so the controller's view from inside is clear. */
export const towerGlass = new THREE.MeshStandardMaterial({
  color: "#29485a",
  metalness: 0.7,
  roughness: 0.1,
  emissive: "#b8d4ff",
  emissiveIntensity: 0,
});

/** Navigation lights are unlit so they read at any light level. */
export const NAV_LIGHTS = {
  port: new THREE.MeshBasicMaterial({ color: "#ff2a2a" }),
  starboard: new THREE.MeshBasicMaterial({ color: "#2aff6a" }),
  /** Anti-collision beacon; Environment blinks it. */
  beacon: new THREE.MeshBasicMaterial({ color: "#ff3030", transparent: true }),
  /** Steady red obstruction light on the tower mast. */
  obstruction: new THREE.MeshBasicMaterial({ color: "#ff2020" }),
};
