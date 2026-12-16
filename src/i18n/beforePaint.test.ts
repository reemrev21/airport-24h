import { describe, expect, it } from "vitest";
import { BEFORE_PAINT } from "./beforePaint";
import { gamePath } from "./paths";
import { matchLang } from "./text";

/** Runs the script as a browser would at `pathname`; returns where it sent the page, or null if it stayed. */
function run(pathname: string, languages: string[], saved: string | null = null): string | null {
  let went: string | null = null;
  const document = { documentElement: { style: {}, setAttribute: () => {} } };
  const localStorage = { getItem: (k: string) => (k === "airport24h.lang" ? saved : null) };
  const navigator = { languages, language: languages[0] ?? "" };
  const location = { pathname, search: "", hash: "", replace: (to: string) => void (went = to) };
  new Function("document", "localStorage", "navigator", "location", BEFORE_PAINT)(document, localStorage, navigator, location);
  return went;
}

describe("the script before the first paint", () => {
  const BROWSERS = [
    ["ko-KR", "en"],
    ["fr-FR", "ja-JP"],
    ["zh-TW"],
    ["zh-Hant-HK"],
    ["zh-MO"],
    ["zh-CN"],
    ["zh"],
    ["zh-SG"],
    ["es-MX"],
    ["en-US", "ko"],
    ["de"],
    [],
  ];

  it("sends a browser on to the language matchLang would offer it", () => {
    for (const languages of BROWSERS) {
      const lang = matchLang(languages);
      expect(run("/", languages), languages.join()).toBe(lang === "en" ? null : gamePath(lang));
      expect(run("/endless", languages), languages.join()).toBe(lang === "en" ? null : gamePath(lang, "endless"));
    }
  });

  it("puts a saved choice before the browser's", () => {
    expect(run("/", ["ko-KR"], "ja")).toBe("/ja");
    expect(run("/", ["ko-KR"], "en")).toBeNull();
    expect(run("/career", ["en-US"], "zh-Hant")).toBe("/zh-hant/career");
  });

  it("leaves alone an address that names its language, and any that is not the game's", () => {
    expect(run("/ja", ["ko-KR"])).toBeNull();
    expect(run("/ko/endless", ["ja-JP"], "es")).toBeNull();
    expect(run("/licenses", ["ko-KR"])).toBeNull();
  });
});
