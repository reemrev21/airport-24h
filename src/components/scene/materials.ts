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
  /** How far airfield lighting is turned up for the weather, 0..1. */
  murk: 0,
  /** Standing water on the pavement, 0 dry … 1 soaked. */
  wet: 0,
};

/** Ground surfaces that whiten under snow; Environment blends their colour. */
function surface(color: string, snow: string, maxCover: number, paved = false) {
  const material = new THREE.MeshStandardMaterial({ color, roughness: DRY_ROUGHNESS });
  return { material, base: new THREE.Color(color), snow: new THREE.Color(snow), maxCover, paved };
}

const DRY_ROUGHNESS = 0.95;

export const SURFACES = {
  /** Open country around the field. */
  ground: surface("#6b7a4f", "#e9edf0", 1),
  /** Mown grass inside the airfield. */
  airfield: surface("#7d8c5c", "#eef1f3", 1),
  /** Runway strip shoulders. */
  shoulder: surface("#5c6157", "#e4e8ea", 0.95),
  /** Runway surface: follows the sim's runway snow, not the ground's. */
  runway: surface("#34373a", "#dfe4e8", 0.9, true),
  /** Taxiways and apron are swept, so only a thin cover shows. */
  taxi: surface("#3e4144", "#c9cfd4", 0.45, true),
  apron: surface("#a3a39c", "#e4e8ea", 0.45, true),
};

/**
 * Sets snow cover (`ground` for grass and pavement, `runway` for the runway
 * itself) and wetness, all 0..1. Wet pavement darkens and turns glossy, so
 * the sun and lights glint off it; snow on top hides the water.
 */
export function applyGround(ground: number, runway: number, wet: number): void {
  for (const [key, s] of Object.entries(SURFACES)) {
    const k = (key === "runway" ? runway : ground) * s.maxCover;
    const w = wet * (1 - k);
    s.material.color.copy(s.base).lerp(s.snow, k).multiplyScalar(1 - (s.paved ? 0.42 : 0.18) * w);
    s.material.roughness = s.paved ? DRY_ROUGHNESS - 0.7 * w : DRY_ROUGHNESS;
  }
}

/**
 * Soft round spot, white in the middle fading to nothing at the rim: glare
 * sprites, light pools and smoke puffs use it as their alpha.
 */
export const GLOW_TEXTURE = (() => {
  const n = 64;
  const data = new Uint8Array(n * n * 4);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const dx = (i + 0.5) / n - 0.5;
      const dy = (j + 0.5) / n - 0.5;
      const r = Math.min(1, Math.hypot(dx, dy) * 2);
      // A bright core with a long, soft falloff.
      const v = Math.max(0, (1 - r) ** 2 * 0.65 + Math.exp(-r * r * 30) * 0.35);
      const o = (j * n + i) * 4;
      data[o] = data[o + 1] = data[o + 2] = 255;
      data[o + 3] = Math.round(v * 255);
    }
  }
  const t = new THREE.DataTexture(data, n, n);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
})();
