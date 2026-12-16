import { describe, expect, it } from "vitest";
import { SCENARIOS } from "@/sim/modes";
import { LANG_SLUGS, MODE_SLUGS, PLAY, SCENARIO_SLUGS, gamePath, gamePaths, placeOfPath, placePath } from "./paths";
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
      for (const mode of [null, ...MODE_SLUGS])
        expect(placeOfPath(gamePath(lang, mode))).toEqual({ lang, mode, scenario: null, play: false });
    expect(placeOfPath("/ko/")).toEqual({ lang: "ko", mode: null, scenario: null, play: false });
  });

  it("a scenario comes after its mode, and only after it", () => {
    expect(SCENARIO_SLUGS).toEqual(SCENARIOS.map((s) => s.id));
    expect(gamePath("en", "scenario", "storm")).toBe("/scenario/storm");
    expect(gamePath("ko", "scenario", "storm")).toBe("/ko/scenario/storm");
    expect(gamePath("ko", "endless", "storm")).toBe("/ko/endless");
    for (const lang of LANGS)
      for (const scenario of SCENARIO_SLUGS)
        expect(placeOfPath(gamePath(lang, "scenario", scenario))).toEqual({ lang, mode: "scenario", scenario, play: false });
    expect(SCENARIO_SLUGS as readonly string[]).not.toContain(PLAY);
  });

  it("a game in progress is at /play under where it was started", () => {
    expect(placePath({ lang: "ko", mode: "endless", play: true })).toBe("/ko/endless/play");
    expect(placePath({ lang: "en", mode: "scenario", scenario: "fog", play: true })).toBe("/scenario/fog/play");
    expect(placePath({ lang: "ko", mode: null, play: true })).toBe("/ko");
    expect(placeOfPath("/endless/play")).toEqual({ lang: "en", mode: "endless", scenario: null, play: true });
    expect(placeOfPath("/ko/scenario/play")).toEqual({ lang: "ko", mode: "scenario", scenario: null, play: true });
    expect(placeOfPath("/ko/scenario/fog/play")).toEqual({ lang: "ko", mode: "scenario", scenario: "fog", play: true });
  });

  it("the served addresses are the first screen, the modes and the scenarios", () => {
    expect(gamePaths("ko")).toHaveLength(1 + MODE_SLUGS.length + SCENARIO_SLUGS.length);
    for (const path of gamePaths("ko")) expect(placeOfPath(path)?.play, path).toBe(false);
  });

  it("other paths are nobody's", () => {
    for (const path of ["/en", "/nope", "/ko/more", "/constructor", "/endless/ko", "/ko/ja", "/ko/endless/x", "/en/endless", "/play", "/ko/play", "/ko/endless/storm", "/ko/scenario/nope", "/ko/scenario/fog/x", "/ko/scenario/fog/play/play"])
      expect(placeOfPath(path), path).toBeNull();
  });

  it("no mode is spelled like a language", () => {
    for (const mode of MODE_SLUGS) expect(Object.hasOwn(LANG_SLUGS, mode)).toBe(false);
  });
});
