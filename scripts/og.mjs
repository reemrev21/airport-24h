// Draws each scenario's share picture, in every language, from a screenshot of the game:
//
//   scripts/og/<scenario>.jpg            the scene, 2400 × 1260, taken in the game with the UI hidden
//   public/og/<lang>/<scenario>.jpg      1200 × 630: the scene, the brand mark and the scenario's name
//
// A scenario's page names its own picture (src/app/site.tsx), so a link to it shared in a chat
// or a post shows the weather that scenario is played in. Names come from the catalog, the
// same words the page itself uses; a name the catalog does not have stops the run.
//
// Needs rsvg-convert (librsvg) and ffmpeg on the PATH, and the system's fonts for Korean,
// Japanese and Chinese (macOS has them). Run after changing a scene or a name: npm run og
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (path) => readFileSync(join(root, path), "utf8");

const SCENARIOS = ["snow", "mayday", "fog", "wind", "storm", "birds", "divert"];
const LANGS = ["en", "ko", "ja", "zh-Hans", "zh-Hant", "es"];
const LOCALE_FILES = { ja: "ja", "zh-Hans": "zhHans", "zh-Hant": "zhHant", es: "es" };

const ACCENT = "#f5b942";
const INK = "#0d0f13";
const FONTS = {
  en: "Helvetica Neue, Helvetica, Arial",
  es: "Helvetica Neue, Helvetica, Arial",
  ko: "Helvetica Neue, Apple SD Gothic Neo",
  ja: "Helvetica Neue, Hiragino Sans",
  "zh-Hans": "Helvetica Neue, PingFang SC",
  "zh-Hant": "Helvetica Neue, PingFang TC",
};

const unescape = (s) => s.replace(/\\(["\\])/g, "$1");

/** One catalog entry's words in `lang`: Korean and English beside the key, other languages in their own file. */
function words(key, lang) {
  const k = key.replace(/\./g, "\\.");
  if (lang === "en" || lang === "ko") {
    const file = key.startsWith("mode.") ? "src/i18n/catalog/modes.ts" : "src/i18n/catalog/ui.ts";
    const m = read(file).match(new RegExp(`"${k}":\\s*\\{[^}]*?\\b${lang}:\\s*"((?:[^"\\\\]|\\\\.)*)"`, "s"));
    if (m) return unescape(m[1]);
  } else {
    const m = read(`src/i18n/catalog/locales/${LOCALE_FILES[lang]}.ts`).match(
      new RegExp(`"${k}":\\s*"((?:[^"\\\\]|\\\\.)*)"`),
    );
    if (m) return unescape(m[1]);
  }
  throw new Error(`no ${lang} words for ${key}`);
}

const xml = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** A name in at most two lines of about `width` characters, broken between words. */
function lines(text, width) {
  if (text.length <= width || !text.includes(" ")) return [text];
  const parts = text.split(" ");
  let best = [text];
  let bestLong = Infinity;
  for (let i = 1; i < parts.length; i++) {
    const pair = [parts.slice(0, i).join(" "), parts.slice(i).join(" ")];
    const long = Math.max(...pair.map((p) => p.length));
    if (long < bestLong) [best, bestLong] = [pair, long];
  }
  return best;
}

/** The brand mark, as it is drawn for the site's icons. */
const mark = read("scripts/icons/airport24h-favicon.svg")
  .replace(/^<svg[^>]*>/, "")
  .replace(/<\/svg>\s*$/, "");

function card(scenario, lang) {
  const scene = readFileSync(join(root, `scripts/og/${scenario}.jpg`)).toString("base64");
  const font = FONTS[lang];
  const cjk = ["ko", "ja", "zh-Hans", "zh-Hant"].includes(lang);
  const label = words("mode.title.scenario", lang);
  const name = lines(words(`mode.scenario.${scenario}.title`, lang), cjk ? 12 : 20);
  const size = name.length > 1 || name[0].length > (cjk ? 10 : 18) ? 60 : 72;
  const lead = size * 1.15;
  const nameTop = 630 - 64 - lead * (name.length - 1);
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="side" x1="0" x2="1" y1="0" y2="0">
      <stop offset="0" stop-color="${INK}" stop-opacity=".82"/>
      <stop offset=".55" stop-color="${INK}" stop-opacity=".35"/>
      <stop offset="1" stop-color="${INK}" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="foot" x1="0" x2="0" y1="0" y2="1">
      <stop offset=".45" stop-color="${INK}" stop-opacity="0"/>
      <stop offset="1" stop-color="${INK}" stop-opacity=".75"/>
    </linearGradient>
  </defs>
  <image width="1200" height="630" preserveAspectRatio="xMidYMid slice" xlink:href="data:image/jpeg;base64,${scene}"/>
  <rect width="1200" height="630" fill="url(#side)"/>
  <rect width="1200" height="630" fill="url(#foot)"/>
  <svg x="56" y="52" width="88" height="88" viewBox="0 0 100 100">${mark}</svg>
  <text x="164" y="112" font-family="Helvetica Neue, Helvetica, Arial" font-weight="700" font-size="46" letter-spacing="1" fill="#ffffff">AIRPORT <tspan fill="${ACCENT}">24H</tspan></text>
  <g font-family="${font}" xml:lang="${lang}">
    <text x="64" y="${nameTop - lead + 6}" font-weight="700" font-size="26" letter-spacing="${cjk ? 2 : 4}" fill="${ACCENT}">${xml(cjk ? label : label.toUpperCase())}</text>
    ${name
      .map(
        (line, i) =>
          `<text x="64" y="${nameTop + i * lead}" font-weight="700" font-size="${size}" fill="#ffffff">${xml(line)}</text>`,
      )
      .join("\n    ")}
  </g>
</svg>`;
}

/** The card as a JPEG, by way of a PNG in a folder of its own: ffmpeg waits on a piped input. */
const work = mkdtempSync(join(tmpdir(), "og-"));
function jpeg(svg) {
  const png = join(work, "card.png");
  const jpg = join(work, "card.jpg");
  execFileSync("rsvg-convert", ["--format", "png", "--output", png], { input: svg });
  execFileSync("ffmpeg", ["-nostdin", "-loglevel", "error", "-y", "-i", png, "-q:v", "4", jpg]);
  return readFileSync(jpg);
}

for (const lang of LANGS) {
  for (const scenario of SCENARIOS) {
    const path = `public/og/${lang.toLowerCase()}/${scenario}.jpg`;
    const data = jpeg(card(scenario, lang));
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), data);
    console.log(`${path}  ${data.length} bytes`);
  }
}
rmSync(work, { recursive: true, force: true });
