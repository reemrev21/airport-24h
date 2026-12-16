/**
 * The tutorial coach's cards. Korean picks 이/가 and 을/를 by how the
 * callsign sounds, so those entries are functions; English has its own wording.
 */
import type { Entry, Params } from "../text";

/** Digits read with a final consonant: 영, 일, 삼, 육, 칠, 팔. */
const CLOSED_DIGITS = new Set(["0", "1", "3", "6", "7", "8"]);

/** Whether the word, read aloud in Korean, ends in a final consonant (callsigns end in digits). */
export function closedSyllable(word: string): boolean {
  const last = word.at(-1) ?? "";
  const code = last.charCodeAt(0);
  if (code >= 0xac00 && code <= 0xd7a3) return (code - 0xac00) % 28 !== 0;
  return CLOSED_DIGITS.has(last);
}

/** Word plus 이/가. */
const ga = (w: string | number | undefined) => `${w}${closedSyllable(String(w)) ? "이" : "가"}`;
/** Word plus 을/를. */
const ul = (w: string | number | undefined) => `${w}${closedSyllable(String(w)) ? "을" : "를"}`;

/** The departure's callsign, or a stand-in before it shows up. */
const depKo = (p: Params) => p.cs ?? "출발기";
const depEn = (p: Params) => p.cs ?? "The departure";

