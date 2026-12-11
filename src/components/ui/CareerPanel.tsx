"use client";
import { useState } from "react";
import { hoursMinutes } from "@/client/records";
import {
  type CareerProfile,
  FACILITIES,
  airportRank,
  buyFacility,
  cannotBuy,
  planShift,
} from "@/sim/career";
import { WEATHER_LABEL } from "@/sim/weather";

export function trafficLabel(density: number): string {
  if (density < 0.95) return "교통량 적음";
  if (density < 1.15) return "교통량 보통";
  if (density < 1.3) return "교통량 많음";
  return "교통량 혼잡";
}

export function won(n: number): string {
  return `${n.toLocaleString("ko-KR")}만 원`;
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
  const rank = airportRank(profile.facilities);
  const plan = planShift(profile);
  const recent = profile.history.slice(-7);

  return (
    <>
      <header className="career-head">
        <div>
          <h2>{rank.name}</h2>
          <p className="career-tier" aria-label={`공항 등급 ${rank.tier}단계 중 ${rank.tier}`}>
            {[1, 2, 3].map((t) => (
              <span key={t} className={t <= rank.tier ? "on" : ""} />
            ))}
          </p>
        </div>
        <dl className="career-funds">
          <dt>예산</dt>
          <dd>{won(profile.funds)}</dd>
        </dl>
      </header>

      <div className="career-shift" aria-label="다음 근무">
        <span className="career-day">{plan.day}일차</span>
        <span className="scenario-meta">
          <span>{pad(plan.startHour)}</span>
          <span>{WEATHER_LABEL[plan.weather]}</span>
          <span>{hoursMinutes(plan.minutes)}</span>
        </span>
        <span className="scenario-brief">
          {trafficLabel(plan.density)}
          {plan.events ? ", 돌발 상황 있음" : ", 첫날이라 돌발 상황 없음"}
        </span>
      </div>
      <p className="menu-note">
        근무가 끝나면 평가 등급과 처리 편수만큼 예산이 들어옵니다. 한 편도 처리하지 못했거나 충돌이 나면 그날은 한
        푼도 받지 못하고, 사고·위반은 벌금입니다.
      </p>

      <section aria-label="시설 공사">
        <h3 className="career-sub">시설 공사</h3>
        <ul className="works">
          {FACILITIES.map((f) => {
            const why = cannotBuy(profile, f.id);
            const built = why === "완공";
            return (
              <li key={f.id} className={built ? "built" : ""}>
                <span className="work-name">{f.name}</span>
                <span className="work-effect">{f.effect}</span>
                {built ? (
                  <span className="work-done">완공</span>
                ) : (
                  <button
                    type="button"
                    className="work-buy"
                    disabled={why !== null}
                    title={why ?? undefined}
                    aria-label={`${f.name} 착공, ${won(f.cost)}`}
                    onClick={() => onChange(buyFacility(profile, f.id))}
                  >
                    <span>{won(f.cost)}</span>
                    <span className="work-why">{why ?? "착공"}</span>
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {recent.length > 0 && (
        <section aria-label="최근 근무">
          <h3 className="career-sub">최근 근무</h3>
          <ol className="shifts">
            {recent.map((s) => (
              <li key={s.day} title={`${s.day}일차 · ${s.movements}편 · ${won(s.earned)}`}>
                <span className={`grade-chip grade-${s.grade}`}>{s.grade}</span>
                <span>{s.day}일</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      <div className="career-reset">
        {confirmReset ? (
          <>
            <span>예산과 시설이 모두 사라집니다.</span>
            <button
              type="button"
              onClick={() => {
                setConfirmReset(false);
                onReset();
              }}
            >
              처음부터 다시
            </button>
            <button type="button" onClick={() => setConfirmReset(false)}>
              취소
            </button>
          </>
        ) : (
          <button type="button" onClick={() => setConfirmReset(true)}>
            커리어 초기화
          </button>
        )}
      </div>
    </>
  );
}
