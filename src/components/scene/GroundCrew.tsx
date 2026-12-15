"use client";
/**
 * The people on the stands (client/groundCrew): jointed box figures in hi-vis
 * vests, a handful of instanced meshes for the whole apron. Posed every frame
 * from what each worker is doing.
 */
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import type { Worker } from "@/client/groundCrew";
import { sceneLight } from "./materials";

/** A little larger than life, so a figure still reads from the tower. */
const SCALE = 1.12;
const HIP = 0.9;
const SHOULDER = 1.45;
const VESTS = [new THREE.Color("#d8f02a"), new THREE.Color("#ff7a1a")];
const SKIN = ["#e3b591", "#c68d62", "#8f5f3e", "#f0c9a8"].map((c) => new THREE.Color(c));

type Part = "torso" | "head" | "leg" | "arm" | "wand" | "bag";

const root = new THREE.Matrix4();
const joint = new THREE.Matrix4();
const m = new THREE.Matrix4();
const q = new THREE.Quaternion();
const e = new THREE.Euler();
const v = new THREE.Vector3();
const s = new THREE.Vector3();
const NONE = new THREE.Matrix4().makeScale(0, 0, 0);

/** root · translate(pivot) · rotate · translate(offset) · scale(size). */
function limb(pivot: [number, number, number], rot: [number, number, number], offset: [number, number, number], size: [number, number, number]) {
  joint.compose(v.set(...pivot), q.setFromEuler(e.set(rot[0], rot[1], rot[2], "ZXY")), s.set(1, 1, 1));
  m.compose(v.set(...offset), q.identity(), s.set(...size));
  return m.premultiply(joint).premultiply(root);
}

/** Glows in its own (per-figure) colour after dark. */
function vestMaterial(): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.7, emissive: "#ffffff", emissiveIntensity: 0 });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <emissivemap_fragment>",
      "#include <emissivemap_fragment>\n#ifdef USE_COLOR\ntotalEmissiveRadiance *= vColor.rgb;\n#endif",
    );
  };
  material.customProgramCacheKey = () => "crew-vest";
  return material;
}

