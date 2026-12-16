// Writes public/licenses.txt: the notices of everything the site ships that is someone
// else's work — the packages it is built from and the B612 typeface. The models, textures
// and sounds are the project's own (blender/, src/client/audio) and need none.
// Run after changing dependencies: npm run licenses
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const RULE = "-".repeat(78);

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
  seen.set(id, [`${id} — ${license}`, pkg.homepage ?? pkg.repository?.url ?? "", "", text].filter((l, i) => i !== 1 || l).join("\n"));
}

const font = join(root, "scripts/licenses/B612-OFL.txt");
if (!existsSync(font)) throw new Error("scripts/licenses/B612-OFL.txt is missing");

const parts = [
  "AIRPORT 24H — third-party notices\n\nThe game is built with the open-source software and the typeface below.\nIts 3D models, textures and sounds are original to the project.",
  `B612 and B612 Mono (typefaces) — OFL-1.1\n\n${readFileSync(font, "utf8").trim()}`,
  ...[...seen.keys()].sort((a, b) => a.localeCompare(b)).map((k) => seen.get(k)),
];
writeFileSync(join(root, "public/licenses.txt"), `${parts.join(`\n\n${RULE}\n\n`)}\n`);
console.log(`public/licenses.txt: ${seen.size} packages and the typeface`);
