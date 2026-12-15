"use client";
import { useLang, useT } from "@/client/lang";
import { LANG_NAMES, LANGS, type Lang } from "@/i18n/text";

/**
 * Language menu: every language by its own name, so it can be found by
 * someone who can't read the one on screen. A native select, which every
 * phone and screen reader already knows how to drive.
 */
export function LangPicker({ className = "" }: { className?: string }) {
  const t = useT();
  const setLang = useLang((s) => s.set);
  return (
    <label className={`lang-picker ${className}`}>
      <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
        <circle cx="8" cy="8" r="6.5" />
        <path d="M1.5 8h13M8 1.5c-2.4 2-2.4 11 0 13M8 1.5c2.4 2 2.4 11 0 13" />
      </svg>
      <span className="visually-hidden">{t("ui.lang.label")}</span>
      <select value={t.lang} onChange={(e) => setLang(e.target.value as Lang)}>
        {LANGS.map((l) => (
          <option key={l} value={l} lang={l}>
            {LANG_NAMES[l]}
          </option>
        ))}
      </select>
    </label>
  );
}
