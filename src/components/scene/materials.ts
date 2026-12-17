/**
 * Materials whose look follows the time of day. Environment updates them each
 * frame; models just reference them.
 */
import * as THREE from "three";
import { RUNWAY } from "@/sim/airport";
import { publicFile } from "@/client/bundle";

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
  /** Apron floodlight lenses under the terminal roof edge. */
  flood: lamp("#ffe9c4"),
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

/** A texture from public/textures; an empty one on the server, where nothing is drawn. */
function load(path: string, onLoad?: () => void): THREE.Texture {
  if (typeof document === "undefined") return new THREE.Texture();
  const t = new THREE.TextureLoader().load(path, onLoad);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/**
 * State every ground material's shader reads. `uCover` and `uWet` follow
 * applyGround; `uDetailOn` turns to 1 once the detail textures have loaded.
 */
export const groundUniforms = {
  uCover: { value: 0 },
  uWet: { value: 0 },
  uDetailOn: { value: 0 },
};

let pending = 0;
function detail(path: string): THREE.Texture {
  pending++;
  return load(path, () => {
    if (--pending === 0) groundUniforms.uDetailOn.value = 1;
  });
}

/**
 * Grey tiling textures, 0.5 = no change, multiplied over a surface's colour
 * by world position (blender/textures.py).
 */
export const DETAIL = {
  asphalt: detail(publicFile("/textures/asphalt.webp")),
  concrete: detail(publicFile("/textures/concrete.webp")),
  grass: detail(publicFile("/textures/grass.webp")),
  /** Runway rubber and patching: u along the runway, v across. */
  runway: detail(publicFile("/textures/runway.webp")),
};

interface GroundLook {
  /** Fine texture and the metres one tile covers; `macro` adds the same kind of mottling at a larger scale. */
  detail?: { map: THREE.Texture; tile: number; macro: THREE.Texture; macroTile: number; strength?: { value: number } };
  /** A map stretched once over a rectangle of ground: three.js x, z of one corner, then its size. */
  wear?: { map: THREE.Texture; rect: [number, number, number, number] };
  /** Lying snow from `uCover` on faces that look up: world-normal y where it starts and where it is full. */
  snow?: { from: number; to: number; color?: string };
  /**
   * Broad irregular patches tinted by `color` (multiplied in, up to `amount`):
   * dry grass, stained concrete. `size` is roughly a patch's width in metres.
   */
  vary?: { color: [number, number, number]; amount: number; size: number };
  /** Mowing stripes running east–west: alternate bands `width` metres wide, `amount` apart in brightness. */
  stripes?: { width: number; amount: number };
}

/**
 * Adds world-space detail, wear and snow to a standard material. The texture
 * follows the ground, not the mesh, so neighbouring slabs line up whatever
 * their size or instancing.
 */
export function groundLook<T extends THREE.MeshStandardMaterial>(material: T, look: GroundLook): T {
  const uniforms: Record<string, THREE.IUniform> = { ...groundUniforms };
  const defines: Record<string, string> = {};
  if (look.detail) {
    defines.GROUND_DETAIL = "";
    uniforms.uDetail = { value: look.detail.map };
    uniforms.uMacro = { value: look.detail.macro };
    uniforms.uDetailScale = { value: new THREE.Vector2(1 / look.detail.tile, 1 / look.detail.macroTile) };
    uniforms.uDetailStrength = look.detail.strength ?? { value: 1 };
  }
  if (look.wear) {
    defines.GROUND_WEAR = "";
    uniforms.uWear = { value: look.wear.map };
    uniforms.uWearRect = { value: new THREE.Vector4(...look.wear.rect) };
    uniforms.uDetailStrength ??= { value: 1 };
  }
  if (look.vary) {
    defines.GROUND_VARY = "";
    uniforms.uVaryMap = { value: DETAIL.grass };
    uniforms.uVary = { value: new THREE.Vector2(1 / (look.vary.size * 5), look.vary.amount) };
    uniforms.uVaryColor = { value: new THREE.Color(...look.vary.color) };
    uniforms.uDetailStrength ??= { value: 1 };
  }
  if (look.stripes) {
    defines.GROUND_STRIPES = "";
    uniforms.uStripes = { value: new THREE.Vector2(look.stripes.width, look.stripes.amount) };
    uniforms.uDetailStrength ??= { value: 1 };
  }
  if (look.snow) {
    defines.GROUND_SNOW = "";
    uniforms.uSnowSlope = { value: new THREE.Vector2(look.snow.from, look.snow.to) };
    uniforms.uSnowColor = { value: new THREE.Color(look.snow.color ?? "#e9edf0") };
  }
  material.defines = { ...material.defines, ...defines };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vGroundPos;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        {
          vec4 gp = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            gp = instanceMatrix * gp;
          #endif
          vGroundPos = (modelMatrix * gp).xyz;
        }`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vGroundPos;
        uniform float uCover;
        uniform float uWet;
        uniform float uDetailOn;
        uniform float uDetailStrength;
        uniform sampler2D uDetail;
        uniform sampler2D uMacro;
        uniform vec2 uDetailScale;
        uniform sampler2D uWear;
        uniform vec4 uWearRect;
        uniform vec2 uSnowSlope;
        uniform vec3 uSnowColor;
        uniform sampler2D uVaryMap;
        uniform vec2 uVary;
        uniform vec3 uVaryColor;
        uniform vec2 uStripes;`,
      )
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
        #ifdef GROUND_DETAIL
        {
          // Fine grain up close, broad mottling at any distance; each is 1 on average.
          float fine = texture2D(uDetail, vGroundPos.xz * uDetailScale.x).g * 2.0;
          float broad = texture2D(uMacro, vGroundPos.xz * uDetailScale.y + 0.37).g * 2.0;
          diffuseColor.rgb *= mix(1.0, fine * broad, uDetailStrength * uDetailOn);
        }
        #endif
        #ifdef GROUND_WEAR
        {
          vec2 wuv = (vGroundPos.xz - uWearRect.xy) / uWearRect.zw;
          diffuseColor.rgb *= mix(1.0, texture2D(uWear, wuv).g * 2.0, uDetailStrength * uDetailOn);
        }
        #endif
        #ifdef GROUND_VARY
        {
          // Two scales of the same noise, turned off the texture grid, so no patch repeats in view.
          vec2 q = mat2(0.8, -0.6, 0.6, 0.8) * vGroundPos.xz * uVary.x;
          float a = texture2D(uVaryMap, q).g;
          float b = texture2D(uVaryMap, q * 0.23 + 0.61).g;
          float patchy = smoothstep(0.42, 0.6, a * 0.55 + b * 0.45);
          diffuseColor.rgb *= mix(vec3(1.0), uVaryColor, patchy * uVary.y * uDetailStrength * uDetailOn);
        }
        #endif
        #ifdef GROUND_STRIPES
        {
          float c = vGroundPos.z / uStripes.x * 0.5;
          float band = smoothstep(0.42, 0.58, abs(fract(c) - 0.5) * 2.0);
          // Fades out where a band is thinner than a pixel, instead of shimmering.
          float fade = 1.0 - smoothstep(0.15, 0.5, fwidth(c));
          diffuseColor.rgb *= 1.0 + uStripes.y * (band - 0.5) * fade * uDetailStrength * uDetailOn;
        }
        #endif
        #ifdef GROUND_SNOW
        {
          vec3 up = inverseTransformDirection(normal, viewMatrix);
          float lying = uCover * smoothstep(uSnowSlope.x, uSnowSlope.y, up.y);
          diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 - 0.18 * uWet), uSnowColor, lying);
        }
        #endif`,
      );
  };
  return material;
}

