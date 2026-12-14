"use client";
import { useLayoutEffect, useRef } from "react";
import * as THREE from "three";

export type BoxItem = { p: [number, number, number]; s: [number, number, number]; r?: number; c?: string };

/** Many identical boxes in one draw call. Matrices in three.js space. */
export function Boxes({
  items,
  color,
  material,
  castShadow = false,
  shape = "box",
}: {
  items: BoxItem[];
  color?: string;
  /** Shared material in place of `color`. */
  material?: THREE.Material;
  castShadow?: boolean;
  /** Unit box, or a unit-diameter cylinder standing on end. */
  shape?: "box" | "cylinder";
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const col = new THREE.Color();
    items.forEach((it, i) => {
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), it.r ?? 0);
      m.compose(new THREE.Vector3(...it.p), q, new THREE.Vector3(...it.s));
      mesh.setMatrixAt(i, m);
      if (it.c) mesh.setColorAt(i, col.set(it.c));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [items]);
  return (
    <instancedMesh
      ref={ref}
      args={[undefined, material, items.length]}
      castShadow={castShadow}
      receiveShadow
    >
      {shape === "box" ? <boxGeometry /> : <cylinderGeometry args={[0.5, 0.5, 1, 10]} />}
      {!material && (
        <meshStandardMaterial color={items.some((i) => i.c) ? "#ffffff" : color} roughness={0.8} />
      )}
    </instancedMesh>
  );
}
