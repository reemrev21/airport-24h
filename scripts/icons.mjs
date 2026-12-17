// Draws every icon of the site from the brand mark, scripts/icons/airport24h-favicon.svg:
//
//   src/app/favicon.ico         16, 32 and 48 px: browser tabs, bookmarks, search results
//   src/app/apple-icon.png      180 px: an iPhone's home screen
//   public/icons/icon-192.png   the installed app, named by the web manifest
//   public/icons/icon-512.png
//
// The mark is drawn as it is, with two exceptions. At 16 px the runway's edge lines are under
// half a pixel wide and fade into the tile, so that size alone draws them wider. And iOS cuts
// the corners itself and paints black where a picture is clear, so its tile fills the square.
//
// Needs rsvg-convert (librsvg) on the PATH. Run after changing the mark: npm run icons
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const mark = readFileSync(join(root, "scripts/icons/airport24h-favicon.svg"), "utf8");

/** The mark with one piece of it rewritten; a mark redrawn without that piece stops the run. */
function redrawn(from, to) {
  if (mark.split(from).length !== 2) throw new Error(`the mark no longer has exactly one ${from}`);
  return mark.replace(from, to);
}

const EDGES = '<path d="M32 13 V87 M68 13 V87" stroke="#E4E9EE" stroke-width="3"/>';
const TILE = '<rect x="2" y="2" width="96" height="96" rx="21" fill="#161B22"/>';

const small = redrawn(EDGES, EDGES.replace('stroke-width="3"', 'stroke-width="5"'));
const square = redrawn(TILE, '<rect width="100" height="100" fill="#161B22"/>');

function png(svg, size) {
  return execFileSync("rsvg-convert", ["--width", String(size), "--height", String(size), "--format", "png"], {
    input: svg,
    maxBuffer: 16 * 1024 * 1024,
  });
}

/** An .ico of PNG pictures: a directory of where each one starts, then the pictures. */
function ico(pictures) {
  const header = Buffer.alloc(6 + 16 * pictures.length);
  header.writeUInt16LE(1, 2); // an icon, not a cursor
  header.writeUInt16LE(pictures.length, 4);
  let offset = header.length;
  pictures.forEach(({ size, data }, i) => {
    const entry = 6 + 16 * i;
    header.writeUInt8(size, entry); // width
    header.writeUInt8(size, entry + 1); // height
    header.writeUInt16LE(1, entry + 4); // colour planes
    header.writeUInt16LE(32, entry + 6); // bits per pixel
    header.writeUInt32LE(data.length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += data.length;
  });
  return Buffer.concat([header, ...pictures.map((p) => p.data)]);
}

const files = {
  "src/app/favicon.ico": ico([
    { size: 16, data: png(small, 16) },
    { size: 32, data: png(mark, 32) },
    { size: 48, data: png(mark, 48) },
  ]),
  "src/app/apple-icon.png": png(square, 180),
  "public/icons/icon-192.png": png(mark, 192),
  "public/icons/icon-512.png": png(mark, 512),
};

for (const [path, data] of Object.entries(files)) {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), data);
  console.log(`${path}  ${data.length} bytes`);
}
