"use client";
/**
 * The country around the field: rolling terrain with its colour map, the sea,
 * woods and the towns, all built by blender/terrain.py and blender/scenery.py
 * in simulation metres. The airfield itself is a dead-flat patch of the
 * terrain; pavement and grass are drawn on top of it (AirportModel).
 */
import { useGLTF, useTexture } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { effectiveQuality, useGraphics } from "@/client/graphics";
import { publicFile } from "@/client/bundle";
import { bakeMeshes } from "./bakeMeshes";
import { DETAIL, groundLook, sceneLight } from "./materials";

const TERRAIN = publicFile("/models/terrain.glb");
const TREES = publicFile("/models/trees.glb");
const TOWN = publicFile("/models/town.glb");
const SCENERY = publicFile("/models/scenery.json");
const INNER_2K = publicFile("/textures/terrain_inner_2k.webp");
const OUTER_MAP = publicFile("/textures/terrain_outer.webp");
for (const path of [TERRAIN, TREES, TOWN]) useGLTF.preload(path, false, true);

/** Sea level, m: blender/terrain.py SEA. */
const SEA_LEVEL = -3;
/** Trees this close to the field (sim x, y half-extents) cast shadows; the shadow map reaches no further. */
const SHADOW_REACH = { x: 2100, y: 1400 };

/** Colour maps follow the glTF UV convention: v runs down the image. */
function colourMap(t: THREE.Texture): void {
  t.flipY = false;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 16;
  t.needsUpdate = true;
}

function Land() {
  const { scene } = useGLTF(TERRAIN, false, true);
  const quality = useGraphics(effectiveQuality);
  const low = quality === "low";
  // One step from low: fetch the smaller map, so a drop doesn't blank the land while it loads.
  // Not at once: a capable phone starts at medium and is back at high within seconds.
  useEffect(() => {
    if (quality !== "medium") return;
    const timer = setTimeout(() => useTexture.preload([INNER_2K, OUTER_MAP]), 12_000);
    return () => clearTimeout(timer);
  }, [quality]);
  const maps = useTexture(
    [low ? INNER_2K : publicFile("/textures/terrain_inner.webp"), OUTER_MAP],
    (loaded) => loaded.forEach(colourMap),
  );
  const inner = maps[0]!;
  const outer = maps[1]!;
  useLayoutEffect(() => {
    const look = (map: THREE.Texture) =>
      groundLook(new THREE.MeshStandardMaterial({ map, roughness: 1 }), {
        detail: { map: DETAIL.grass, tile: 23, macro: DETAIL.grass, macroTile: 310, strength: { value: 0.7 } },
        // Snow lies on the plain and the slopes, not on crags.
        snow: { from: 0.55, to: 0.8 },
        vary: { color: [1.14, 1.05, 0.8], amount: 0.45, size: 260 },
      });
    const made: THREE.Material[] = [];
    scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.material = look(o.name === "Inner" ? inner : outer);
      made.push(o.material);
      o.receiveShadow = o.name === "Inner";
    });
    return () => made.forEach((m) => m.dispose());
  }, [scene, inner, outer]);
  return <primitive object={scene} />;
}

/** The depth map's sim-metre bounds and scale: blender/terrain.py INNER, SEA_DEPTH_RANGE. */
const SEA_DEPTH = { x0: -6000, y1: 7000, size: 12000, range: 10 };

