import { describe, expect, it } from "vitest";
import { LANG_SLUGS, langOfPath, langPath } from "./paths";
import { LANGS } from "./text";

describe("language addresses", () => {
  it("English is the root, the others one lower-case word", () => {
    expect(langPath("en")).toBe("/");
    expect(langPath("ko")).toBe("/ko");
    expect(langPath("zh-Hant")).toBe("/zh-hant");
    expect(Object.keys(LANG_SLUGS)).toEqual(["ko", "ja", "zh-hans", "zh-hant", "es"]);
  });

  it("every language's address reads back as that language", () => {
    for (const lang of LANGS) expect(langOfPath(langPath(lang))).toBe(lang);
    expect(langOfPath("/ko/")).toBe("ko");
  });

  it("other paths are nobody's", () => {
    expect(langOfPath("/en")).toBeNull();
    expect(langOfPath("/nope")).toBeNull();
    expect(langOfPath("/ko/more")).toBeNull();
    expect(langOfPath("/constructor")).toBeNull();
  });
});
