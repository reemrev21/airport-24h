import * as THREE from "three";

const WHITE = new THREE.Color(1, 1, 1);

/**
 * Merges `meshes` (descendants of `root`) into one geometry in `root`'s space,
 * each mesh's material colour baked into a vertex colour, so a far-away model
 * draws with one call and one material. Quantized (normalized integer)
 * attributes are expanded to floats.
 */
export function bakeMeshes(root: THREE.Object3D, meshes: readonly THREE.Mesh[]): THREE.BufferGeometry {
  root.updateWorldMatrix(true, true);
  const toRoot = root.matrixWorld.clone().invert();

  let vertexCount = 0;
  let indexCount = 0;
  for (const { geometry } of meshes) {
    const count = geometry.getAttribute("position").count;
    vertexCount += count;
    indexCount += geometry.index ? geometry.index.count : count;
  }

  const position = new Float32Array(vertexCount * 3);
  const normal = new Float32Array(vertexCount * 3);
  const color = new Float32Array(vertexCount * 3);
  const index = vertexCount > 65535 ? new Uint32Array(indexCount) : new Uint16Array(indexCount);

  const matrix = new THREE.Matrix4();
  const normalMatrix = new THREE.Matrix3();
  const v = new THREE.Vector3();
  let vertexOffset = 0;
  let indexOffset = 0;
  for (const mesh of meshes) {
    const { geometry } = mesh;
    const pos = geometry.getAttribute("position");
    const nor = geometry.getAttribute("normal");
    const material = mesh.material as THREE.Material & { color?: THREE.Color };
    const c = material.color ?? WHITE;
    matrix.multiplyMatrices(toRoot, mesh.matrixWorld);
    normalMatrix.getNormalMatrix(matrix);
    for (let i = 0; i < pos.count; i++) {
      const o = (vertexOffset + i) * 3;
      v.fromBufferAttribute(pos, i).applyMatrix4(matrix).toArray(position, o);
      if (nor) v.fromBufferAttribute(nor, i).applyMatrix3(normalMatrix).normalize().toArray(normal, o);
      c.toArray(color, o);
    }
    if (geometry.index) {
      for (let i = 0; i < geometry.index.count; i++) index[indexOffset + i] = geometry.index.getX(i) + vertexOffset;
      indexOffset += geometry.index.count;
    } else {
      for (let i = 0; i < pos.count; i++) index[indexOffset + i] = vertexOffset + i;
      indexOffset += pos.count;
    }
    vertexOffset += pos.count;
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(position, 3));
  out.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
  out.setAttribute("color", new THREE.BufferAttribute(color, 3));
  out.setIndex(new THREE.BufferAttribute(index, 1));
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}