const SEA_VERTEX = /* glsl */ `
#include <common>
varying vec2 vSeaPos;
`;
const SEA_VERTEX_MAIN = /* glsl */ `
#include <worldpos_vertex>
vSeaPos = (modelMatrix * vec4(position, 1.0)).xz;
`;
const SEA_PARS = /* glsl */ `
#include <common>
uniform sampler2D uRipple;
uniform sampler2D uDepth;
uniform float uTime;
uniform float uWind;
uniform vec3 uSky;
uniform vec3 uShallow;
varying vec2 vSeaPos;
float seaFoam;
vec2 ripple(vec2 uv) {
  return texture2D(uRipple, uv).xy * 2.0 - 1.0;
}
`;
/** Shallows and surf from the depth map; whitecaps further out when it blows. */
const SEA_COLOUR = /* glsl */ `
#include <color_fragment>
{
  vec2 duv = vec2(vSeaPos.x - ${SEA_DEPTH.x0.toFixed(1)}, vSeaPos.y + ${SEA_DEPTH.y1.toFixed(1)}) / ${SEA_DEPTH.size.toFixed(1)};
  vec2 edge = min(duv, 1.0 - duv);
  // Beyond the map the sea is simply deep.
  float mapped = smoothstep(0.0, 0.05, min(edge.x, edge.y));
  float depth = mix(${SEA_DEPTH.range.toFixed(1)}, (texture2D(uDepth, duv).r - 0.1) * ${SEA_DEPTH.range.toFixed(1)}, mapped);
  float chop = texture2D(uRipple, vSeaPos / 23.0 + uTime * vec2(0.03, -0.02)).x * texture2D(uRipple, vSeaPos / 61.0 - uTime * vec2(0.012, 0.02)).y;
  float shallow = 1.0 - smoothstep(0.0, 5.0, depth);
  diffuseColor.rgb = mix(diffuseColor.rgb, uShallow, shallow * 0.75);
  diffuseColor.a = mix(0.93, 0.5, shallow * shallow);
  // Lines of surf run in to the beach and break up as they go.
  float run = sin(depth * 7.0 + uTime * 0.9 + chop * 9.0);
  float surf = smoothstep(0.55, 1.0, run) * (1.0 - smoothstep(0.1, 1.6, depth)) * smoothstep(0.12, 0.3, chop + 0.12);
  float wash = (1.0 - smoothstep(0.0, 0.35, depth)) * (0.45 + 0.9 * chop);
  float caps = smoothstep(0.42 - 0.12 * uWind, 0.5, chop) * (0.12 + 0.6 * uWind) * smoothstep(1.0, 4.0, depth);
  seaFoam = clamp(max(max(surf, wash), caps), 0.0, 1.0);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.96, 0.97), seaFoam);
  diffuseColor.a = mix(diffuseColor.a, 0.95, seaFoam);
}
`;
/** Swell, waves and ripples at three scales, so no one tile's repeat shows. */
const SEA_NORMAL = /* glsl */ `
{
  float seaDist = length(vViewPosition);
  vec2 r = ripple(vSeaPos / 113.0 + uTime * vec2(0.012, 0.007)) * 0.5
    + ripple(vSeaPos.yx / 37.0 + uTime * vec2(-0.02, 0.014)) * 0.35 * (1.0 - smoothstep(400.0, 3000.0, seaDist))
    + ripple(vSeaPos / 870.0 + uTime * vec2(0.002, -0.003)) * 0.6;
  float strength = mix(0.55, 0.12, smoothstep(600.0, 14000.0, seaDist)) * (1.0 + 0.6 * uWind);
  vec3 seaNormal = normalize(vec3(r.x * strength, 1.0, r.y * strength));
  normal = normalize((viewMatrix * vec4(seaNormal, 0.0)).xyz);
}
`;
/** The sky mirrored in the water, more of it the flatter the view. */
const SEA_REFLECT = /* glsl */ `
{
  float facing = max(dot(normal, normalize(vViewPosition)), 0.0);
  float fresnel = (0.03 + 0.97 * pow(1.0 - facing, 5.0)) * (1.0 - seaFoam);
  outgoingLight = mix(outgoingLight, uSky, fresnel * 0.9);
  diffuseColor.a = mix(diffuseColor.a, 1.0, fresnel);
}
#include <opaque_fragment>
`;

const SEA_SKY_BLUE = new THREE.Color("#4f86c6");

function Sea() {
  const maps = useTexture([publicFile("/textures/water_normal.webp"), publicFile("/textures/sea_depth.webp")], (loaded) => {
    const [ripple, depth] = loaded;
    ripple!.wrapS = ripple!.wrapT = THREE.RepeatWrapping;
    ripple!.anisotropy = 8;
    ripple!.needsUpdate = true;
    // Same layout as the terrain colour maps: north at the top.
    depth!.flipY = false;
    depth!.needsUpdate = true;
  });
  const ripple = maps[0]!;
  const depth = maps[1]!;
  const { material, uniforms } = useMemo(() => {
    const uniforms = {
      uRipple: { value: ripple },
      uDepth: { value: depth },
      uTime: { value: 0 },
      uWind: { value: 0 },
      uSky: { value: new THREE.Color("#c4d1d8") },
      uShallow: { value: new THREE.Color("#3f9a94") },
    };
    const material = new THREE.MeshStandardMaterial({
      color: "#173f57",
      roughness: 0.14,
      metalness: 0.1,
      // The seabed's colour shows through in the shallows.
      transparent: true,
    });
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", SEA_VERTEX)
        .replace("#include <worldpos_vertex>", SEA_VERTEX_MAIN);
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", SEA_PARS)
        .replace("#include <color_fragment>", SEA_COLOUR)
        .replace("#include <normal_fragment_maps>", SEA_NORMAL)
        .replace("#include <opaque_fragment>", SEA_REFLECT);
    };
    material.customProgramCacheKey = () => "sea";
    return { material, uniforms };
  }, [ripple, depth]);
  useEffect(() => () => material.dispose(), [material]);
  useFrame(({ scene }, dt) => {
    uniforms.uTime.value += Math.min(dt, 0.1);
    // Weather roughens the water and dulls the glitter.
    uniforms.uWind.value = sceneLight.murk;
    material.roughness = 0.14 + 0.3 * sceneLight.murk;
    const fog = scene.fog as THREE.Fog | null;
    if (fog) uniforms.uSky.value.copy(fog.color).lerp(SEA_SKY_BLUE, 0.5 * (1 - sceneLight.night) * (1 - sceneLight.murk));
  });
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, SEA_LEVEL, 0]} renderOrder={-1} material={material}>
      <planeGeometry args={[120000, 120000]} />
    </mesh>
  );
}

