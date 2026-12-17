"use client";
import { CONTACT_EMAIL } from "@/client/contact";
import { useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { enterPlay, PageMode, PageScenario, showMode } from "@/client/address";
import { loadCareer, resetCareer, saveCareer } from "@/client/careerSave";
import { clock, figure, simClock, visibilityText, windText } from "@/client/format";
import { type T, usePlayerLang, useT } from "@/client/lang";
import { licensesPath, privacyPath } from "@/i18n/paths";
import { BUNDLED, sitePage } from "@/client/bundle";
import { LangPicker } from "./LangPicker";
import { ThemePicker } from "./ThemePicker";
import { type EndlessRecord, hoursMinutes, loadBest } from "@/client/records";
import { newSeed, useGame } from "@/client/store";
import { tutorialDone } from "@/client/tutorial";
import { type CareerProfile, planShift } from "@/sim/career";
import { DEFAULT_SANDBOX, SCENARIOS, type SandboxSettings, type ScenarioId } from "@/sim/modes";
import type { ModeId, WeatherKind } from "@/sim/types";
import { CareerPanel } from "./CareerPanel";

/**
 * The mode menu is set straight on the live field: the title and the modes as a column of
 * type on the left, what the chosen mode is to its right, and the field's own readings
 * along the bottom. One thing on it is filled with the accent: the button that starts.
 */
const MODES: ModeId[] = ["tutorial", "endless", "career", "scenario", "sandbox", "observe"];

/** Named by `ui.menu.hour.<hour>`. */
const HOURS = [5, 8, 13, 18, 22] as const;

const WEATHERS: WeatherKind[] = ["CLEAR", "CLOUDY", "RAIN", "FOG", "STORM", "SNOW"];

const DENSITIES = [
  { value: 0.6, key: "ui.menu.density.low" },
  { value: 1, key: "ui.menu.density.normal" },
  { value: 1.5, key: "ui.menu.density.busy" },
  { value: 2, key: "ui.menu.density.max" },
] as const;

function goalText(t: T, g: (typeof SCENARIOS)[number]["goals"][number]): string {
  switch (g.kind) {
    case "movements":
      return t("ui.goal.movements", { n: g.min });
    case "maxIncidents":
      return g.max === 0 ? t("ui.goal.noIncidents") : t("ui.goal.maxIncidents", { n: g.max });
    case "onTime":
      return t("ui.goal.onTime", { pct: Math.round(g.min * 100) });
    case "emergencies":
      return t("ui.goal.emergencies", { n: g.min });
  }
}

function pad(h: number): string {
  return `${String(h).padStart(2, "0")}:00`;
}

export function ModeMenu() {
  const start = useGame((s) => s.start);
  const openGuide = useGame((s) => s.openGuide);
  const t = useT();
  const lang = usePlayerLang();
  // An address that names a mode opens on it; after a game, the one just played is up.
  const pageMode = useContext(PageMode);
  const [mode, setMode] = useState<ModeId>(() => useGame.getState().lastMode ?? pageMode ?? "endless");
  // null until the save has been read.
  const [learned, setLearned] = useState<boolean | null>(null);
  const [picked, setPicked] = useState(false);
  const pageScenario = useContext(PageScenario);
  const [scenario, setScenario] = useState<ScenarioId>(() => useGame.getState().lastScenario ?? pageScenario ?? "snow");
  // Whether the address names the scenario: once one has been picked, played, or asked for by address.
  const [named, setNamed] = useState(() => (useGame.getState().lastScenario ?? pageScenario) !== null);
  const [sandbox, setSandbox] = useState<SandboxSettings>(DEFAULT_SANDBOX);
  const [observeHour, setObserveHour] = useState(8);
  const [best, setBest] = useState<EndlessRecord | null>(null);
  const [career, setCareer] = useState<CareerProfile | null>(null);

  useEffect(() => {
    let live = true;
    void loadBest().then((r) => live && setBest(r));
    void loadCareer(newSeed()).then((p) => live && setCareer(p));
    void tutorialDone().then((done) => live && setLearned(done));
    return () => {
      live = false;
    };
  }, []);

  // Someone who has never finished the tutorial and hasn't played yet this visit lands on it,
  // unless the address asked for a mode.
  const firstVisit = learned === false && !picked && !pageMode && useGame.getState().lastMode === null;
  const shown: ModeId = firstVisit ? "tutorial" : mode;
  const choose = (m: ModeId) => {
    setPicked(true);
    setMode(m);
    showMode(m, named ? scenario : null);
  };
  const chooseScenario = (id: ScenarioId) => {
    setScenario(id);
    setNamed(true);
    showMode("scenario", id);
  };

  const changeCareer = (p: CareerProfile) => {
    setCareer(p);
    void saveCareer(p);
  };

  const sc = SCENARIOS.find((s) => s.id === scenario)!;
  const patch = (p: Partial<SandboxSettings>) => setSandbox((s) => ({ ...s, ...p }));

  const go = () => {
    const seed = newSeed();
    const mode = shown;
    if (mode === "career" && !career) return;
    showMode(mode, scenario);
    enterPlay();
    if (mode === "tutorial") start({ mode, seed });
    else if (mode === "endless") start({ mode, seed });
    else if (mode === "scenario") start({ mode, seed, scenario });
    else if (mode === "sandbox") start({ mode, seed, sandbox });
    else if (mode === "career") {
      if (!career) return;
      // Saved before the shift, so a new career exists on disk once it has been played.
      void saveCareer(career);
      start({ mode, seed, plan: planShift(career), facilities: [...career.facilities] });
    } else start({ mode, seed, startHour: observeHour });
  };

  // The marker beside the chosen mode slides to it: measured, since a line of type is as
  // tall as its language makes it.
  const modes = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const nav = modes.current;
    if (!nav) return;
    const place = () => {
      const here = nav.querySelector<HTMLElement>(".mode-item.here");
      if (!here) return;
      nav.style.setProperty("--mark-y", `${here.offsetTop}px`);
      nav.style.setProperty("--mark-h", `${here.offsetHeight}px`);
    };
    place();
    const watch = new ResizeObserver(place);
    watch.observe(nav);
    return () => watch.disconnect();
  }, [shown, lang]);

  const onModeKey = (e: React.KeyboardEvent) => {
    const i = MODES.indexOf(shown);
    const to =
      e.key === "ArrowDown"
        ? MODES[(i + 1) % MODES.length]
        : e.key === "ArrowUp"
          ? MODES[(i + MODES.length - 1) % MODES.length]
          : e.key === "Home"
            ? MODES[0]
            : e.key === "End"
              ? MODES[MODES.length - 1]
              : undefined;
    if (!to) return;
    e.preventDefault();
    choose(to);
    modes.current?.querySelector<HTMLElement>(`[data-mode="${to}"]`)?.focus();
  };

  return (
    <div className="menu" role="dialog" aria-modal="true" aria-labelledby="menu-title">
      <header className="menu-head">
        <h1 id="menu-title" className="menu-title">
          AIRPORT <b>24H</b>
        </h1>
        <p className="menu-lede">{t("ui.menu.lede")}</p>
      </header>

      <div className="menu-utility">
        <ThemePicker />
        <LangPicker />
      </div>

      <div className="menu-side">
        <nav ref={modes} className="menu-modes" aria-label={t("ui.menu.modes")} onKeyDown={onModeKey}>
          <span className="mode-mark" aria-hidden />
          {MODES.map((id, i) => (
            <button
              key={id}
              type="button"
              className={`mode-item${id === shown ? " here" : ""}`}
              data-mode={id}
              aria-pressed={id === shown}
              onClick={() => choose(id)}
            >
              <span className="mode-num" aria-hidden>
                {String(i + 1).padStart(2, "0")}
              </span>
              <span className="mode-title">
                {t(`mode.title.${id}`)}
                {id === "tutorial" && learned === false && <span className="mode-new">{t("ui.menu.new")}</span>}
              </span>
              <span className="mode-line">{t(`ui.menu.line.${id}`)}</span>
            </button>
          ))}
        </nav>
        <button type="button" className="menu-guide" onClick={openGuide}>
          {t("guide.open")}
        </button>
      </div>

      {/* Keyed by mode, so each one's page comes in as the last goes. */}
      <section key={shown} className="menu-detail" aria-label={t("ui.menu.settings", { mode: t(`mode.title.${shown}`) })}>
        {shown === "tutorial" && (
          <>
            <h2>{t("mode.title.tutorial")}</h2>
            <p>{t("ui.menu.tutorial.about")}</p>
            <ol className="goals-list tutorial-steps" aria-label={t("ui.menu.tutorial.steps")}>
              <li>{t("ui.menu.tutorial.step1")}</li>
              <li>{t("ui.menu.tutorial.step2")}</li>
              <li>{t("ui.menu.tutorial.step3")}</li>
              <li>{t("ui.menu.tutorial.step4")}</li>
              <li>{t("ui.menu.tutorial.step5")}</li>
            </ol>
            <p className="menu-note">{t("ui.menu.tutorial.note")}</p>
          </>
        )}

        {shown === "endless" && (
          <>
            <h2>{t("mode.title.endless")}</h2>
            <p>{t("ui.menu.endless.about")}</p>
            <p>{t("ui.menu.endless.rule")}</p>
            <div className="menu-record">
              {best ? (
                <>
                  <span>{t("ui.hud.best")}</span>
                  <b>{t("ui.flights", { n: best.movements })}</b>
                  <span>{t("ui.menu.endless.record", { time: hoursMinutes(best.minutes), score: figure(t, best.score) })}</span>
                </>
              ) : (
                <span>{t("ui.menu.endless.noRecord")}</span>
              )}
            </div>
          </>
        )}

        {shown === "scenario" && (
          <>
            <h2>{t("mode.title.scenario")}</h2>
            <ul className="scenarios" role="radiogroup" aria-label={t("mode.title.scenario")}>
              {SCENARIOS.map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={s.id === scenario}
                    className={`scenario${s.id === scenario ? " on" : ""}`}
                    onClick={() => chooseScenario(s.id)}
                  >
                    <span className="scenario-title">{t(`mode.scenario.${s.id}.title`)}</span>
                    <span className="scenario-meta">
                      <span>{pad(s.startHour)}</span>
                      <span>{t(`sim.weather.${s.weather}`)}</span>
                      <span>{t.w(hoursMinutes(s.duration))}</span>
                    </span>
                    <span className="scenario-brief">{t(`mode.scenario.${s.id}.brief`)}</span>
                  </button>
                </li>
              ))}
            </ul>
            <p className="scenario-detail">{t(`mode.scenario.${sc.id}.detail`)}</p>
            <ul className="goals-list" aria-label={t("ui.result.goals")}>
              {sc.goals.map((g) => (
                <li key={g.kind}>{goalText(t, g)}</li>
              ))}
            </ul>
          </>
        )}

        {shown === "sandbox" && (
          <>
            <h2>{t("mode.title.sandbox")}</h2>
            <fieldset className="field">
              <legend>{t("ui.menu.startTime")}</legend>
              <div className="seg">
                {HOURS.map((h) => (
                  <button
                    key={h}
                    type="button"
                    aria-pressed={sandbox.startHour === h}
                    className={sandbox.startHour === h ? "on" : ""}
                    onClick={() => patch({ startHour: h })}
                  >
                    {t(`ui.menu.hour.${h}`)}
                  </button>
                ))}
              </div>
            </fieldset>
            <fieldset className="field">
              <legend>{t("ui.hud.weather")}</legend>
              <div className="seg">
                {WEATHERS.map((w) => (
                  <button
                    key={w}
                    type="button"
                    aria-pressed={sandbox.weather === w}
                    className={sandbox.weather === w ? "on" : ""}
                    onClick={() => patch({ weather: w })}
                  >
                    {t(`sim.weather.${w}`)}
                  </button>
                ))}
              </div>
            </fieldset>
            <fieldset className="field">
              <legend>{t("ui.menu.traffic")}</legend>
              <div className="seg">
                {DENSITIES.map((d) => (
                  <button
                    key={d.value}
                    type="button"
                    aria-pressed={sandbox.density === d.value}
                    className={sandbox.density === d.value ? "on" : ""}
                    onClick={() => patch({ density: d.value })}
                  >
                    {t(d.key)}
                  </button>
                ))}
              </div>
            </fieldset>
            <div className="checks">
              <label>
                <input
                  type="checkbox"
                  checked={sandbox.weatherChanges}
                  onChange={(e) => patch({ weatherChanges: e.target.checked })}
                />
                {t("ui.menu.weatherChanges")}
              </label>
              <label>
                <input type="checkbox" checked={sandbox.events} onChange={(e) => patch({ events: e.target.checked })} />
                {t("ui.menu.events")}
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={sandbox.autopilot}
                  onChange={(e) => patch({ autopilot: e.target.checked })}
                />
                {t("ui.menu.autopilot")}
              </label>
            </div>
            <p className="menu-note">{t("ui.menu.sandboxNote")}</p>
          </>
        )}

        {shown === "career" &&
          (career ? (
            <CareerPanel
              profile={career}
              onChange={changeCareer}
              onReset={() => void resetCareer(newSeed()).then(setCareer)}
            />
          ) : (
            <p>{t("ui.menu.loadingCareer")}</p>
          ))}

        {shown === "observe" && (
          <>
            <h2>{t("mode.title.observe")}</h2>
            <p>{t("ui.menu.observe.about")}</p>
            <fieldset className="field">
              <legend>{t("ui.menu.startTime")}</legend>
              <div className="seg">
                {HOURS.map((h) => (
                  <button
                    key={h}
                    type="button"
                    aria-pressed={observeHour === h}
                    className={observeHour === h ? "on" : ""}
                    onClick={() => setObserveHour(h)}
                  >
                    {t(`ui.menu.hour.${h}`)}
                  </button>
                ))}
              </div>
            </fieldset>
          </>
        )}

        <button
          type="button"
          className="sign sign-go menu-start"
          onClick={go}
          disabled={shown === "career" && !career}
        >
          <span>
            {shown === "tutorial"
              ? t("ui.menu.start.tutorial")
              : shown === "observe"
                ? t("ui.menu.start.observe")
                : shown === "scenario"
                  ? t("ui.menu.start.scenario", { title: t(`mode.scenario.${sc.id}.title`) })
                  : shown === "career"
                    ? t("ui.menu.start.career", { day: career ? planShift(career).day : 1 })
                    : t("ui.menu.start.control")}
          </span>
        </button>
      </section>

      <FieldNow />
      <p className="menu-contact">
        {t("ui.contact.label")} <span>{CONTACT_EMAIL}</span>
        {/* From a portal the site opens beside the game, which stays where it is. */}
        <a href={sitePage(licensesPath(lang))} target={BUNDLED ? "_blank" : undefined} rel={BUNDLED ? "noopener" : undefined}>
          {t("ui.menu.licenses")}
        </a>
        <a href={sitePage(privacyPath(lang))} target={BUNDLED ? "_blank" : undefined} rel={BUNDLED ? "noopener" : undefined}>
          {t("ui.menu.privacy")}
        </a>
      </p>
    </div>
  );
}