export function GroundCrew({ crew }: { crew: Worker[] }) {
  const { group, parts } = useMemo(() => {
    const group = new THREE.Group();
    const box = new THREE.BoxGeometry();
    const make = (count: number, material: THREE.Material, geometry: THREE.BufferGeometry = box, shadow = false) => {
      const mesh = new THREE.InstancedMesh(geometry, material, count);
      mesh.castShadow = shadow;
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      for (let i = 0; i < count; i++) mesh.setMatrixAt(i, NONE);
      group.add(mesh);
      return mesh;
    };
    const n = crew.length;
    const parts: Record<Part, THREE.InstancedMesh> = {
      // The vest glows a little, as retroreflective tape does under the floodlights.
      torso: make(n, vestMaterial(), box, true),
      head: make(n, new THREE.MeshStandardMaterial({ roughness: 0.8 }), new THREE.SphereGeometry(0.5, 10, 8)),
      leg: make(n * 2, new THREE.MeshStandardMaterial({ color: "#1d2430", roughness: 0.9 }), box, true),
      arm: make(n * 2, new THREE.MeshStandardMaterial({ roughness: 0.8 })),
      wand: make(n * 2, new THREE.MeshBasicMaterial({ color: new THREE.Color("#ff5a14").multiplyScalar(3) })),
      bag: make(n, new THREE.MeshStandardMaterial({ roughness: 0.85 })),
    };
    const bags = ["#27303a", "#5a2a2a", "#2f4a3a", "#3a3558", "#6b5a3c"];
    crew.forEach((w, i) => {
      parts.torso.setColorAt(i, VESTS[w.vest]!);
      parts.head.setColorAt(i, SKIN[i % SKIN.length]!);
      parts.arm.setColorAt(i * 2, VESTS[w.vest]!);
      parts.arm.setColorAt(i * 2 + 1, VESTS[w.vest]!);
      parts.bag.setColorAt(i, new THREE.Color(bags[i % bags.length]));
    });
    return { group, parts };
  }, [crew]);

  useEffect(
    () => () => {
      for (const mesh of Object.values(parts)) {
        mesh.geometry.dispose();
        (mesh.material as THREE.Material).dispose();
        mesh.dispose();
      }
    },
    [parts],
  );

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    (parts.torso.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.3 * Math.max(sceneLight.night, sceneLight.murk * 0.5);
    crew.forEach((w, i) => {
      const hide = (part: Part, k = 1) => {
        for (let j = 0; j < k; j++) parts[part].setMatrixAt(i * k + j, NONE);
      };
      if (!w.shown) {
        hide("torso");
        hide("head");
        hide("leg", 2);
        hide("arm", 2);
        hide("wand", 2);
        hide("bag");
        return;
      }
      const moving = w.action === "walk" || w.action === "carry";
      // One stride every 1.5 m; a slight bob with it.
      const gait = moving ? Math.sin((w.stride / 1.5) * Math.PI * 2) : 0;
      const bob = moving ? 0.02 * Math.cos((w.stride / 1.5) * Math.PI * 4) : 0;
      const bend = w.action === "work" ? 0.35 + 0.15 * Math.sin(t * 2.1 + i) : w.action === "carry" ? 0.12 : 0;
      root.compose(v.set(w.x, bob, -w.y), q.setFromEuler(e.set(0, w.h, 0, "XYZ")), s.setScalar(SCALE));

      // Figure axes: x forward, y up, z to its right. Rotation about z swings fore and aft.
      parts.leg.setMatrixAt(i * 2, limb([0, HIP, -0.1], [0, 0, gait * 0.55], [0, -HIP / 2, 0], [0.17, HIP, 0.17]));
      parts.leg.setMatrixAt(i * 2 + 1, limb([0, HIP, 0.1], [0, 0, -gait * 0.55], [0, -HIP / 2, 0], [0.17, HIP, 0.17]));
      parts.torso.setMatrixAt(i, limb([0, HIP, 0], [0, 0, -bend], [0, 0.3, 0], [0.25, 0.62, 0.42]));
      parts.head.setMatrixAt(i, limb([0, HIP, 0], [0, 0, -bend], [0.02, 0.76, 0], [0.24, 0.26, 0.24]));

      // Arms hang at 0; `fore` lifts them forward, `out` lifts them sideways (overhead at π).
      let fore = [-gait * 0.45, gait * 0.45];
      let out = [0, 0];
      let wands = false;
      if (w.action === "carry") fore = [0.95, 0.95];
      else if (w.action === "work") fore = [1.0 + 0.35 * Math.sin(t * 2.1 + i), 1.0 + 0.35 * Math.sin(t * 2.1 + i + 1.7)];
      else if (w.action === "wave") {
        // "Come ahead": both wands beckon from shoulder height up past the head.
        const a = 2.1 + 0.7 * Math.sin(t * 5.2);
        out = [a, a];
        fore = [0.25, 0.25];
        wands = true;
      } else if (w.action === "stop") {
        // Wands crossed overhead.
        out = [3.45, 3.45];
        wands = true;
      }
      const lean = Math.sin(bend) * 0.55;
      for (const side of [0, 1] as const) {
        const z = side === 0 ? -0.27 : 0.27;
        const rot: [number, number, number] = [side === 0 ? out[side]! : -out[side]!, 0, fore[side]! - bend];
        const pivot: [number, number, number] = [lean, SHOULDER - (1 - Math.cos(bend)) * 0.55, z];
        parts.arm.setMatrixAt(i * 2 + side, limb(pivot, rot, [0, -0.3, 0], [0.12, 0.62, 0.12]));
        if (wands) parts.wand.setMatrixAt(i * 2 + side, limb(pivot, rot, [0, -0.85, 0], [0.07, 0.5, 0.07]));
        else parts.wand.setMatrixAt(i * 2 + side, NONE);
      }
      if (w.action === "carry") parts.bag.setMatrixAt(i, limb([0, 0, 0], [0, 0, 0], [0.42, 1.02, 0], [0.34, 0.42, 0.62]));
      else parts.bag.setMatrixAt(i, NONE);
    });
    for (const mesh of Object.values(parts)) mesh.instanceMatrix.needsUpdate = true;
  });

  return <primitive object={group} />;
}
