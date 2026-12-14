import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { bakeMeshes } from "./bakeMeshes";

function quad(color: string): THREE.Mesh {
  return new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshStandardMaterial({ color }));
}

describe("bakeMeshes", () => {
  it("merges meshes into the root's space with their colours as vertex colours", () => {
    const root = new THREE.Group();
    root.position.set(100, 0, 0); // The root's own placement is not baked in.
    const a = quad("#ff0000");
    const b = quad("#0000ff");
    b.position.set(10, 0, 0);
    b.rotation.y = Math.PI / 2;
    const parent = new THREE.Group();
    parent.position.set(0, 5, 0);
    parent.add(b);
    root.add(a, parent);

    const g = bakeMeshes(root, [a, b]);
    const pos = g.getAttribute("position");
    const nor = g.getAttribute("normal");
    const col = g.getAttribute("color");
    expect(pos.count).toBe(8);
    expect(g.index!.count).toBe(12);
    // b's vertices sit at (10, 5 ± 1, ∓1) and face +x.
    expect(pos.getX(4)).toBeCloseTo(10);
    expect(pos.getY(4)).toBeCloseTo(6);
    expect(nor.getX(4)).toBeCloseTo(1);
    expect(nor.getZ(4)).toBeCloseTo(0);
    // Indices of the second mesh are offset past the first one's vertices.
    expect(Math.min(...Array.from(g.index!.array).slice(6))).toBe(4);
    expect([col.getX(0), col.getZ(0)]).toEqual([1, 0]);
    expect([col.getX(4), col.getZ(4)]).toEqual([0, 1]);
  });

  it("expands quantized attributes to floats", () => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(new Int16Array([0, 0, 0, 32767, 0, 0, 0, 32767, 0]), 3, true));
    geometry.setAttribute("normal", new THREE.BufferAttribute(new Int8Array([0, 0, 127, 0, 0, 127, 0, 0, 127]), 3, true));
    const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial());
    mesh.scale.setScalar(20); // Dequantization lives in the node transform.
    const root = new THREE.Group();
    root.add(mesh);

    const g = bakeMeshes(root, [mesh]);
    expect(g.getAttribute("position").getX(1)).toBeCloseTo(20);
    expect(g.getAttribute("normal").getZ(0)).toBeCloseTo(1);
    expect(g.getAttribute("position").array).toBeInstanceOf(Float32Array);
  });
});
