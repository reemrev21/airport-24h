// Writes src/data/licenses.json, which the licences page (/licenses) lists: the notices of
// everything the site ships that is someone else's work — the packages it is built from and
// the B612 typeface. The models, textures and sounds are the project's own (blender/,
// src/client/audio) and need none.
// Run after changing dependencies: npm run licenses
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

let listed = "";
try {
  listed = execFileSync("npm", ["ls", "--omit=dev", "--all", "--parseable"], { cwd: root, encoding: "utf8" });
} catch (e) {
  listed = e.stdout ?? ""; // npm exits non-zero over peer warnings but still lists
}

const seen = new Map();
for (const dir of listed.split("\n").filter((d) => d.includes("node_modules"))) {
  const pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
  const id = `${pkg.name} ${pkg.version}`;
  // Per-machine binaries of the build and the server; nothing of them reaches a player.
  if (seen.has(id) || /^@(img|next)\/(sharp|swc)-/.test(pkg.name)) continue;
  const file = readdirSync(dir).find((f) => /^(licen[sc]e|copying)(\.|$)/i.test(f));
  const license = typeof pkg.license === "string" ? pkg.license : (pkg.license?.type ?? "see package");
  const text = file ? readFileSync(join(dir, file), "utf8").trim() : `Licensed under ${license}. No licence file ships with the package.`;
  const url = (pkg.homepage ?? pkg.repository?.url ?? "").replace(/^git\+/, "").replace(/^git:/, "https:").replace(/\.git$/, "");
  seen.set(id, { name: pkg.name, version: pkg.version, license, url: /^https?:/.test(url) ? url : null, text });
}

const font = join(root, "scripts/licenses/B612-OFL.txt");
if (!existsSync(font)) throw new Error("scripts/licenses/B612-OFL.txt is missing");

const packages = [...seen.values()].sort((a, b) => a.name.localeCompare(b.name));
mkdirSync(join(root, "src/data"), { recursive: true });
writeFileSync(
  join(root, "src/data/licenses.json"),
  `${JSON.stringify({ font: { name: "B612, B612 Mono", license: "OFL-1.1", text: readFileSync(font, "utf8").trim() }, packages }, null, 1)}\n`,
);
console.log(`src/data/licenses.json: ${packages.length} packages and the typeface`);