interface WallLook {
  /** Profiled cladding: metres from one rib to the next, and how dark the gap between ribs is. */
  ribs?: { pitch: number; depth: number };
  /** Rain streaks and mottling, 0..1. */
  weathering: number;
  /** Splash-back dirt along the foot of the wall, 0..1. */
  grime: number;
}

/**
 * Gives a plain-coloured building surface some life without UVs: cladding
 * ribs that run up walls and down roof slopes, rain streaks, dirt at the
 * foot, and lying snow on what faces up. All from world position.
 */
export function wallLook<T extends THREE.MeshStandardMaterial>(material: T, look: WallLook): T {
  const uniforms: Record<string, THREE.IUniform> = {
    uCover: groundUniforms.uCover,
    uDetailOn: groundUniforms.uDetailOn,
    uWallNoise: { value: DETAIL.grass },
    uWall: { value: new THREE.Vector4(look.ribs?.pitch ?? 1, look.ribs?.depth ?? 0, look.weathering, look.grime) },
  };
  material.defines = { ...material.defines, WALL_LOOK: "", ...(look.ribs ? { WALL_RIBS: "" } : {}) };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWallPos;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvWallPos = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vWallPos;
        uniform float uCover;
        uniform float uDetailOn;
        uniform sampler2D uWallNoise;
        uniform vec4 uWall;`,
      )
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
        {
          vec3 wn = inverseTransformDirection(normal, viewMatrix);
          // Which way the surface faces on the map; flat roofs have no such direction.
          float tilt = length(wn.xz);
          vec2 out2 = tilt > 0.04 ? wn.xz / tilt : vec2(1.0, 0.0);
          float sloped = smoothstep(0.04, 0.12, tilt);
          float upright = smoothstep(0.3, 0.75, tilt);
          // u runs along the wall (or across the slope), v down it.
          float u = dot(vWallPos.xz, vec2(-out2.y, out2.x));
          float v = mix(dot(vWallPos.xz, out2), vWallPos.y, upright);
          float shade = 1.0;
          #ifdef WALL_RIBS
          {
            float c = u / uWall.x;
            float gap = smoothstep(0.62, 0.9, abs(fract(c) - 0.5) * 2.0);
            float fade = 1.0 - smoothstep(0.2, 0.6, fwidth(c));
            shade *= 1.0 - uWall.y * gap * fade * sloped;
          }
          #endif
          float streak = texture2D(uWallNoise, vec2(u / 7.0, v / 55.0)).g;
          float mottle = texture2D(uWallNoise, vec2(u, v) / 19.0 + 0.31).g;
          shade *= 1.0 + uWall.z * ((streak - 0.5) * 0.7 + (mottle - 0.5) * 0.5);
          shade *= 1.0 - uWall.w * upright * (1.0 - smoothstep(0.1, 2.2, vWallPos.y)) * (0.35 + mottle);
          diffuseColor.rgb *= mix(1.0, shade, uDetailOn);
          float lying = uCover * smoothstep(0.5, 0.78, wn.y);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.914, 0.929, 0.941), lying);
        }`,
      );
  };
  return material;
}

