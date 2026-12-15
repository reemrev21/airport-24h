"use client";
import { useT } from "@/client/lang";
import { THEMES, useTheme } from "@/client/theme";

/** The three colour themes as swatches; each shows its own panel and accent colours. */
export function ThemePicker({ className }: { className?: string }) {
  const theme = useTheme((s) => s.theme);
  const setTheme = useTheme((s) => s.setTheme);
  const t = useT();
  return (
    <div className={`theme-picker${className ? ` ${className}` : ""}`} role="radiogroup" aria-label={t("ui.theme.label")}>
      {THEMES.map((v) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={theme === v}
          className={`theme-swatch theme-${v}`}
          title={t(`ui.theme.${v}`)}
          onClick={() => setTheme(v)}
        >
          <span aria-hidden />
          <span className="theme-name">{t(`ui.theme.${v}`)}</span>
        </button>
      ))}
    </div>
  );
}
