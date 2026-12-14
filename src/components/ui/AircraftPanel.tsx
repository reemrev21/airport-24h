"use client";
import {
  COMMAND_LABEL,
  MS_TO_KT,
  M_TO_FT,
  PHASE_LABEL,
  STOP_COMMANDS,
  flightDelay,
  gameMinutes,
  isArrivalSide,
  simClock,
} from "@/client/format";
import { useLayout } from "@/client/layout";
import { useGame } from "@/client/store";
import { AIRCRAFT_TYPES } from "@/sim/constants";
import type { CommandType, GateStatus } from "@/sim/types";

const NO_GATES: GateStatus[] = [];

/** What the selected aircraft is waiting for, in plain words. */
const HINT: Partial<Record<string, string>> = {
  APPROACH: "착륙 허가를 주면 최종 접근으로 들어갑니다. 허가가 없으면 접근 지점에서 체공 대기합니다.",
  HOLDING: "체공 대기 중입니다. 활주로가 비면 착륙을 허가하세요.",
  FINAL: "활주로에 다른 항공기가 있으면 복행시키세요.",
  AWAITING_GATE: "게이트가 없어 유도로에 멈춰 있습니다. 뒤따르는 항공기도 막힙니다.",
  READY: "지상 조업이 끝났습니다. 뒤쪽 유도선이 비었을 때 푸시백을 승인하세요.",
  AWAITING_TAXI: "푸시백을 마쳤습니다. 활주로 정지선까지 지상 이동을 허가하세요.",
  HOLD_SHORT: "활주로 앞에서 대기 중입니다. 접근 중인 항공기와의 간격을 확인하세요.",
  LINE_UP: "활주로에 정렬해 이륙 허가를 기다립니다. 이 동안 활주로는 점유 상태입니다.",
};

