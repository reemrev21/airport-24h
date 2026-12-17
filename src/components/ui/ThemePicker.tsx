"use client";
import { useEffect, useId, useRef, useState } from "react";
import { useT } from "@/client/lang";
import { THEMES, type Theme, useTheme } from "@/client/theme";

/**
 * The colour themes, each as a small console drawn in its own colours with its name under
 * it. One radio group: Tab reaches the chosen theme, the arrow keys move the choice, and a
 * choice takes effect at once. The preview takes its colours from the same tokens the theme
 * itself sets (`data-theme-preview` in tokens.css), so the two cannot drift apart.
 */
export function ThemePicker({ className }: { className?: string }) {
  const theme = useTheme((s) => s.theme);
  const setTheme = useTheme((s) => s.setTheme);
  const group = useRef<HTMLDivElement>(null);
  const t = useT();

  const move = (to: Theme) => {
    setTheme(to);
    group.current?.querySelector<HTMLElement>(`[data-theme-preview="${to}"]`)?.focus();
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    const i = THEMES.indexOf(theme);
    const n = THEMES.length;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") move(THEMES[(i + 1) % n]!);
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") move(THEMES[(i + n - 1) % n]!);
    else if (e.key === "Home") move(THEMES[0]);
    else if (e.key === "End") move(THEMES[n - 1]!);
    else return;
    e.preventDefault();
  };

  return (
    <div
      ref={group}
      className={`theme-picker${className ? ` ${className}` : ""}`}
      role="radiogroup"
      aria-label={t("ui.theme.label")}
      onKeyDown={onKeyDown}
    >
      {THEMES.map((v) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={theme === v}
          tabIndex={theme === v ? 0 : -1}
          className="theme-option"
          data-theme-preview={v}
          onClick={() => setTheme(v)}
        >
          {/* A console in miniature: top bar, strip rack with one strip selected, and a scope. */}
          <svg className="theme-preview" viewBox="0 0 48 30" width="48" height="30" aria-hidden="true">
            <rect className="tp-bg" width="48" height="30" />
            <rect className="tp-surface" width="48" height="5" />
            <rect className="tp-text" x="2" y="1.75" width="7" height="1.5" />
            <rect className="tp-accent" x="40" y="1.25" width="6" height="2.5" />
            <rect className="tp-surface" y="6" width="15" height="24" />
            <rect className="tp-dim" x="2" y="8.5" width="9" height="1.5" />
            <rect className="tp-selected" y="12" width="15" height="5" />
            <rect className="tp-accent" y="12" width="1.2" height="5" />
            <rect className="tp-text" x="3" y="13.75" width="8" height="1.5" />
            <rect className="tp-dim" x="2" y="20" width="9" height="1.5" />
            <rect className="tp-dim" x="2" y="25" width="7" height="1.5" />
            <circle className="tp-ring" cx="32" cy="19" r="8" />
            <circle className="tp-ring" cx="32" cy="19" r="4" />
            <path className="tp-trace" d="M22 19h12" />
            <rect className="tp-accent" x="35" y="14" width="2.4" height="2.4" />
          </svg>
          <span className="theme-name">{t(`ui.theme.${v}`)}</span>
        </button>
      ))}
    </div>
  );
}

/**
 * In the top bar: one button, and the picker under it while it is open. The bar keeps its
 * room for the clock and the runway; the themes are a click away without stopping the game.
 * Closes on Escape (which then goes no further, so it does not also open the menu), on a
 * press anywhere else, and when the keyboard leaves it.
 */
export function ThemeMenu() {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();
  const t = useT();

  useEffect(() => {
    if (!open) return;
    root.current?.querySelector<HTMLElement>('[role="radio"][aria-checked="true"]')?.focus();
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    // Capturing: the 3D view keeps its pointer events to itself.
    document.addEventListener("pointerdown", onDown, true);
    return () => document.removeEventListener("pointerdown", onDown, true);
  }, [open]);

  return (
    <div
      ref={root}
      className="tb-theme"
      onKeyDown={(e) => {
        if (e.key !== "Escape" || !open) return;
        e.stopPropagation();
        setOpen(false);
        button.current?.focus();
      }}
      onBlur={(e) => {
        if (e.relatedTarget && !root.current?.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <button
        ref={button}
        type="button"
        className={`menu-button${open ? " on" : ""}`}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        title={t("ui.theme.label")}
        onClick={() => setOpen((v) => !v)}
      >
        {t("ui.settings.theme")}
      </button>
      {open && (
        <div className="tb-theme-pop" id={id}>
          <ThemePicker />
        </div>
      )}
    </div>
  );
}