/** Ground surfaces that whiten under snow; Environment blends their colour. */
function surface(
  color: string,
  snow: string,
  maxCover: number,
  paved: boolean,
  texture: { map: THREE.Texture; tile: number; macro?: THREE.Texture },
  wear?: GroundLook["wear"],
  extra?: Pick<GroundLook, "vary" | "stripes">,
) {
  /** Snow smooths the texture away. */
  const strength = { value: 1 };
  const material = groundLook(new THREE.MeshStandardMaterial({ color, roughness: DRY_ROUGHNESS }), {
    detail: { map: texture.map, tile: texture.tile, macro: texture.macro ?? DETAIL.asphalt, macroTile: 190, strength },
    wear,
    ...extra,
  });
  return { material, base: new THREE.Color(color), snow: new THREE.Color(snow), maxCover, paved, strength };
}

const DRY_ROUGHNESS = 0.95;
const RUNWAY_LENGTH = RUNWAY.endX - RUNWAY.thresholdX;

export const SURFACES = {
  /** Mown grass inside the airfield. */
  airfield: surface("#7d8c5c", "#eef1f3", 1, false, { map: DETAIL.grass, tile: 16, macro: DETAIL.grass }, undefined, {
    // Sun-dried patches, and the mower's passes.
    vary: { color: [1.2, 1.06, 0.7], amount: 0.6, size: 120 },
    stripes: { width: 9, amount: 0.09 },
  }),
  /** Runway strip shoulders. */
  shoulder: surface("#5c6157", "#e4e8ea", 0.95, false, { map: DETAIL.asphalt, tile: 11 }),
  /** Runway surface: follows the sim's runway snow, not the ground's. */
  runway: surface("#34373a", "#dfe4e8", 0.9, true, { map: DETAIL.asphalt, tile: 9 }, {
    map: DETAIL.runway,
    rect: [RUNWAY.thresholdX, -RUNWAY.width / 2, RUNWAY_LENGTH, RUNWAY.width],
  }),
  /** Taxiways and apron are swept, so only a thin cover shows. */
  taxi: surface("#3e4144", "#c9cfd4", 0.45, true, { map: DETAIL.asphalt, tile: 9 }, undefined, {
    // Older, bleached stretches between resurfaced ones.
    vary: { color: [1.22, 1.2, 1.16], amount: 0.5, size: 90 },
  }),
  apron: surface("#a3a39c", "#e4e8ea", 0.45, true, { map: DETAIL.concrete, tile: 30 }, undefined, {
    // Fuel, oil and tyre staining.
    vary: { color: [0.74, 0.73, 0.71], amount: 0.7, size: 45 },
  }),
};

/**
 * Sets snow cover (`ground` for grass, pavement and the country around;
 * `runway` for the runway itself) and wetness, all 0..1. Wet pavement darkens
 * and turns glossy, so the sun and lights glint off it; snow on top hides the
 * water.
 */
export function applyGround(ground: number, runway: number, wet: number): void {
  groundUniforms.uCover.value = ground;
  groundUniforms.uWet.value = wet;
  for (const [key, s] of Object.entries(SURFACES)) {
    const k = (key === "runway" ? runway : ground) * s.maxCover;
    const w = wet * (1 - k);
    s.material.color.copy(s.base).lerp(s.snow, k).multiplyScalar(1 - (s.paved ? 0.42 : 0.18) * w);
    s.material.roughness = s.paved ? DRY_ROUGHNESS - 0.7 * w : DRY_ROUGHNESS;
    s.strength.value = 1 - 0.8 * k;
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
