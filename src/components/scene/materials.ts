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

/** An HDR colour: `hex` scaled past 1 so post-processing bloom picks it up. */
function hdr(hex: string, gain: number): THREE.Color {
  return new THREE.Color(hex).multiplyScalar(gain);
}

/** Navigation lights are unlit and brighter than white, so they read (and glow) at any light level. */
export const NAV_LIGHTS = {
  port: new THREE.MeshBasicMaterial({ color: hdr("#ff2a2a", 4) }),
  starboard: new THREE.MeshBasicMaterial({ color: hdr("#2aff6a", 3) }),
  /** Anti-collision beacon; Environment blinks it. */
  beacon: new THREE.MeshBasicMaterial({ color: hdr("#ff3030", 5), transparent: true }),
  /** Steady red obstruction light on the tower mast. */
  obstruction: new THREE.MeshBasicMaterial({ color: hdr("#ff2020", 4) }),
};

/** Ground vehicle warning lights; GroundVehicles flashes them (dim phases stay below bloom). */
export const GSE_LIGHTS = {
  beacon: new THREE.MeshBasicMaterial({ color: hdr("#ffb020", 3), transparent: true }),
  red: new THREE.MeshBasicMaterial({ color: hdr("#ff2a2a", 3), transparent: true }),
  blue: new THREE.MeshBasicMaterial({ color: hdr("#2a6bff", 3), transparent: true }),
};

/**
 * Airfield lighting. Unlit; Environment turns the brightness up at night and
 * in poor visibility. Per-instance colours tint the approach set.
 */
function lamp(hex: string) {
  return { material: new THREE.MeshBasicMaterial({ color: hex }), base: new THREE.Color(hex) };
}

export const LAMPS = {
  /** Runway edge lights. */
  runway: lamp("#fff1c4"),
  /** Approach bars, threshold (green) and end (red) lights: white base, coloured per instance. */
  approach: lamp("#ffffff"),
  /** Taxiway edge lights. */
  taxi: lamp("#3f7bff"),
};

/** Multiplies every lamp's base colour by `level` (1 = plain colour). */
export function setLampLevel(level: number): void {
  for (const l of Object.values(LAMPS)) l.material.color.copy(l.base).multiplyScalar(level);
}

/** Lighting state Environment shares with the post-processing each frame. */
export const sceneLight = {
  /** 0 by day … 1 at night. */
  night: 0,
  /** Lightning flash, 1 at the strike and fading. */
  flash: 0,
  /**
   * Whether a post-processing chain tone-maps HDR light. Without one, lamps
   * are kept near their plain colour, which tone mapping would wash to white.
   */
  hdr: false,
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
