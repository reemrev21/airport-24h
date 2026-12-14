import { describe, expect, it } from "vitest";
import { CATALOG } from "./catalog";
import { plural, translate, words } from "./format";
import { LANGS } from "./text";

describe("i18n", () => {
  it("every message has words in every language", () => {
    for (const [k, entry] of Object.entries(CATALOG)) {
      for (const lang of LANGS) expect(entry[lang], `${k}.${lang}`).toBeTruthy();
    }
  });

  it("templates use the same slots in every language", () => {
    const slots = (t: unknown) => (typeof t === "string" ? [...t.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort() : null);
    for (const [k, entry] of Object.entries(CATALOG)) {
      const ko = slots(entry.ko);
      const en = slots(entry.en);
      if (ko && en) expect(en, k).toEqual(ko);
    }
  });

  it("passes plain strings through", () => {
    expect(words("en", "KAL123")).toBe("KAL123");
  });

  it("pluralises", () => {
    expect(plural(1, "flight")).toBe("1 flight");
    expect(plural(3, "flight")).toBe("3 flights");
  });

  it("fills nested messages", () => {
    const key = Object.keys(CATALOG)[0] as keyof typeof CATALOG;
    expect(typeof translate("ko", key)).toBe("string");
  });
});
