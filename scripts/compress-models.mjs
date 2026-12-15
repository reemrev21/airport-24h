/**
 * Compresses the GLBs Blender writes: duplicate data removed, vertices
 * reordered for the GPU cache, positions and normals quantized
 * (KHR_mesh_quantization) and the buffers meshopt-encoded
 * (EXT_meshopt_compression). The app loads them with useGLTF(path, false, true).
 *
 *     node scripts/compress-models.mjs [file.glb ...]   # default: public/models/*.glb
 *
 * blender/build.py runs this on every model it exports. Files that are already
 * compressed are left alone, so running it twice is harmless.
 *
 * Quantizing positions moves each mesh node's dequantization into its
 * transform (translation and scale). The app only ever repositions the
 * named parents (vehicle roots) or whole models, never a mesh node itself.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS, EXTMeshoptCompression } from "@gltf-transform/extensions";
import { dedup, prune, quantize, reorder } from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder } from "meshoptimizer";

const MODELS = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public", "models");

/**
 * Models spread over kilometres. The terrain keeps float positions: 14 bits
 * over 120 km would lift the flat airfield through the pavement. The town
 * gets 16 bits, about 0.15 m.
 */
const QUANTIZE = {
  "terrain.glb": { pattern: /^NORMAL$/ },
  "town.glb": { quantizePosition: 16, pattern: /^(POSITION|NORMAL)$/ },
};

await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ "meshopt.encoder": MeshoptEncoder, "meshopt.decoder": MeshoptDecoder });

const files = process.argv.length > 2
  ? process.argv.slice(2)
  : fs.readdirSync(MODELS).filter((f) => f.endsWith(".glb")).map((f) => path.join(MODELS, f));

for (const file of files) {
  const before = fs.statSync(file).size;
  const doc = await io.read(file);
  if (doc.getRoot().listExtensionsUsed().some((e) => e.extensionName === EXTMeshoptCompression.EXTENSION_NAME)) {
    console.log(`${path.basename(file)}: already compressed`);
    continue;
  }
  doc.setLogger({ debug() {}, info() {}, warn: console.warn, error: console.error });
  await doc.transform(
    dedup(),
    // Keep empty parents: vehicle roots are looked up by name.
    prune({ keepLeaves: true, keepAttributes: true }),
    reorder({ encoder: MeshoptEncoder, target: "size" }),
    // UVs stay floats: the town's run past 0..1 to repeat the app's window texture.
    quantize({ quantizeNormal: 10, ...(QUANTIZE[path.basename(file)] ?? { quantizePosition: 14, pattern: /^(POSITION|NORMAL)$/ }) }),
  );
  doc
    .createExtension(EXTMeshoptCompression)
    .setRequired(true)
    .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
  await io.write(file, doc);
  const after = fs.statSync(file).size;
  console.log(`${path.basename(file)}: ${(before / 1024).toFixed(0)} KB -> ${(after / 1024).toFixed(0)} KB`);
}