/**
 * The field behind the menu is running, and these are its readings: the hour there, the
 * weather over it and the runway in use. Nothing here is made up for the menu.
 */
function FieldNow() {
  const f = useGame(
    useShallow((s) => ({
      minutes: s.snapshot?.clockMinutes ?? null,
      weather: s.snapshot?.weather ?? null,
      runway: s.snapshot?.runway ?? null,
      busy: (s.snapshot?.runwayOccupiedBy.length ?? 0) > 0,
      closure: s.snapshot?.runwayClosure ?? null,
    })),
  );
  const t = useT();
  if (f.minutes === null) return null;
  return (
    <dl className="menu-field" aria-label={t("ui.menu.field")}>
      <div>
        <dt>{t("ui.top.localTime")}</dt>
        <dd>{clock(f.minutes)}</dd>
      </div>
      {f.weather && (
        <>
          <div>
            <dt>{t("ui.hud.weather")}</dt>
            <dd>{t(`sim.weather.${f.weather.kind}`)}</dd>
          </div>
          <div>
            <dt>{t("ui.top.wind")}</dt>
            <dd>{windText(t, f.weather)}</dd>
          </div>
          <div>
            <dt>{t("ui.top.visibility")}</dt>
            <dd>{visibilityText(t, f.weather)}</dd>
          </div>
        </>
      )}
      {f.runway && (
        <div>
          <dt>{t("ui.top.runway", { rwy: f.runway })}</dt>
          <dd>
            {f.closure
              ? t("ui.runway.closedUntil", { work: t(`ui.runway.work.${f.closure.kind}`), time: simClock(f.closure.until) })
              : t(f.busy ? "ui.runway.busy" : "ui.runway.clear")}
          </dd>
        </div>
      )}
    </dl>
  );
}
