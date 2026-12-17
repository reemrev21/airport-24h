// Builds the game as a zip to upload to itch.io as an HTML game: dist/airport-24h-itch.zip.
//
// itch.io serves an upload from a folder of its own, known only once uploaded
// (…/html/<number>/index.html), inside a frame on the game's page there. So everything the
// page asks for has to be named relative to it. The build (NEXT_PUBLIC_BUNDLE=1, see
// src/client/bundle.ts and next.config.ts) names the framework's files under a stand-in
// address, which this turns into a relative one; the game's own files (models, textures)
// are asked for relative to the page already.
//
// The zip holds the English first page, which opens in the player's language, the framework's
// files and public/'s models and textures: no other page, no service worker, no share cards.
//
// This build replaces the site's own in .next: run `npm run build` again before `npm start`.
import { execFileSync } from "node:child_process";
import { cpSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const STAND_IN = "https://bundle.invalid/_next/";
const out = join(root, "dist/itch");
const zip = join(root, "dist/airport-24h-itch.zip");

// Built as on a desktop, never as a Vercel deployment: its visit counter has nowhere to count from there.
const env = { ...process.env, NEXT_PUBLIC_BUNDLE: "1" };
for (const key of Object.keys(env)) if (key.startsWith("VERCEL")) delete env[key];
execFileSync("npx", ["next", "build"], { cwd: root, env, stdio: "inherit" });

rmSync(out, { recursive: true, force: true });
rmSync(zip, { force: true });
cpSync(join(root, ".next/static"), join(out, "_next/static"), { recursive: true });
for (const dir of ["models", "textures"]) cpSync(join(root, "public", dir), join(out, dir), { recursive: true });

function files(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : [path];
  });
}

/** Every mention of the stand-in, made relative to the page (the framework's runtime adds chunk paths to it). */
function relativise(path) {
  const text = readFileSync(path, "utf8");
  if (text.includes(STAND_IN)) writeFileSync(path, text.replaceAll(STAND_IN, "_next/"));
}

// The page, without what only the site has: its icons, at the site's root.
const page = readFileSync(join(root, ".next/server/app/index.html"), "utf8")
  .replaceAll(STAND_IN, "_next/")
  .replace(/<link rel="(?:icon|apple-touch-icon)"[^>]*>/g, "");
const rooted = page.match(/(?:href|src)="\/[^"]*"/g);
if (rooted) throw new Error(`the page still asks for files at the site's root: ${rooted.join(", ")}`);
writeFileSync(join(out, "index.html"), page);
for (const path of files(join(out, "_next"))) if (/\.(js|css)$/.test(path)) relativise(path);

// The framework's runtime starts a worker at an address it works out against the origin, not the
// page, and tells the worker to load its code from the same folder: the site's root, where a
// bundle is not. So the folder it hands on is made whole against the page first. The runtime is
// minified, so this is found by its shape; a framework update that changes it stops the build.
const WORKER = /let (\w)="SharedWorker"===(\w)\.name,(\w)=(\w)\.b,/;
const starters = files(join(out, "_next")).filter(
  (path) => path.endsWith(".js") && WORKER.test(readFileSync(path, "utf8")),
);
if (!starters.length) throw new Error("did not find where the framework starts its workers");
for (const path of starters) {
  const code = readFileSync(path, "utf8").replace(
    WORKER,
    (_, shared, kind, folder, runtime) =>
      `let ${shared}="SharedWorker"===${kind}.name,${folder}=new URL(${runtime}.b,document.baseURI).href,`,
  );
  writeFileSync(path, code);
}

const all = files(out);
const left = all.filter((path) => /\.(html|js|css)$/.test(path) && readFileSync(path, "utf8").includes("bundle.invalid"));
if (left.length) throw new Error(`stand-in address left in ${left.map((p) => relative(out, p)).join(", ")}`);

// itch.io takes at most 1,000 files and 500 MB, with paths of up to 240 characters.
const bytes = all.reduce((sum, path) => sum + statSync(path).size, 0);
const longest = Math.max(...all.map((path) => relative(out, path).length));
if (all.length > 1000 || bytes > 500e6 || longest > 240) throw new Error("too big for itch.io");

execFileSync("zip", ["-q", "-r", "-X", zip, "."], { cwd: out });
console.log(`${relative(root, zip)}: ${all.length} files, ${(bytes / 1e6).toFixed(1)} MB unpacked, ${(statSync(zip).size / 1e6).toFixed(1)} MB zipped`);