/** [x, y, z, scale, kind, tint]: blender/terrain.py place_trees. */
type Tree = [number, number, number, number, number, number];

function useTrees(): Tree[] | null {
  const [trees, setTrees] = useState<Tree[] | null>(null);
  useEffect(() => {
    let live = true;
    fetch(SCENERY)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: { trees: Tree[] }) => live && setTrees(d.trees))
      // No woods is better than no game.
      .catch(() => live && setTrees([]));
    return () => {
      live = false;
    };
  }, []);
  return trees;
}

function Grove({
  geometry,
  material,
  trees,
  castShadow,
}: {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  trees: Tree[];
  castShadow: boolean;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const p = new THREE.Vector3();
    const s = new THREE.Vector3();
    const c = new THREE.Color();
    trees.forEach(([x, y, z, scale, , tint], i) => {
      // Any turn will do, as long as it is the same one every time.
      q.setFromAxisAngle(up, (x * 12.9898 + y * 78.233) % (Math.PI * 2));
      m.compose(p.set(x, z, -y), q, s.setScalar(scale));
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, c.setRGB(0.78 + 0.34 * tint, 0.82 + 0.3 * tint, 0.74 + 0.22 * tint));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [trees]);
  if (trees.length === 0) return null;
  return <instancedMesh ref={ref} args={[geometry, material, trees.length]} castShadow={castShadow} />;
}

function Woods() {
  const { scene } = useGLTF(TREES, false, true);
  const all = useTrees();
  const low = useGraphics((s) => effectiveQuality(s) === "low");

  const kinds = useMemo(() => {
    const out: THREE.BufferGeometry[] = [];
    for (let k = 0; ; k++) {
      const root = scene.getObjectByName(`Tree${k}`);
      if (!root) break;
      const meshes: THREE.Mesh[] = [];
      root.traverse((o) => {
        if (o instanceof THREE.Mesh) meshes.push(o);
      });
      out.push(bakeMeshes(scene, meshes));
    }
    return out;
  }, [scene]);
  useEffect(() => () => kinds.forEach((g) => g.dispose()), [kinds]);

  const material = useMemo(
    () =>
      groundLook(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), {
        snow: { from: 0.1, to: 0.7, color: "#eef1f3" },
      }),
    [],
  );

  const groves = useMemo(() => {
    if (!all) return [];
    // Half the trees on the lowest setting.
    const trees = low ? all.filter((_, i) => i % 2 === 0) : all;
    return kinds.flatMap((geometry, kind) => {
      const mine = trees.filter((t) => t[4] === kind);
      const near = mine.filter(([x, y]) => Math.abs(x) < SHADOW_REACH.x && Math.abs(y) < SHADOW_REACH.y);
      const far = mine.filter(([x, y]) => !(Math.abs(x) < SHADOW_REACH.x && Math.abs(y) < SHADOW_REACH.y));
      return [
        { key: `${kind}-near`, geometry, trees: near, castShadow: !low },
        { key: `${kind}-far`, geometry, trees: far, castShadow: false },
      ];
    });
  }, [all, kinds, low]);

  return (
    <group>
      {groves.map((g) => (
        <Grove key={g.key} geometry={g.geometry} material={material} trees={g.trees} castShadow={g.castShadow} />
      ))}
    </group>
  );
}

function Town() {
  const { scene } = useGLTF(TOWN, false, true);
  const maps = useTexture([publicFile("/textures/facade.webp"), publicFile("/textures/facade_lit.webp")], (loaded) =>
    loaded.forEach((t) => {
      colourMap(t);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
    }),
  );
  const facade = maps[0]!;
  const lit = maps[1]!;
  const windows = useMemo(() => {
    const seen = new Set<THREE.MeshStandardMaterial>();
    const windows: THREE.MeshStandardMaterial[] = [];
    scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const m = o.material as THREE.MeshStandardMaterial;
      if (seen.has(m)) return;
      seen.add(m);
      if (m.name.startsWith("Facade")) {
        m.map = facade;
        m.emissiveMap = lit;
        m.emissive.set("#ffd9a0");
        m.emissiveIntensity = 0;
        windows.push(m);
      }
      // Roofs take the snow; walls stay clear.
      groundLook(m, { snow: { from: 0.5, to: 0.75 } });
      m.needsUpdate = true;
    });
    return windows;
  }, [scene, facade, lit]);
  useFrame(() => {
    for (const m of windows) m.emissiveIntensity = 1.1 * sceneLight.night;
  });
  return <primitive object={scene} />;
}

/** Plain ground while the terrain loads. */
export function FlatGround() {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.06, 0]} receiveShadow>
      <planeGeometry args={[120000, 120000]} />
      <meshStandardMaterial color="#6b7a4f" roughness={1} />
    </mesh>
  );
}

export function Land3D() {
  return (
    <>
      <Land />
      <Sea />
    </>
  );
}

export function Scenery() {
  return (
    <>
      <Woods />
      <Town />
    </>
  );
}
