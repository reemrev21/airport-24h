import { describe, expect, it } from "vitest";
import { LANG_SLUGS, MODE_SLUGS, gamePath, placeOfPath } from "./paths";
import { LANGS } from "./text";

describe("game addresses", () => {
  it("English is the root, the others one lower-case word", () => {
    expect(gamePath("en")).toBe("/");
    expect(gamePath("ko")).toBe("/ko");
    expect(gamePath("zh-Hant")).toBe("/zh-hant");
    expect(Object.keys(LANG_SLUGS)).toEqual(["ko", "ja", "zh-hans", "zh-hant", "es"]);
  });

  it("a mode comes after the language", () => {
    expect(gamePath("en", "endless")).toBe("/endless");
    expect(gamePath("ko", "career")).toBe("/ko/career");
  });

  it("every address reads back as what it shows", () => {
    for (const lang of LANGS)
      for (const mode of [null, ...MODE_SLUGS]) expect(placeOfPath(gamePath(lang, mode))).toEqual({ lang, mode });
    expect(placeOfPath("/ko/")).toEqual({ lang: "ko", mode: null });
  });

  it("other paths are nobody's", () => {
    for (const path of ["/en", "/nope", "/ko/more", "/constructor", "/endless/ko", "/ko/ja", "/ko/endless/x", "/en/endless"])
      expect(placeOfPath(path), path).toBeNull();
  });

  it("no mode is spelled like a language", () => {
    for (const mode of MODE_SLUGS) expect(Object.hasOwn(LANG_SLUGS, mode)).toBe(false);
  });
});
