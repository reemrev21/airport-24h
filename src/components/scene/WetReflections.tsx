"use client";
/**
 * Reflections of lights in wet pavement: a soft streak on the ground under
 * each light, stretched toward the viewer the way a lamp smears across a
 * rain-soaked runway. The streaks turn to face the camera in the vertex
 * shader, so one instanced draw covers a whole set of lamps.
 */
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { LAMPS, sceneLight } from "./materials";

const vertexShader = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
#include <logdepthbuf_pars_vertex>
attribute vec3 iPos;
attribute vec3 iColor;
uniform float uY;
varying vec2 vUv;
varying vec3 vColor;
void main() {
  vec2 d = cameraPosition.xz - iPos.xz;
  float dist = max(length(d), 1.0);
  d /= dist;
  vec2 n = vec2(-d.y, d.x);
  // The flatter the view, the longer the smear.
  float h = max(cameraPosition.y - uY, 1.0);
  float graze = dist / (dist + h * 3.0);
  float len = (6.0 + 0.1 * dist) * graze;
  float width = 0.5 + 0.0022 * dist;
  vec2 xz = iPos.xz + d * position.x * len + n * position.y * width;
  vUv = position.xy;
  vColor = iColor;
  vec4 mvPosition = viewMatrix * vec4(xz.x, uY, xz.y, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
  #include <fog_vertex>
}
`;

const fragmentShader = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
uniform vec3 uColor;
uniform float uGain;
varying vec2 vUv;
varying vec3 vColor;
void main() {
  #include <logdepthbuf_fragment>
  float across = exp(-vUv.y * vUv.y * 3.5);
  float along = smoothstep(0.0, 0.05, vUv.x) * pow(1.0 - vUv.x, 1.7);
  vec3 col = uColor * vColor * uGain * across * along;
  #ifdef USE_FOG
    // Light added on top fades into the murk rather than tinting toward it.
    col *= 1.0 - smoothstep(fogNear, fogFar, vFogDepth);
  #endif
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/** Streaks drawn at height `y`; per-streak position and colour live in `pos` and `color`. */
export interface StreakField {
  mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  pos: THREE.InstancedBufferAttribute;
  color: THREE.InstancedBufferAttribute;
  uniforms: { uColor: { value: THREE.Color }; uGain: { value: number }; uY: { value: number } };
  dispose(): void;
}

export function createStreakField(capacity: number, y: number, color = new THREE.Color(1, 1, 1)): StreakField {
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3),
  );
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  const pos = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
  const col = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
  pos.setUsage(THREE.DynamicDrawUsage);
  col.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute("iPos", pos);
  geometry.setAttribute("iColor", col);
  geometry.instanceCount = 0;
  const uniforms = THREE.UniformsUtils.merge([
    THREE.UniformsLib.fog,
    { uColor: { value: null }, uGain: { value: 0 }, uY: { value: y } },
  ]) as StreakField["uniforms"];
  // Shared, live colour (merge would have copied it).
  uniforms.uColor.value = color;
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    fog: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  return {
    mesh,
    pos,
    color: col,
    uniforms,
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}

/** Wetness gain for airfield lamps: faint by day, strong at night and in murk. */
export function lampReflectionGain(): number {
  return sceneLight.wet * (0.05 + 0.32 * Math.max(sceneLight.night, sceneLight.murk));
}

/** Reflections of a fixed set of airfield lamps (three.js positions, optional per-lamp colour). */
export function LampReflections({
  items,
  lamp,
}: {
  items: Array<{ p: [number, number, number]; c?: string }>;
  lamp: (typeof LAMPS)[keyof typeof LAMPS];
}) {
  const field = useMemo(() => {
    const f = createStreakField(items.length, 0.27, lamp.material.color);
    const c = new THREE.Color();
    items.forEach((it, i) => {
      f.pos.setXYZ(i, it.p[0], 0, it.p[2]);
      c.set(it.c ?? "#ffffff");
      f.color.setXYZ(i, c.r, c.g, c.b);
    });
    f.mesh.geometry.instanceCount = items.length;
    return f;
  }, [items, lamp]);
  useEffect(() => () => field.dispose(), [field]);

  useFrame(() => {
    const gain = lampReflectionGain();
    field.mesh.visible = gain > 0.004;
    field.uniforms.uGain.value = gain;
  });

  return <primitive object={field.mesh} />;
}