export function AircraftPanel() {
  const a = useGame((s) => s.snapshot?.aircraft.find((x) => x.id === s.selectedId) ?? null);
  const gates = useGame((s) => s.snapshot?.gates ?? NO_GATES);
  const now = useGame((s) => s.snapshot?.time ?? 0);
  const closure = useGame((s) => s.snapshot?.runwayClosure ?? null);
  const runway = useGame((s) => s.snapshot?.runway ?? "09");
  const runwayChange = useGame((s) => s.snapshot?.runwayChange ?? null);
  const send = useGame((s) => s.send);
  const select = useGame((s) => s.select);
  const camera = useGame((s) => s.camera);
  const setCamera = useGame((s) => s.setCamera);
  const mode = useGame((s) => s.snapshot?.session.mode ?? "endless");
  const autopilot = useGame((s) => s.snapshot?.session.autopilot ?? false);
  const layout = useLayout();

  if (!a) {
    return (
      <aside className="panel panel-empty">
        <p>항공기를 선택하면 비행 정보와 관제 지시가 여기에 표시됩니다.</p>
        <p className="panel-keys">
          <kbd>Space</kbd> 일시정지 · <kbd>Esc</kbd> 선택 해제·메뉴
        </p>
      </aside>
    );
  }

  const arrival = isArrivalSide(a.phase);
  const scheduled = arrival ? a.flight.sta : a.flight.std;
  const delay = flightDelay(a, now);
  // While the automatic controller runs the field the player only watches.
  const handsOff = autopilot;
  const commands = handsOff ? [] : a.available.filter((c): c is Exclude<CommandType, "ASSIGN_GATE"> => c !== "ASSIGN_GATE");
  const canGate = !handsOff && a.available.includes("ASSIGN_GATE");
  const perf = AIRCRAFT_TYPES[a.type];
  const waitsForRunway = ["APPROACH", "HOLDING", "GO_AROUND", "HOLD_SHORT", "AWAITING_TAXI", "TAXI_OUT"].includes(a.phase);
  const closureNote = closure !== null && waitsForRunway;
  const changeNote = !closureNote && runwayChange !== null && waitsForRunway;
  const closureWork =
    closure?.kind === "SNOW_REMOVAL" ? "제설하고" : closure?.kind === "BIRD_STRIKE" ? "잔해를 치우고" : "점검하고";

  return (
    <aside className="panel" aria-label={`${a.callsign} 정보`}>
      <header className={`panel-head ${arrival ? "strip-arr" : "strip-dep"}`}>
        <div>
          <h2>{a.callsign}</h2>
          <p>
            {a.flight.airline} · {perf.name}
          </p>
        </div>
        <button type="button" className="panel-close" onClick={() => select(null)} aria-label="선택 해제">
          ×
        </button>
      </header>

      <p className="panel-route">
        {a.flight.origin} <span aria-hidden>—</span> RKXX <span aria-hidden>—</span> {a.flight.destination}
      </p>

      <dl className="panel-data">
        <div>
          <dt>단계</dt>
          <dd>{PHASE_LABEL[a.phase]}</dd>
        </div>
        <div>
          <dt>고도</dt>
          <dd>{a.onGround ? "지상" : `${Math.round((a.alt * M_TO_FT) / 10) * 10} ft`}</dd>
        </div>
        <div>
          <dt>속도</dt>
          <dd>{Math.round(a.speed * MS_TO_KT)} kt</dd>
        </div>
        <div>
          <dt>게이트</dt>
          <dd>{a.gate ?? "미배정"}</dd>
        </div>
        <div>
          <dt>{arrival ? "도착 예정" : "출발 예정"}</dt>
          <dd>{scheduled !== null ? simClock(scheduled) : "—"}</dd>
        </div>
        <div>
          <dt>지연</dt>
          <dd className={delay !== null && delay > 15 ? "late" : undefined}>
            {delay === null ? "—" : delay > 0 ? `+${delay}분` : "정시"}
          </dd>
        </div>
      </dl>

      {a.turnaround && (
        <ul className="turnaround" aria-label="지상 조업">
          {a.turnaround.map((t) => (
            <li key={t.key}>
              <span>{t.label}</span>
              <meter min={0} max={1} value={t.progress} />
            </li>
          ))}
        </ul>
      )}

      {a.emergency && (
        <p className="panel-emergency" role="alert">
          <b>MAYDAY · {a.emergency.kind === "FUEL" ? "연료 비상" : "엔진 고장"}</b>
          {a.emergency.inspectUntil !== null
            ? `활주로에 정지해 소방대가 점검 중입니다. ${simClock(a.emergency.inspectUntil)}에 끝납니다.`
            : a.emergency.overdue
            ? "제한 시간을 넘겼습니다. 즉시 착륙시키세요."
            : `${simClock(a.emergency.deadline)}까지 착륙해야 합니다 (남은 ${Math.max(0, gameMinutes(a.emergency.deadline - now))}분). 다른 항공기보다 먼저 착륙 허가를 주세요.`}
        </p>
      )}
      {closureNote && (
        <p className="panel-hint panel-hint-warn">
          {closure.reason} — 활주로 {runway}를 {closureWork} 있습니다. {simClock(closure.until)}에 다시 열립니다.
        </p>
      )}
      {changeNote && (
        <p className="panel-hint panel-hint-warn">
          배풍이 강해 활주로 {runwayChange}(으)로 바꾸는 중입니다. 착륙·이륙 중인 항공기가 모두 빠지면 전환되고, 그때 새
          방향으로 허가를 줄 수 있습니다.
        </p>
      )}
      {!closureNote && !changeNote && HINT[a.phase] && <p className="panel-hint">{HINT[a.phase]}</p>}
      {a.trafficHold && <p className="panel-hint">앞쪽 교통 때문에 정지해 있습니다. 앞 항공기가 움직이면 자동으로 이어갑니다.</p>}

      {handsOff && (
        <p className="panel-hint panel-hint-auto">
          {mode === "observe"
            ? "자동 관제가 지시합니다."
            : "자동 관제가 켜져 있습니다. 샌드박스 도구에서 끄면 직접 지시할 수 있습니다."}
        </p>
      )}

      {commands.length > 0 && (
        <div className="signs" role="group" aria-label="관제 지시">
          {commands.map((c) => (
            <button
              key={c}
              type="button"
              className={STOP_COMMANDS.has(c) ? "sign sign-stop" : "sign sign-go"}
              data-command={c}
              onClick={() => send({ type: c, aircraftId: a.id })}
            >
              {c === "TAXI_TO_RUNWAY" ? `${COMMAND_LABEL[c]} ${runway}` : COMMAND_LABEL[c]}
            </button>
          ))}
        </div>
      )}

      {canGate && (
        <div className="gates" role="group" aria-label="게이트 배정">
          <span className="gates-label">게이트 배정</span>
          {layout.gateIds.map((g) => {
            const st = gates.find((x) => x.id === g);
            const owner = st?.occupiedBy ?? st?.reservedBy ?? null;
            const mine = owner === a.id;
            const broken = st?.outOfServiceUntil ?? null;
            // An A380 only fits the code F stand.
            const tooSmall = a.type === "A380" && !layout.gates[g]?.heavy;
            return (
              <button
                key={g}
                type="button"
                className={`sign sign-location${mine ? " mine" : ""}${broken !== null ? " broken" : ""}${layout.gates[g]?.heavy ? " heavy" : ""}`}
                disabled={(owner !== null && !mine) || broken !== null || tooSmall}
                title={
                  broken !== null
                    ? `탑승교 고장 — ${simClock(broken)}까지`
                    : tooSmall
                      ? "A380은 대형기 게이트에만 댈 수 있습니다"
                      : owner && !mine
                        ? "사용 중"
                        : layout.gates[g]?.heavy
                          ? "대형기(A380) 게이트"
                          : undefined
                }
                onClick={() => send({ type: "ASSIGN_GATE", aircraftId: a.id, gate: g })}
              >
                {g}
              </button>
            );
          })}
        </div>
      )}

      <div className="panel-views" role="group" aria-label="이 항공기 보기">
        <button type="button" className={camera === "follow" ? "on" : ""} onClick={() => setCamera("follow")}>
          항공기 추적
        </button>
        <button type="button" className={camera === "tower" ? "on" : ""} onClick={() => setCamera("tower")}>
          관제탑에서 보기
        </button>
      </div>
    </aside>
  );
}
