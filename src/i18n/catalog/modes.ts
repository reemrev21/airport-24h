/** Game modes, scenarios, session goals and results, and the career. */
import { plural } from "../format";
import type { Entry } from "../text";

export const MODES = {
  "mode.title.tutorial": { ko: "튜토리얼", en: "Tutorial" },
  "mode.title.endless": { ko: "무한 관제", en: "Endless" },
  "mode.title.scenario": { ko: "시나리오", en: "Scenario" },
  "mode.title.sandbox": { ko: "샌드박스", en: "Sandbox" },
  "mode.title.observe": { ko: "관찰", en: "Observe" },
  "mode.title.career": { ko: "커리어", en: "Career" },

  "mode.scenario.snow.title": { ko: "폭설 속 첫 비행", en: "First Flight in a Blizzard" },
  "mode.scenario.snow.brief": { ko: "새벽부터 눈이 그치지 않습니다.", en: "It has been snowing since dawn." },
  "mode.scenario.snow.detail": {
    ko: "눈이 쌓이면 활주로가 제설로 닫히고, 출발기는 모두 제빙을 거쳐야 합니다. 활주로가 열려 있는 동안 착륙과 이륙을 몰아서 처리하세요.",
    en: "When snow builds up the runway closes for clearing, and every departure needs de-icing. Get landings and takeoffs through while the runway is open.",
  },
  "mode.scenario.mayday.title": { ko: "메이데이", en: "Mayday" },
  "mode.scenario.mayday.brief": { ko: "오후 러시아워에 비상기 두 대가 들어옵니다.", en: "Two emergencies arrive in the afternoon rush." },
  "mode.scenario.mayday.detail": {
    ko: "연료 부족 항공기와 엔진 고장 항공기가 차례로 비상을 선언합니다. 제한 시간 안에 둘 다 내려야 합니다. 엔진 고장기는 활주로에 멈춰 소방대 점검을 받습니다.",
    en: "A flight low on fuel and one with an engine failure declare emergencies in turn. Land both before time runs out. The engine-failure aircraft stops on the runway for a fire crew inspection.",
  },
  "mode.scenario.fog.title": { ko: "안개 속 퇴근길", en: "Rush Hour in the Fog" },
  "mode.scenario.fog.brief": { ko: "저녁 피크에 시정 500m 아래.", en: "Evening peak, visibility under 500 m." },
  "mode.scenario.fog.detail": {
    ko: "저시정 절차로 지상 이동이 느려지고, 결심고도에서 활주로가 안 보이면 복행합니다. 줄어든 처리 능력으로 출발 정시율을 지켜내세요.",
    en: "Low-visibility procedures slow ground traffic, and aircraft go around if they can't see the runway at minimums. Keep departures on time with less capacity.",
  },
  "mode.scenario.wind.title": { ko: "바람이 돌아선다", en: "The Wind Turns" },
  "mode.scenario.wind.brief": { ko: "오전 중 서풍 돌풍, 사용 활주로가 바뀝니다.", en: "Gusty westerlies this morning — the runway in use changes." },
  "mode.scenario.wind.detail": {
    ko: "강풍으로 활주로 방향이 09에서 27로 바뀝니다. 전환하는 동안에는 활주로를 쓸 수 없고, 지상 흐름도 반대로 돕니다. 이어서 활주로 점검까지 겹칩니다.",
    en: "Strong wind swings the runway from 09 to 27. The runway is unusable during the change, and ground flows reverse. Then a runway inspection follows.",
  },
  "mode.scenario.storm.title": { ko: "오후의 뇌우", en: "Afternoon Thunderstorm" },
  "mode.scenario.storm.brief": { ko: "흐리던 하늘에 뇌우가 몰려옵니다.", en: "A thunderstorm rolls in under grey skies." },
  "mode.scenario.storm.detail": {
    ko: "시작하고 얼마 지나지 않아 뇌우가 들어옵니다. 젖은 활주로에서는 착륙 활주가 길어지고, 최종 접근 중 윈드시어로 복행이 잦아집니다. 복행한 항공기가 다시 들어올 자리를 남겨 두고, 비로 바뀐 뒤에 밀린 출발을 내보내세요.",
    en: "A thunderstorm arrives soon after you start. Landings roll out longer on the wet runway, and windshear on short final means more go-arounds. Leave room for aircraft coming back around, then clear the departure backlog once it eases to rain.",
  },
  "mode.scenario.birds.title": { ko: "철새의 계절", en: "Migration Season" },
  "mode.scenario.birds.brief": { ko: "아침 러시아워에 조류 충돌이 이어집니다.", en: "Bird strikes keep coming in the morning rush." },
  "mode.scenario.birds.detail": {
    ko: "도착기 두 대가 차례로 조류 충돌을 보고합니다. 착륙한 뒤 활주로가 잔해 수거로 닫히고, 그 항공기는 게이트에서 기체 점검을 받아 출발이 늦어집니다. 그사이 탑승교 하나도 고장 납니다. 활주로가 닫히기 전에 출발기를 먼저 내보내 정시율을 지키세요.",
    en: "Two arrivals report bird strikes in turn. After each lands the runway closes for debris removal, and that aircraft is inspected at the gate, delaying its departure. A jet bridge fails in between. Get departures out before the runway closes to keep them on time.",
  },
  "mode.scenario.divert.title": { ko: "갈 곳 없는 밤", en: "Nowhere Else to Land" },
  "mode.scenario.divert.brief": { ko: "비 오는 밤, 회항기가 몰려옵니다.", en: "A rainy night, and diversions are pouring in." },
  "mode.scenario.divert.detail": {
    ko: "이웃 공항이 닫혀 예정에 없던 항공기가 두 차례 무리 지어 들어옵니다. 게이트가 금세 모자라고, 탑승교 하나는 고장으로 쓸 수 없습니다. 출발기를 서둘러 내보내 게이트를 비우고, 공중 대기가 길어지지 않게 착륙 순서를 정하세요.",
    en: "A neighbouring airport has closed, and unscheduled aircraft arrive in two waves. Gates run short fast, and one jet bridge is out of service. Push departures out to free gates, and order the landings so nobody holds for long.",
  },

  "mode.hm": { ko: "{h}시간 {m}분", en: "{h} h {m} min" },
  "mode.list": { ko: "{a}, {b}", en: "{a}, {b}" },

  // Session goals: label, value, target.
  "mode.goal.time": { ko: "운영 시간", en: "Time on duty" },
  "mode.goal.movements": { ko: "처리 편수", en: "Flights handled" },
  "mode.goal.incidents": { ko: "사고·위반", en: "Incidents" },
  "mode.goal.onTime": { ko: "정시율", en: "On time" },
  "mode.goal.emergencies": { ko: "비상기 착륙", en: "Emergencies landed" },
  "mode.goal.flights": { ko: "{n}편", en: "{n}" },
  "mode.goal.times": { ko: "{n}회", en: "{n}" },
  "mode.goal.aircraft": { ko: "{n}대", en: "{n}" },
  "mode.goal.atLeastFlights": { ko: "{n}편 이상", en: "{n} or more" },
  "mode.goal.none": { ko: "없이", en: "none" },
  "mode.goal.atMostTimes": { ko: "{n}회 이하", en: "{n} or fewer" },
  "mode.goal.atLeastPct": { ko: "{pct}% 이상", en: "{pct}% or more" },
  "mode.goal.emergencyTarget": { ko: "{n}대 제한 시간 내", en: "{n} in time" },

  // Session results.
  "mode.result.tutorialStopped": { ko: "튜토리얼 중단", en: "Tutorial stopped" },
  "mode.result.tutorialCrash": { ko: "충돌 사고가 났습니다. 처음부터 다시 해 보세요.", en: "There was a collision. Try again from the start." },
  "mode.result.tutorialDone": { ko: "튜토리얼 완료", en: "Tutorial complete" },
  "mode.result.tutorialDoneReason": {
    ko: "착륙 허가, 게이트 배정, 푸시백, 지상 유도, 이륙 허가까지 관제의 한 바퀴를 마쳤습니다. 이제 무한 관제나 커리어에서 실제 교통량을 맡아 보세요.",
    en: "Landing clearance, gate, pushback, taxi and takeoff clearance — you've run the full cycle. Now take on real traffic in Endless or Career.",
  },
  "mode.result.endlessOver": { ko: "관제 종료", en: "Shift over" },
  "mode.result.endlessCrash": {
    ko: "충돌 사고로 공항이 폐쇄됐습니다. {time} 동안 {n}편을 처리했습니다.",
    en: (p) => `A collision closed the airport. You handled ${plural(p.n!, "flight")} in ${p.time}.`,
  },
  "mode.result.endlessStrikes": {
    ko: "사고·위반 {strikes}회로 관제석에서 물러납니다. {time} 동안 {n}편을 처리했습니다.",
    en: (p) => `${plural(p.strikes!, "incident")} — you're relieved from the position. You handled ${plural(p.n!, "flight")} in ${p.time}.`,
  },
  "mode.result.scenarioFailed": { ko: "시나리오 실패", en: "Scenario failed" },
  "mode.result.scenarioWon": { ko: "시나리오 성공", en: "Scenario complete" },
  "mode.result.collision": { ko: "충돌 사고가 났습니다.", en: "There was a collision." },
  "mode.result.goalFailed": { ko: "{label} {value} — 목표 {target}.", en: "{label}: {value} — goal {target}." },
  "mode.result.missedGoal": { ko: "{label} {value}(목표 {target})", en: "{label} {value} (goal {target})" },
  "mode.result.timeUp": { ko: "시간 종료. {missed}.", en: "Time's up. {missed}." },
  "mode.result.allGoals": { ko: "{title} — 모든 목표를 달성했습니다.", en: "{title} — every goal met." },

  // Career.
  "mode.career.shiftTitle": { ko: "{day}일차 근무", en: "Day {day} shift" },
  "mode.career.shiftStopped": { ko: "근무 중단", en: "Shift stopped" },
  "mode.career.shiftCrash": {
    ko: "충돌 사고로 공항이 폐쇄됐습니다. 오늘 보수는 없습니다.",
    en: "A collision closed the airport. No pay today.",
  },
  "mode.career.shiftOver": { ko: "근무 종료", en: "Shift complete" },
  "mode.career.shiftOverReason": {
    ko: "{day}일차 근무를 마쳤습니다. {n}편을 처리했습니다.",
    en: (p) => `Day ${p.day} done. You handled ${plural(p.n!, "flight")}.`,
  },
  "mode.career.built": { ko: "완공", en: "Built" },
  "mode.career.requires": { ko: "{name} 필요", en: "Needs {name}" },
  "mode.career.noFunds": { ko: "예산 부족", en: "Not enough funds" },

  "mode.rank.1": { ko: "지방 공항", en: "Local airport" },
  "mode.rank.2": { ko: "지역 거점공항", en: "Regional hub" },
  "mode.rank.3": { ko: "국제공항", en: "International airport" },

  "mode.facility.GROUND_CREW.name": { ko: "지상 조업 인력 증원", en: "More ground crew" },
  "mode.facility.GROUND_CREW.effect": { ko: "지상 조업 시간 20% 단축", en: "Turnarounds 20% faster" },
  "mode.facility.SNOW_FLEET.name": { ko: "제설·제빙 장비", en: "Snow and de-icing fleet" },
  "mode.facility.SNOW_FLEET.effect": { ko: "활주로 제설과 제빙 시간 절반", en: "Snow clearing and de-icing take half the time" },
  "mode.facility.RAPID_EXITS.name": { ko: "고속 탈출 유도로", en: "Rapid exit taxiways" },
  "mode.facility.RAPID_EXITS.effect": { ko: "착륙기가 더 빨리 활주로를 비움", en: "Arrivals vacate the runway sooner" },
  "mode.facility.CAT3.name": { ko: "CAT III 계기착륙시설", en: "CAT III ILS" },
  "mode.facility.CAT3.effect": { ko: "안개·눈 속 복행 확률 75% 감소", en: "75% fewer go-arounds in fog and snow" },
  "mode.facility.EXTRA_GATES.name": { ko: "터미널 확장", en: "Terminal expansion" },
  "mode.facility.EXTRA_GATES.effect": { ko: "게이트 G5·G6 추가, 주기장 여유", en: "Adds gates G5 and G6 for more stand space" },
  "mode.facility.HEAVY_GATE.name": { ko: "대형기 전용 게이트", en: "Heavy aircraft gate" },
  "mode.facility.HEAVY_GATE.effect": { ko: "G2를 코드 F로 개조, A380 취항", en: "Rebuilds G2 as a code F stand — the A380 arrives" },
} satisfies Record<string, Entry>;
