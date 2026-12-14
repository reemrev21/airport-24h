/**
 * What the simulation says: the comms log, refusals, weather, the grade.
 * Radio phraseology stays English in both languages, as on a real frequency.
 */
import { plural } from "../format";
import type { Entry } from "../text";

export const SIM = {
  // Weather names, also used inside other lines.
  "sim.weather.CLEAR": { ko: "맑음", en: "Clear" },
  "sim.weather.CLOUDY": { ko: "흐림", en: "Cloudy" },
  "sim.weather.RAIN": { ko: "비", en: "Rain" },
  "sim.weather.FOG": { ko: "안개", en: "Fog" },
  "sim.weather.STORM": { ko: "뇌우", en: "Thunderstorm" },
  "sim.weather.SNOW": { ko: "눈", en: "Snow" },

  "sim.weatherNotice.CLEAR": { ko: "기상 변화: 맑음. 바람 {dir}° {kt}kt.", en: "Weather: clear. Wind {dir}° {kt}kt." },
  "sim.weatherNotice.CLOUDY": { ko: "기상 변화: 흐림. 바람 {dir}° {kt}kt.", en: "Weather: cloudy. Wind {dir}° {kt}kt." },
  "sim.weatherNotice.RAIN": {
    ko: "기상 변화: 비. 활주로가 젖어 착륙 활주 거리가 늘어납니다.",
    en: "Weather: rain. The wet runway lengthens landing rolls.",
  },
  "sim.weatherNotice.FOG": {
    ko: "기상 변화: 안개, 시정 {vis}m. 저시정 절차 — 지상 이동 속도 제한, 결심고도 복행 가능.",
    en: "Weather: fog, visibility {vis} m. Low-visibility procedures — slower taxiing, go-arounds possible at minimums.",
  },
  "sim.weatherNotice.STORM": {
    ko: "기상 변화: 뇌우, 바람 {dir}° {kt}kt. 최종 접근 중 윈드시어 복행 가능.",
    en: "Weather: thunderstorm, wind {dir}° {kt}kt. Windshear go-arounds possible on final.",
  },
  "sim.weatherNotice.SNOW": {
    ko: "기상 변화: 눈, 시정 {vis}m. 활주로에 눈이 쌓이면 제설 작업으로 폐쇄됩니다. 출발기는 제빙이 필요합니다.",
    en: "Weather: snow, visibility {vis} m. Snow on the runway closes it for clearing. Departures need de-icing.",
  },

  // Reasons, inside go-around and closure lines.
  "sim.reason.minimums": { ko: "결심고도에서 활주로 미확인", en: "runway not in sight at minimums" },
  "sim.reason.windshear": { ko: "윈드시어 경보", en: "windshear alert" },
  "sim.reason.snowMinimums": { ko: "강설로 활주로 미확인", en: "runway not in sight in snow" },
  "sim.reason.gusts": { ko: "돌풍", en: "gusts" },
  "sim.reason.atc": { ko: "관제 지시", en: "ATC instruction" },
  "sim.reason.unstable": { ko: "불안정 접근", en: "unstable approach" },
  "sim.reason.runwayClosed": { ko: "활주로 폐쇄", en: "runway closed" },
  "sim.reason.birdDebris": { ko: "조류 충돌 잔해 수거", en: "Bird strike debris" },
  "sim.reason.snowOnRunway": { ko: "활주로 적설", en: "Snow on the runway" },
  "sim.reason.birds": { ko: "활주로 주변 조류 떼 출현", en: "Birds flocking near the runway" },
  "sim.reason.fod": { ko: "활주로 이물질(FOD) 신고", en: "Foreign object (FOD) reported on the runway" },

  "sim.closure.work.SNOW_REMOVAL": { ko: "제설", en: "snow clearing" },
  "sim.closure.work.BIRD_STRIKE": { ko: "잔해 수거", en: "debris removal" },
  "sim.closure.work.INSPECTION": { ko: "점검", en: "inspection" },
  "sim.closure.done.SNOW_REMOVAL": { ko: "제설 완료", en: "cleared of snow" },
  "sim.closure.done.BIRD_STRIKE": { ko: "잔해 수거 완료", en: "debris cleared" },
  "sim.closure.done.INSPECTION": { ko: "점검 완료", en: "inspection complete" },

  // Delay notes appended to landing and pushback lines.
  "sim.note.onTime": { ko: " (정시)", en: " (on time)" },
  "sim.note.onTimeLate": { ko: " (+{min}분, 정시)", en: " (+{min} min, on time)" },
  "sim.note.late": { ko: " (지연 +{min}분)", en: " (delayed +{min} min)" },

  // Clearances read back on frequency.
  "sim.atc.clearedToLand": { ko: "{cs}, runway {rwy} cleared to land.", en: "{cs}, runway {rwy} cleared to land." },
  "sim.atc.hold": { ko: "{cs}, hold as published.", en: "{cs}, hold as published." },
  "sim.atc.holdPosition": { ko: "{cs}, hold position.", en: "{cs}, hold position." },
  "sim.atc.continueTaxi": { ko: "{cs}, continue taxi.", en: "{cs}, continue taxi." },
  "sim.atc.pushback": { ko: "{cs}, pushback approved.{delay}", en: "{cs}, pushback approved.{delay}" },
  "sim.atc.taxi": { ko: "{cs}, taxi to holding point runway {rwy}.", en: "{cs}, taxi to holding point runway {rwy}." },
  "sim.atc.lineUp": { ko: "{cs}, runway {rwy} line up and wait.", en: "{cs}, runway {rwy} line up and wait." },
  "sim.atc.takeoff": { ko: "{cs}, runway {rwy} cleared for takeoff.", en: "{cs}, runway {rwy} cleared for takeoff." },

  // Command refusals.
  "sim.cmd.noAircraft": { ko: "해당 항공기가 없습니다", en: "No such aircraft" },
  "sim.cmd.notNow": { ko: "{cs}: 현재 단계({phase})에서 불가능한 지시", en: "{cs} can't take that instruction now ({phase})" },
  "sim.cmd.noRoute": { ko: "경로 없음", en: "No route" },
  "sim.gate.unknown": { ko: "{gate} 게이트 없음", en: "There is no gate {gate}" },
  "sim.gate.heavyOnly": {
    ko: "A380은 대형기 전용 게이트에만 주기 가능 ({gate} 불가)",
    en: "The A380 can only park at the heavy stand ({gate} can't take it)",
  },
  "sim.gate.outOfService": { ko: "{gate} 탑승교 고장 — {until}까지 사용 불가", en: "{gate} jet bridge out of service until {until}" },
  "sim.gate.inUse": { ko: "{gate} 사용 중 ({cs})", en: "{gate} in use ({cs})" },
  "sim.gate.noRouteCalc": { ko: "경로 계산 불가", en: "Can't work out a route" },
  "sim.gate.passed": { ko: "{gate}까지 경로 없음 (이미 지나침)", en: "No route to {gate} (already passed)" },
  "sim.injectUnavailable": {
    ko: "지금은 일으킬 수 없습니다 — 해당하는 항공기나 조건이 없습니다.",
    en: "Can't trigger that now — no aircraft or conditions fit.",
  },

  // The comms log.
  "sim.opening": { ko: "공항 운영을 시작합니다. 사용 활주로 09, {weather}.", en: "Airport open. Runway 09 in use. Weather: {weather}." },
  "sim.autopilotOn": { ko: "자동 관제를 시작합니다.", en: "Automatic control on." },
  "sim.autopilotOff": { ko: "자동 관제를 끝내고 관제권을 넘깁니다.", en: "Automatic control off — you have control." },
  "sim.entered": {
    ko: "{cs} ({type}, {origin}발) 접근 관제 구역 진입.",
    en: "{cs} ({type} from {origin}) entering approach control.",
  },
  "sim.holdingShort": { ko: "{cs}, 활주로 {rwy} 정지선 대기 중.", en: "{cs} holding short of runway {rwy}." },
  "sim.holdNoClearance": { ko: "{cs} 착륙 허가 없음 — 체공 대기 진입.", en: "{cs} has no landing clearance — entering the hold." },
  "sim.shortFinalOccupied": {
    ko: "{cs} 단거리 최종접근 — 활주로 점유 중! 복행 검토 필요.",
    en: "{cs} on short final — runway occupied! Consider a go-around.",
  },
  "sim.incursionLanding": { ko: "{cs} 활주로 점유 중 착륙 — 활주로 침범!", en: "{cs} landed on an occupied runway — runway incursion!" },
  "sim.landed": { ko: "{cs} 착륙.{delay}", en: "{cs} landed.{delay}" },
  "sim.emergencyLanded": {
    ko: "{cs} 비상 착륙 완료 — 신속 처리 (+{pts}).",
    en: "{cs} emergency landing complete — handled in time (+{pts}).",
  },
  "sim.arffInspecting": {
    ko: "{cs} 활주로 정지 — 소방대 기체 점검 중. {until}까지 활주로를 점유합니다.",
    en: "{cs} stopped on the runway — fire crews inspecting. Runway occupied until {until}.",
  },
  "sim.arffDone": {
    ko: "{cs} 소방 점검 완료 — 이상 없음, 자력으로 활주로 이탈.",
    en: "{cs} inspection complete — no damage, vacating under its own power.",
  },
  "sim.onStand": {
    ko: "{arr} {gate} 주기 완료 → 지상 조업 시작 ({cs}).",
    en: "{arr} on stand {gate} → turnaround started ({cs}).",
  },
  "sim.birdCheck": { ko: "{cs} 조류 충돌 기체 점검 — 지상 조업 +{min}분.", en: "{cs} bird strike inspection — turnaround +{min} min." },
  "sim.noGate": { ko: "{cs} 게이트 미배정 — 유도로 대기 중.", en: "{cs} has no gate — waiting on the taxiway." },
  "sim.deice": {
    ko: "{cs} 강설 — 출발 전 제빙 작업 추가 (+{min}분).",
    en: "{cs}: snowing — de-icing added before departure (+{min} min).",
  },
  "sim.ready": { ko: "{cs} 지상 조업 완료 — 푸시백 요청.", en: "{cs} turnaround complete — requesting pushback." },
  "sim.pushedBack": { ko: "{cs} 푸시백 완료 — 지상 이동 허가 대기.", en: "{cs} pushback complete — awaiting taxi clearance." },
  "sim.incursionTakeoff": {
    ko: "{cs} 활주로 점유 중 이륙 개시 — 활주로 침범!",
    en: "{cs} started its takeoff roll on an occupied runway — runway incursion!",
  },
  "sim.tookOff": { ko: "{cs} 이륙 → {dest}.", en: "{cs} airborne → {dest}." },
  "sim.handoff": { ko: "{cs} 출발 관제로 이양.", en: "{cs} handed off to departure." },
  "sim.goAround": { ko: "{cs} 복행 ({reason}).", en: "{cs} going around ({reason})." },
  "sim.sessionEnd": { ko: "{title} — {reason}", en: "{title} — {reason}" },
  "sim.runwayReopened": { ko: "활주로 {rwy} {done} — 운영 재개.", en: "Runway {rwy} {done} — back in use." },
  "sim.gateRestored": { ko: "{gate} 탑승교 복구 — 다시 배정할 수 있습니다.", en: "{gate} jet bridge repaired — available again." },
  "sim.emergencyOverdue.FUEL": {
    ko: "{cs} 연료 비상 — 제한 시간 내 착륙 실패! 연료 고갈 위험.",
    en: "{cs} fuel emergency — not down in time! Risk of fuel exhaustion.",
  },
  "sim.emergencyOverdue.ENGINE": { ko: "{cs} 엔진 고장 — 제한 시간 내 착륙 실패!", en: "{cs} engine failure — not down in time!" },
  "sim.runwayClosed": {
    ko: "{reason} — 활주로 {rwy} {work}, {until}까지 폐쇄.",
    en: "{reason} — runway {rwy} closed for {work} until {until}.",
  },
  "sim.landingCancelledClosed": { ko: "{cs}, 착륙 허가 취소 — 활주로 폐쇄.", en: "{cs}, landing clearance cancelled — runway closed." },
  "sim.windEased": { ko: "바람이 잦아들었습니다 — 활주로 {rwy} 계속 사용.", en: "The wind has eased — staying on runway {rwy}." },
  "sim.runwayChangeAnnounced": {
    ko: "바람 {wind} — 배풍 한계 초과. 활주로 {rwy}(으)로 방향 전환을 준비합니다. 착륙·이륙 허가 보류.",
    en: "Wind {wind} — tailwind limit exceeded. Preparing to change to runway {rwy}. Landing and takeoff clearances on hold.",
  },
  "sim.landingCancelledChange": {
    ko: "{cs}, 착륙 허가 취소 — 사용 활주로 변경.",
    en: "{cs}, landing clearance cancelled — runway change.",
  },
  "sim.runwayChanged": {
    ko: "사용 활주로 {rwy}(으)로 변경 완료 — 접근·출발 방향이 바뀌었습니다.",
    en: "Runway {rwy} now in use — approaches and departures have turned around.",
  },
  "sim.mayday.FUEL": {
    ko: "MAYDAY — {cs} 연료 비상 선언. {until}까지 착륙시켜야 합니다.",
    en: "MAYDAY — {cs} declares a fuel emergency. Get it down by {until}.",
  },
  "sim.mayday.ENGINE": {
    ko: "MAYDAY — {cs} 엔진 1기 고장 선언 — 소방대 출동 대기. {until}까지 착륙시켜야 합니다.",
    en: "MAYDAY — {cs} declares an engine failure — fire crews standing by. Get it down by {until}.",
  },
  "sim.gateFailure": { ko: "{gate} 탑승교 고장 — {until}까지 사용할 수 없습니다.", en: "{gate} jet bridge failure — out of service until {until}." },
  "sim.maintenance": {
    ko: "{cs} 기체 결함 정비 — 출발 예정 {from} → {to}.",
    en: "{cs} technical fault under repair — departure {from} → {to}.",
  },
  "sim.birdStrike": {
    ko: "{cs} 조류 충돌 보고 — 착륙 후 활주로 잔해 수거, 게이트에서 기체 점검이 필요합니다.",
    en: "{cs} reports a bird strike — runway debris check after landing, airframe check at the gate.",
  },
  "sim.strongWind": { ko: "강풍 주의보 — 서풍 {wind}, 돌풍 동반.", en: "Strong wind warning — westerly {wind}, gusting." },
  "sim.originDelay": {
    ko: "{cs} 출발지({origin}) 지연 — 도착 예정 {from} → {to}.",
    en: "{cs} delayed at {origin} — arrival {from} → {to}.",
  },
  "sim.diversions": {
    ko: "인근 공항 기상 악화 — 회항기 {n}편 추가 접수 ({names}).",
    en: (p) => `Bad weather nearby — accepting ${plural(p.n!, "diversion")} (${p.names}).`,
  },
  "sim.gateAssigned": { ko: "{cs}, {gate} 배정.", en: "{cs}, gate {gate}." },
  "sim.separationLoss": { ko: "{a} / {b} 분리 간격 위반!", en: "{a} / {b} loss of separation!" },
  "sim.collision": { ko: "{a}와(과) {b} 충돌!", en: "{a} and {b} collided!" },

  // Controller evaluation.
  "sim.grade.S": { ko: "탁월", en: "Outstanding" },
  "sim.grade.A": { ko: "우수", en: "Excellent" },
  "sim.grade.B": { ko: "양호", en: "Good" },
  "sim.grade.C": { ko: "보통", en: "Fair" },
  "sim.grade.D": { ko: "미흡", en: "Poor" },
  "sim.eval.collisions": { ko: "충돌 {n}건", en: (p) => plural(p.n!, "collision") },
  "sim.eval.noViolations": { ko: "위반 없음", en: "No violations" },
  "sim.eval.violations": { ko: "위반 {n}건", en: (p) => plural(p.n!, "violation") },
  "sim.eval.noMovements": { ko: "처리 편수 없음", en: "No flights handled" },
  "sim.eval.onTimeRate": { ko: "정시율 {pct}%", en: "{pct}% on time" },
  "sim.eval.handled": { ko: "{n}편 처리", en: (p) => `${plural(p.n!, "flight")} handled` },
  "sim.eval.handledOfDue": { ko: "{n}편 / 예정 {due}편", en: "{n} of {due} scheduled flights" },
  "sim.eval.emergencyLanded": { ko: "{n} / {of}대 착륙", en: "{n} of {of} landed" },
} satisfies Record<string, Entry>;
