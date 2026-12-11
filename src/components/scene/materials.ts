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

/** Ground vehicle warning lights; GroundVehicles flashes them. */
export const GSE_LIGHTS = {
  beacon: new THREE.MeshBasicMaterial({ color: "#ffb020", transparent: true }),
  red: new THREE.MeshBasicMaterial({ color: "#ff2a2a", transparent: true }),
  blue: new THREE.MeshBasicMaterial({ color: "#2a6bff", transparent: true }),
};

/** Ground surfaces that whiten under snow; Environment blends their colour. */
function surface(color: string, snow: string, maxCover: number) {
  const material = new THREE.MeshStandardMaterial({ color, roughness: 0.95 });
  return { material, base: new THREE.Color(color), snow: new THREE.Color(snow), maxCover };
}

export const SURFACES = {
  /** Open country around the field. */
  ground: surface("#6b7a4f", "#e9edf0", 1),
  /** Mown grass inside the airfield. */
  airfield: surface("#7d8c5c", "#eef1f3", 1),
  /** Runway strip shoulders. */
  shoulder: surface("#5c6157", "#e4e8ea", 0.95),
  /** Runway surface: follows the sim's runway snow, not the ground's. */
  runway: surface("#34373a", "#dfe4e8", 0.9),
  /** Taxiways and apron are swept, so only a thin cover shows. */
  taxi: surface("#3e4144", "#c9cfd4", 0.45),
  apron: surface("#a3a39c", "#e4e8ea", 0.45),
};

/** Sets snow cover: `ground` for grass and pavement, `runway` for the runway itself (0..1). */
export function applySnow(ground: number, runway: number): void {
  for (const [key, s] of Object.entries(SURFACES)) {
    const k = (key === "runway" ? runway : ground) * s.maxCover;
    s.material.color.copy(s.base).lerp(s.snow, k);
  }
}
