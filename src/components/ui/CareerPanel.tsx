"use client";
import { useState } from "react";
import { decodeCareer, encodeCareer } from "@/client/careerCode";
import { type T, useT } from "@/client/lang";
import { hoursMinutes } from "@/client/records";
import {
  type CareerProfile,
  FACILITIES,
  airportRank,
  buyFacility,
  cannotBuy,
  planShift,
} from "@/sim/career";

function trafficKey(density: number) {
  if (density < 0.95) return "ui.career.traffic.light" as const;
  if (density < 1.15) return "ui.career.traffic.normal" as const;
  if (density < 1.3) return "ui.career.traffic.heavy" as const;
  return "ui.career.traffic.packed" as const;
}

/** Funds are counted in units of 10,000 won. */
export function won(t: T, n: number): string {
  return t("ui.money", { n });
}

function pad(h: number): string {
  return `${String(h).padStart(2, "0")}:00`;
}

/**
 * The career side of the mode menu: the airport as it stands, the next shift,
 * the works that can be bought with what the shifts have earned.
 */
export function CareerPanel({
  profile,
  onChange,
  onReset,
}: {
  profile: CareerProfile;
  onChange: (p: CareerProfile) => void;
  onReset: () => void;
}) {
  const [confirmReset, setConfirmReset] = useState(false);
  /** The code, shown to copy by hand when the clipboard is refused. */
  const [shownCode, setShownCode] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [pasted, setPasted] = useState("");
  const [told, setTold] = useState("");
  const t = useT();
  const rank = airportRank(profile.facilities);
  const plan = planShift(profile);
  const recent = profile.history.slice(-7);

  const copyCode = async () => {
    const code = encodeCareer(profile);
    setLoading(false);
    try {
      await navigator.clipboard.writeText(code);
      setShownCode(null);
      setTold(t("ui.career.codeCopied"));
    } catch {
      setShownCode(code);
      setTold(t("ui.career.codeManual"));
    }
  };

  const loadCode = () => {
    const loaded = decodeCareer(pasted);
    if (!loaded) {
      setTold(t("ui.career.codeBad"));
      return;
    }
    onChange(loaded);
    setLoading(false);
    setPasted("");
    setTold(t("ui.career.loaded", { day: loaded.day }));
  };

  return (
    <>
      <header className="career-head">
        <div>
          <h2>{t.w(rank.name)}</h2>
          <p className="career-tier" aria-label={t("ui.career.tier", { tier: rank.tier, max: 3 })}>
            {[1, 2, 3].map((n) => (
              <span key={n} className={n <= rank.tier ? "on" : ""} />
            ))}
          </p>
        </div>
        <dl className="career-funds">
          <dt>{t("ui.career.funds")}</dt>
          <dd>{won(t, profile.funds)}</dd>
        </dl>
      </header>

      <div className="career-shift" aria-label={t("ui.career.nextShift")}>
        <span className="career-day">{t("ui.top.day", { day: plan.day })}</span>
        <span className="scenario-meta">
          <span>{pad(plan.startHour)}</span>
          <span>{t(`sim.weather.${plan.weather}`)}</span>
          <span>{t.w(hoursMinutes(plan.minutes))}</span>
        </span>
        <span className="scenario-brief">
          {t(trafficKey(plan.density))}
          {t(plan.events ? "ui.career.events" : "ui.career.noEvents")}
        </span>
      </div>
      <p className="menu-note">{t("ui.career.payNote")}</p>

      <section aria-label={t("ui.career.works")}>
        <h3 className="career-sub">{t("ui.career.works")}</h3>
        <ul className="works">
          {FACILITIES.map((f) => {
            const why = cannotBuy(profile, f.id);
            const built = profile.facilities.includes(f.id);
            const name = t(`mode.facility.${f.id}.name`);
            return (
              <li key={f.id} className={built ? "built" : ""}>
                <span className="work-name">{name}</span>
                <span className="work-effect">{t(`mode.facility.${f.id}.effect`)}</span>
                {built ? (
                  <span className="work-done">{t("mode.career.built")}</span>
                ) : (
                  <button
                    type="button"
                    className="work-buy"
                    disabled={why !== null}
                    title={why ? t.w(why) : undefined}
                    aria-label={t("ui.career.buyLabel", { name, cost: won(t, f.cost) })}
                    onClick={() => onChange(buyFacility(profile, f.id))}
                  >
                    <span>{won(t, f.cost)}</span>
                    <span className="work-why">{why ? t.w(why) : t("ui.career.buy")}</span>
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {recent.length > 0 && (
        <section aria-label={t("ui.career.recent")}>
          <h3 className="career-sub">{t("ui.career.recent")}</h3>
          <ol className="shifts">
            {recent.map((s) => (
              <li
                key={s.day}
                title={`${t("ui.top.day", { day: s.day })} · ${t("ui.flights", { n: s.movements })} · ${won(t, s.earned)}`}
              >
                <span className={`grade-chip grade-${s.grade}`}>{s.grade}</span>
                <span>{t("ui.career.dayShort", { day: s.day })}</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      <section className="career-keep" aria-label={t("ui.career.codeLabel")}>
        <p className="menu-note">{t("ui.career.keptHere")}</p>
        <div className="career-reset">
          <button type="button" onClick={() => void copyCode()}>
            {t("ui.career.copyCode")}
          </button>
          <button
            type="button"
            aria-expanded={loading}
            onClick={() => {
              setLoading(!loading);
              setShownCode(null);
              setTold("");
            }}
          >
            {t("ui.career.loadCode")}
          </button>
          {confirmReset ? (
            <>
              <span>{t("ui.career.resetWarn")}</span>
              <button
                type="button"
                onClick={() => {
                  setConfirmReset(false);
                  setTold("");
                  onReset();
                }}
              >
                {t("ui.career.resetConfirm")}
              </button>
              <button type="button" onClick={() => setConfirmReset(false)}>
                {t("ui.cancel")}
              </button>
            </>
          ) : (
            <button type="button" onClick={() => setConfirmReset(true)}>
              {t("ui.career.reset")}
            </button>
          )}
        </div>
        {shownCode && (
          <textarea
            className="career-code"
            readOnly
            rows={3}
            value={shownCode}
            aria-label={t("ui.career.codeLabel")}
            onFocus={(e) => e.target.select()}
          />
        )}
        {loading && (
          <form
            className="career-load"
            onSubmit={(e) => {
              e.preventDefault();
              loadCode();
            }}
          >
            <textarea
              className="career-code"
              rows={3}
              value={pasted}
              onChange={(e) => setPasted(e.target.value)}
              aria-label={t("ui.career.codeLabel")}
              placeholder="A24H1.…"
              autoComplete="off"
              spellCheck={false}
              autoFocus
            />
            <div className="career-reset">
              <span>{t("ui.career.loadWarn")}</span>
              <button type="submit" disabled={!pasted.trim()}>
                {t("ui.career.load")}
              </button>
              <button type="button" onClick={() => setLoading(false)}>
                {t("ui.cancel")}
              </button>
            </div>
          </form>
        )}
        <p className="career-told" role="status">
          {told}
        </p>
      </section>
    </>
  );
}
