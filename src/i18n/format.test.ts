import { describe, expect, it } from "vitest";
import { CATALOG } from "./catalog";
import { plural, translate, words } from "./format";
import { JA } from "./catalog/locales/ja";
import { ES } from "./catalog/locales/es";
import { ZH_HANS } from "./catalog/locales/zhHans";
import { ZH_HANT } from "./catalog/locales/zhHant";
import type { Locale } from "./locales";
import { matchLang, type Template } from "./text";

const BASE = ["ko", "en"] as const;
const LOCALES: Record<string, Locale> = { ja: JA, "zh-Hans": ZH_HANS, "zh-Hant": ZH_HANT, es: ES };
const slots = (t: Template) => (typeof t === "string" ? [...t.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort() : null);

describe("i18n", () => {
  it("every message has words in every language", () => {
    for (const [k, entry] of Object.entries(CATALOG)) {
      for (const lang of BASE) expect(entry[lang], `${k}.${lang}`).toBeTruthy();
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

  describe.each(Object.entries(LOCALES))("%s", (_name, table) => {
    it("has every message and no others", () => {
      expect(Object.keys(table).sort()).toEqual(Object.keys(CATALOG).sort());
    });

    it("uses the English slots", () => {
      for (const [k, entry] of Object.entries(CATALOG)) {
        const en = slots(entry.en);
        const own = slots(table[k as keyof typeof CATALOG]);
        if (en && own) expect(own, k).toEqual(en);
      }
    });
  });

  it("matches the browser's languages to the ones on offer", () => {
    expect(matchLang(["fr-FR", "ja-JP"])).toBe("ja");
    expect(matchLang(["zh-TW"])).toBe("zh-Hant");
    expect(matchLang(["zh-Hant-HK"])).toBe("zh-Hant");
    expect(matchLang(["zh-CN"])).toBe("zh-Hans");
    expect(matchLang(["zh"])).toBe("zh-Hans");
    expect(matchLang(["es-MX"])).toBe("es");
    expect(matchLang(["ko-KR", "en"])).toBe("ko");
    expect(matchLang(["de"])).toBe("en");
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
