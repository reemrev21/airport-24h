"use client";
import { useEffect, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { gameMinutes, simClock } from "@/client/format";
import { useT } from "@/client/lang";
import { type EndlessRecord, loadBest } from "@/client/records";
import { useGame } from "@/client/store";
import { Refusal } from "./Refusal";
import type { RandomEventKind } from "@/sim/engine";
import type { WeatherKind } from "@/sim/types";
import { WarnMark } from "./TopBar";
import { TutorialCoach } from "./TutorialCoach";

const WEATHERS: WeatherKind[] = ["CLEAR", "CLOUDY", "RAIN", "FOG", "STORM", "SNOW"];

/** Named on screen by `ui.event.<kind>`. */
const EVENTS: RandomEventKind[] = [
  "FUEL_EMERGENCY",
  "ENGINE_FAILURE",
  "BIRD_STRIKE",
  "RUNWAY_INSPECTION",
  "STRONG_WIND",
  "GATE_FAILURE",
  "MAINTENANCE",
  "ORIGIN_DELAY",
  "DIVERSION",
];

/** What the session is about: goals and time, strikes, or the sandbox tools. */
export function SessionHud() {
  const s = useGame(
    useShallow((st) => ({
      session: st.snapshot?.session ?? null,
      time: st.snapshot?.time ?? 0,
      weather: st.snapshot?.weather.kind ?? "CLEAR",
      moves: st.snapshot?.stats.completedMovements ?? 0,
      // A restart gets a new seed, and with it a fresh coach.
      seed: st.setup?.seed ?? 0,
    })),
  );
  const t = useT();
  const session = s.session;
  if (!session || session.result) return null;

  if (session.mode === "tutorial") return <TutorialCoach key={s.seed} />;
  if (session.mode === "observe") {
    return (
      <aside className="hud hud-observe" aria-label={t("ui.hud.observe")}>
        <span className="hud-badge">{t("ui.hud.autopilot")}</span>
        <span>{t("ui.hud.observeLine")}</span>
      </aside>
    );
  }
  if (session.mode === "sandbox") return <SandboxTools autopilot={session.autopilot} weather={s.weather} />;
  if (session.mode === "endless") return <EndlessHud used={session.strikes?.used ?? 0} max={session.strikes?.max ?? 3} moves={s.moves} />;

  const left = session.endsAt !== null ? Math.max(0, gameMinutes(session.endsAt - s.time)) : null;
  // Short of time, or a goal already lost: the panel says so by its edge and a mark, not by colour alone.
  const failed = session.goals.some((g) => g.state === "failed");
  const level = failed || (left !== null && left <= 5) ? "danger" : left !== null && left <= 15 ? "warning" : null;
  return (
    <aside
      className={`hud hud-mission${level ? ` hud-${level}` : ""}`}
      aria-label={t(session.mode === "career" ? "ui.hud.shiftGoals" : "ui.hud.scenarioGoals")}
    >
      <header className="hud-head">
        <h2>{t.w(session.title)}</h2>
        {left !== null && session.endsAt !== null && (
          <span className={`hud-clock${left <= 15 ? " urgent" : ""}`} title={t("ui.hud.endsAt", { time: simClock(session.endsAt) })}>
            {left <= 15 && <WarnMark />}
            {t("ui.hud.left", { time: `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}` })}
          </span>
        )}
      </header>
      <ul className="goal-rows compact">
        {session.goals.map((g) => (
          <li key={g.id} className={`goal-${g.state}`}>
            <span className="goal-mark" aria-hidden>
              {g.state === "met" ? "✓" : g.state === "failed" ? "✕" : "·"}
            </span>
            <span>{t.w(g.label)}</span>
            <b>{t.w(g.value)}</b>
            <span className="goal-target">{t.w(g.target)}</span>
          </li>
        ))}
      </ul>
    </aside>
  );
}

function EndlessHud({ used, max, moves }: { used: number; max: number; moves: number }) {
  const [best, setBest] = useState<EndlessRecord | null>(null);
  const t = useT();
  useEffect(() => {
    let live = true;
    void loadBest().then((r) => live && setBest(r));
    return () => {
      live = false;
    };
  }, []);
  // One more incident ends the run: danger. Any at all: warning.
  const level = used >= max - 1 && used > 0 ? "danger" : used > 0 ? "warning" : null;
  return (
    <aside className={`hud hud-mission${level ? ` hud-${level}` : ""}`} aria-label={t("mode.title.endless")}>
      <header className="hud-head">
        <h2>{t("mode.title.endless")}</h2>
      </header>
      <dl className="hud-figures">
        <div>
          <dt>{t("ui.hud.handled")}</dt>
          <dd>{t("ui.flights", { n: moves })}</dd>
        </div>
        <div>
          <dt>{t("ui.hud.best")}</dt>
          <dd>{best ? t("ui.flights", { n: best.movements }) : "—"}</dd>
        </div>
        <div className="hud-strikes">
          <dt>{t("ui.top.incidents")}</dt>
          <dd>
            {level && <WarnMark />}
            <span aria-hidden>
              {used}/{max}
            </span>
            <span className="strikes" role="img" aria-label={t("ui.hud.strikes", { used, max })}>
              {Array.from({ length: max }, (_, i) => (
                <span key={i} className={i < used ? "strike used" : "strike"} />
              ))}
            </span>
          </dd>
        </div>
      </dl>
      <p className="hud-line">
        {best
          ? moves > best.movements
            ? t("ui.hud.beating")
            : t("ui.hud.toGo", { n: best.movements - moves })
          : t("ui.hud.strikesRule", { max })}
      </p>
    </aside>
  );
}

function SandboxTools({ autopilot, weather }: { autopilot: boolean; weather: WeatherKind }) {
  const setAutopilot = useGame((s) => s.setAutopilot);
  const inject = useGame((s) => s.inject);
  const triggerable = useGame((s) => s.snapshot?.triggerable);
  const [open, setOpen] = useState(true);
  const t = useT();
  return (
    <aside className="hud hud-tools" aria-label={t("ui.hud.tools")}>
      <header className="hud-head">
        <h2>{t("mode.title.sandbox")}</h2>
        <button type="button" className="hud-fold" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          {open ? t("ui.hud.fold") : t("ui.hud.unfold")}
        </button>
      </header>
      {open && (
        <>
          <label className="hud-switch">
            <input type="checkbox" checked={autopilot} onChange={(e) => setAutopilot(e.target.checked)} />
            {t("ui.hud.autopilot")}
          </label>
          <div className="hud-group" role="group" aria-label={t("ui.hud.setWeather")}>
            <span className="hud-label">{t("ui.hud.weather")}</span>
            <div className="seg small">
              {WEATHERS.map((w) => (
                <button
                  key={w}
                  type="button"
                  className={weather === w ? "on" : ""}
                  aria-pressed={weather === w}
                  onClick={() => inject({ weather: w })}
                >
                  {t(`sim.weather.${w}`)}
                </button>
              ))}
            </div>
          </div>
          <div className="hud-group" role="group" aria-label={t("ui.hud.trigger")}>
            <span className="hud-label">{t("ui.hud.events")}</span>
            <div className="chips">
              {EVENTS.map((e) => (
                <button
                  key={e}
                  type="button"
                  onClick={() => inject({ event: e })}
                  disabled={triggerable !== undefined && !triggerable.includes(e)}
                >
                  {t(`ui.event.${e}`)}
                </button>
              ))}
            </div>
            {triggerable && EVENTS.some((e) => !triggerable.includes(e)) && (
              <p className="hud-note">{t("ui.hud.eventsUnavailable")}</p>
            )}
          </div>
        </>
      )}
      <Refusal aircraftId={null} />
    </aside>
  );
}