export const TUTORIAL = {
  "tut.coach.track": { ko: "{total}단계 중 {n}단계", en: "Step {n} of {total}" },
  "tut.coach.start": { ko: "시작하기", en: "Start" },

  // Select the aircraft, then press the button. `stacked` (1 or 0, added by the
  // coach card) is the phone layout, where strips and panel sit under the view.
  "tut.select": {
    ko: (p) => `${p.why} ${p.stacked ? "아래" : "왼쪽"} 스트립에서 ${ul(p.cs)} 누르세요. 화면 속 항공기를 눌러도 됩니다.`,
    en: (p) => `${p.why} Select ${p.cs} in the strips ${p.stacked ? "below" : "on the left"}, or the aircraft itself.`,
  },
  "tut.press": {
    ko: (p) => `${p.why} ${p.stacked ? "펼쳐진 스트립" : "오른쪽 패널"}에서 ${p.label} 버튼을 누르세요.`,
    en: (p) => `${p.why} Press ${p.label} in ${p.stacked ? "the open strip" : "the panel on the right"}.`,
  },

  "tut.welcome.title": { ko: "관제석에 앉았습니다", en: "You're in the tower seat" },
  "tut.welcome.body": {
    ko: (p) =>
      p.stacked
        ? "화면 아래에 항공기마다 한 장씩 비행 스트립이 쌓입니다. 스트립을 누르면 그 자리에서 펼쳐져 정보와 지시 버튼이 나옵니다. 최근 무전과 레이더는 맨 아래에 있고, 지난 무전은 「전체 기록」에서 봅니다. 착륙기 한 대와 출발기 한 대를 함께 처리해 봅시다."
        : "왼쪽에 항공기마다 한 장씩 비행 스트립이 쌓입니다. 스트립을 누르면 오른쪽에 그 항공기의 정보와 지시 버튼이 나옵니다. 아래에 최근 무전과 레이더가 있고, 지난 무전은 「전체 기록」(L)에서 봅니다. 착륙기 한 대와 출발기 한 대를 함께 처리해 봅시다.",
    en: (p) =>
      p.stacked
        ? "Under the view, the flight strips stack up, one per aircraft. Select a strip and it opens in place with the details and instruction buttons. The latest radio calls and the radar are at the bottom; older calls are under Full log. Let's handle one arrival and one departure together."
        : "On the left, the flight strips stack up, one per aircraft. Select a strip and its details and instruction buttons appear on the right. The latest radio calls and the radar are below; older calls are under Full log (L). Let's handle one arrival and one departure together.",
  },

  "tut.clear.waitTitle": { ko: "첫 항공기를 기다립니다", en: "Waiting for the first aircraft" },
  "tut.clear.waitBody": { ko: "접근 관제에서 착륙기를 넘겨받는 중입니다.", en: "Approach control is handing over the arrival." },
  "tut.clear.goAroundTitle": { ko: "복행 중입니다", en: "Going around" },
  "tut.clear.goAroundBody": {
    ko: (p) => `${ga(p.cs)} 착륙을 포기하고 다시 올라갑니다. 접근을 다시 시작하면 착륙 허가를 주세요.`,
    en: (p) => `${p.cs} has abandoned the landing and is climbing away. Clear it to land once it's back on approach.`,
  },
  "tut.clear.title": { ko: "착륙을 허가하세요", en: "Clear it to land" },
  "tut.clear.holding": {
    ko: (p) => `${ga(p.cs)} 허가를 기다리며 선회 중입니다.`,
    en: (p) => `${p.cs} is circling, waiting for a clearance.`,
  },
  "tut.clear.approach": {
    ko: (p) => `${ga(p.cs)} 활주로 ${p.rwy}로 접근하고 있습니다. 활주로가 비어 있으니 착륙을 허가합니다.`,
    en: (p) => `${p.cs} is approaching runway ${p.rwy}. The runway is free, so clear it to land.`,
  },

  "tut.gate.title": { ko: "게이트를 정하세요", en: "Pick a gate" },
  "tut.gate.select": {
    ko: (p) => `${ga(p.cs)} 내린 뒤 들어갈 게이트가 필요합니다. ${p.stacked ? "아래" : "왼쪽"} 스트립에서 ${ul(p.cs)} 누르세요.`,
    en: (p) => `${p.cs} needs a gate to go to after landing. Select ${p.cs} in the strips ${p.stacked ? "below" : "on the left"}.`,
  },
  "tut.gate.pick": {
    ko: (p) =>
      `${p.stacked ? "펼쳐진 스트립" : "오른쪽 패널"}의 게이트 중 비어 있는 곳을 하나 고르세요. 흐리게 보이는 게이트는 다른 항공기가 쓰고 있습니다. 착륙 전이라도 미리 정해 두면 내리자마자 곧장 들어갑니다.`,
    en: (p) =>
      `Choose a free gate in ${p.stacked ? "the open strip" : "the panel on the right"}; dimmed gates are in use. Assign it before landing and the aircraft heads straight there once down.`,
  },

  "tut.land.title": { ko: "착륙을 지켜보세요", en: "Watch it land" },
  "tut.land.body": {
    ko: (p) =>
      `${ga(p.cs)} 활주로 ${p.rwy}에 내립니다. 기다리는 동안 위쪽의 ×4, ×8로 시간을 빨리 감을 수 있습니다. 바쁠 때는 ‘정지’를 눌러 두고 생각해도 됩니다.`,
    en: (p) =>
      `${p.cs} is landing on runway ${p.rwy}. While you wait, ×4 and ×8 at the top speed things up. When it gets busy, press Pause and take your time.`,
  },

  "tut.pushback.waitTitle": { ko: "출발 준비를 기다립니다", en: "Waiting for the departure" },
  "tut.pushback.waitBody": {
    ko: (p) =>
      `${ga(depKo(p))} ${p.gate ?? "게이트"}에서 승객을 태우고 짐을 싣는 중입니다. 조업이 끝나면 출발 준비 완료로 바뀝니다. 시간을 빨리 감아도 좋습니다.`,
    en: (p) =>
      `${depEn(p)} is boarding and loading bags ${p.gate ? `at gate ${p.gate}` : "at the gate"}. It turns ready once the turnaround is done. Feel free to speed up time.`,
  },
  "tut.pushback.title": { ko: "푸시백을 승인하세요", en: "Approve pushback" },
  "tut.pushback.why": {
    ko: (p) => `${ga(p.cs)} 출발 준비를 마쳤습니다. 토잉카가 항공기를 게이트에서 뒤로 밀어냅니다.`,
    en: (p) => `${p.cs} is ready to go. A tug will push it back from the gate.`,
  },

  "tut.taxi.pushingTitle": { ko: "밀어내는 중입니다", en: "Pushing back" },
  "tut.taxi.pushingBody": {
    ko: (p) => `${ga(p.cs)} 게이트에서 빠져나오고 있습니다. 엔진을 켜면 지상 유도를 지시합니다.`,
    en: (p) => `${p.cs} is backing out of the gate. Once the engines are running, clear it to taxi.`,
  },
  "tut.taxi.title": { ko: "활주로로 보내세요", en: "Send it to the runway" },
  "tut.taxi.why": {
    ko: (p) => `${ga(p.cs)} 엔진 시동을 마쳤습니다. 유도로를 따라 활주로 ${p.rwy} 앞 대기선까지 보냅니다.`,
    en: (p) => `${p.cs} has started its engines. Send it along the taxiway to the holding point for runway ${p.rwy}.`,
  },

  "tut.lineup.movingTitle": { ko: "대기선으로 가는 중입니다", en: "Taxiing to the holding point" },
  "tut.lineup.movingBody": {
    ko: (p) =>
      `${ga(p.cs)} 유도로를 지나 활주로 앞 대기선에 멈춥니다. 다른 항공기와 부딪칠 것 같으면 ${p.label} 버튼으로 세울 수 있습니다.`,
    en: (p) =>
      `${p.cs} will taxi along and stop at the runway holding point. If it looks like it might hit another aircraft, stop it with ${p.label}.`,
  },
  "tut.lineup.title": { ko: "활주로에 들여보내세요", en: "Line it up" },
  "tut.lineup.busy": {
    ko: (p) =>
      `${ga(p.cs)} 대기선에 섰습니다. 착륙기가 활주로를 쓰는 중이니 내려서 빠져나갈 때까지 기다렸다가 진입시킵니다.`,
    en: (p) =>
      `${p.cs} is at the holding point. An arrival is using the runway, so wait until it has landed and vacated before lining up.`,
  },
  "tut.lineup.free": {
    ko: (p) => `${ga(p.cs)} 대기선에 섰습니다. 활주로에 진입해 이륙 위치에서 기다리게 합니다.`,
    en: (p) => `${p.cs} is at the holding point. Let it onto the runway to wait in takeoff position.`,
  },

  "tut.takeoff.title": { ko: "이륙을 허가하세요", en: "Clear it for takeoff" },
  "tut.takeoff.why": {
    ko: (p) => `${ga(p.cs)} 활주로 ${p.rwy}에 정렬했습니다.`,
    en: (p) => `${p.cs} is lined up on runway ${p.rwy}.`,
  },

  "tut.done.title": { ko: "이륙 활주 중입니다", en: "Taking off" },
  "tut.done.body": {
    ko: (p) => `${ga(depKo(p))} 활주로를 달립니다. 바퀴가 뜨면 튜토리얼이 끝납니다.`,
    en: (p) => `${depEn(p)} is rolling down the runway. The tutorial ends at liftoff.`,
  },
} satisfies Record<string, Entry>;
