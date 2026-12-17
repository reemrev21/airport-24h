/**
 * The controller's guide (from the menu, the pause menu and the result
 * screen) and the one-line advice a result screen gives. Written for
 * someone who has never seen a tower: what the job is, how punctuality is
 * judged, and what to do first.
 */
import type { Entry } from "../text";

export const GUIDE = {
  "guide.open": { ko: "관제 요령", en: "Controller's guide" },
  "guide.close": { ko: "닫기", en: "Close" },
  "guide.lede": {
    ko: "관제사는 비행기에게 언제 움직여도 되는지 알려 주는 사람입니다. 이 공항의 비행기는 지시를 받아야 다음 단계로 넘어갑니다. 차례가 된 비행기를 골라 버튼을 눌러 주세요.",
    en: "A controller tells each aircraft when it may move. Here, aircraft wait for an instruction before every next step: pick the one whose turn it is and press its button.",
  },

  "guide.flow.title": { ko: "비행기 한 대가 지나가는 순서", en: "One flight, start to finish" },
  "guide.flow.auto": { ko: "자동", en: "Automatic" },
  "guide.flow.land": {
    ko: "착륙 허가. 활주로가 비었을 때 줍니다. 허가가 없으면 공중에서 돌며 기다립니다.",
    en: "Landing clearance, when the runway is free. Without one, the aircraft circles and waits.",
  },
  "guide.flow.gate": {
    ko: "게이트 배정. 착륙 전에 미리 정해 두면 내린 뒤 알아서 들어갑니다.",
    en: "Gate. Assign it before landing and the aircraft taxis there by itself once down.",
  },
  "guide.flow.turnaround": {
    ko: "지상 조업. 승객과 짐을 내리고 싣는 동안 기다립니다. 끝나면 출발 준비 완료가 됩니다.",
    en: "Turnaround. Passengers and bags come off and go on; when it's done the flight is ready.",
  },
  "guide.flow.pushback": {
    ko: "푸시백 승인. 게이트 뒤 유도로가 비었을 때 줍니다.",
    en: "Pushback, when the taxilane behind the gate is clear.",
  },
  "guide.flow.taxi": {
    ko: "지상 이동 허가. 활주로 앞 정지선까지 가서 섭니다.",
    en: "Taxi clearance. The aircraft taxis to the runway holding point and stops.",
  },
  "guide.flow.takeoff": {
    ko: "이륙 허가. 활주로가 비었을 때 줍니다. 활주로에 미리 들어가 기다리게 하려면 LINE UP AND WAIT을 씁니다.",
    en: "Takeoff clearance, when the runway is free. To have it wait on the runway first, use LINE UP AND WAIT.",
  },

  "guide.onTime.title": { ko: "정시는 이렇게 정해집니다", en: "How punctuality is judged" },
  "guide.onTime.when": {
    ko: "도착편은 착륙한 시각, 출발편은 푸시백한 시각을 예정 시각과 비교합니다. 출발편은 이륙 시각이 아닙니다.",
    en: "Arrivals are timed at touchdown and departures at pushback, against their scheduled times. Takeoff time doesn't count.",
  },
  "guide.onTime.grace": {
    ko: "예정보다 15분 늦은 것까지는 정시로 칩니다. 항공기를 고르면 지시 버튼 위에 그 마감 시각이 나옵니다.",
    en: "Up to 15 minutes late still counts as on time. Select an aircraft and that deadline shows above its instruction buttons.",
  },

  "guide.tips.title": { ko: "정시를 지키는 요령", en: "Keeping flights on time" },
  "guide.tips.pushback": {
    ko: "출발 준비가 끝나면 바로 푸시백을 승인하세요. 정시 여부가 그 순간 정해집니다.",
    en: "Approve pushback as soon as a flight is ready. That moment decides whether it's on time.",
  },
  "guide.tips.gate": {
    ko: "게이트는 착륙 전에 정하세요. 게이트가 없으면 내린 뒤 유도로에 멈춰 서서 조업이 늦게 시작되고, 뒤따르는 비행기도 막힙니다.",
    en: "Pick the gate before landing. Without one the aircraft stops on the taxiway, starts its turnaround late and blocks anyone behind it.",
  },
  "guide.tips.land": {
    ko: "활주로가 비어 있으면 착륙 허가를 미루지 마세요. 체공 대기에 들어가면 그만큼 늦어집니다.",
    en: "If the runway is free, don't hold back the landing clearance. Every turn in the hold is time lost.",
  },
  "guide.tips.flag": {
    ko: "스트립 오른쪽 끝에 노란 표시가 붙은 비행기는 지시를 기다리는 중입니다. 노란 표시부터 처리하세요.",
    en: "A strip with a yellow mark on its right edge is waiting for you. Work through the yellow marks first.",
  },
  "guide.tips.pause": {
    ko: "바쁠 때는 위쪽 정지 버튼(Space)으로 멈추세요. 멈춘 동안에도 지시를 내릴 수 있습니다.",
    en: "When it gets busy, pause with the Pause button at the top (Space). You can still give instructions while paused.",
  },

  "guide.safety.title": { ko: "사고를 피하려면", en: "Staying safe" },
  "guide.safety.runway": {
    ko: "활주로에는 한 번에 한 대만 둡니다. 착륙기가 다가오는 동안 출발기는 정지선에서 기다리게 하세요.",
    en: "One aircraft on the runway at a time. While an arrival is coming in, keep departures at the holding point.",
  },
  "guide.safety.goAround": {
    ko: "착륙기 앞 활주로에 무엇이 있으면 GO AROUND로 복행시키세요. 한 바퀴 돌아 다시 접근합니다.",
    en: "If something is on the runway ahead of an arrival, send it around with GO AROUND. It circles and comes back.",
  },
  "guide.safety.pushback": {
    ko: "푸시백은 게이트 뒤로 지나가는 비행기가 없을 때 승인하세요. 뒤로 밀려 나오다 부딪힐 수 있습니다.",
    en: "Only approve pushback when nothing is passing behind the gate; an aircraft pushing back can hit it.",
  },
  "guide.safety.mayday": {
    ko: "MAYDAY를 선언한 비행기는 다른 착륙기보다 먼저 내리세요. 그 비행기를 고르면 착륙 마감 시각이 나옵니다.",
    en: "Land an aircraft that declares MAYDAY ahead of other arrivals. Select it to see its deadline.",
  },

  "guide.real.title": { ko: "실제 관제와 다른 점", en: "How real towers differ" },
  "guide.real.team": {
    ko: "실제로는 여러 관제사가 나눠 맡습니다. 지상 이동, 이착륙, 접근을 각각 다른 사람이 보고, 큰 공항은 푸시백을 계류장관제가 따로 승인합니다. 이 게임에서는 혼자 다 합니다.",
    en: "Real towers split the work: one controller for the ground, one for the runway, another for the approach, and at big airports apron control approves pushback. Here you do it all.",
  },
  "guide.real.radio": {
    ko: "실제 지시는 무선으로 말하고, 조종사가 받은 지시를 그대로 따라 읽어 확인합니다. 여기서는 버튼 하나로 대신합니다.",
    en: "Real instructions go over the radio and pilots read them back. Here a button stands in for both.",
  },
  "guide.real.pilots": {
    ko: "실제 조종사는 스스로 판단해 비행하고, 관제사는 허가와 지시만 줍니다. 여기서는 지시가 없으면 비행기가 멈춰 기다립니다.",
    en: "Real pilots fly the aircraft themselves; controllers only clear and instruct. Here an aircraft stops and waits without your instruction.",
  },
  "guide.real.gates": {
    ko: "게이트는 보통 항공사나 공항 운영 쪽에서 정합니다. 여기서는 관제사가 정합니다.",
    en: "Gates are usually assigned by the airline or airport operations, not the tower. Here they're yours.",
  },
  "guide.real.punctuality": {
    ko: "정시율은 원래 항공사가 따지는 숫자이고, 도착편은 보통 게이트에 닿은 시각으로 잽니다. 관제사의 목표는 안전과 흐름입니다. 여기서는 점수로 삼으려고 관제사에게 맡겼습니다.",
    en: "On-time rates are an airline measure, and arrivals usually count at the gate, not touchdown. A controller's job is safety and flow; here punctuality is part of your score.",
  },
  "guide.real.rules": {
    ko: "실제 간격 기준은 기종별 후류 간격처럼 훨씬 촘촘하고, 시간은 실시간으로 흐릅니다. 여기서는 간격을 단순하게 판정하고 시간이 10배 빠르게 흐릅니다.",
    en: "Real separation rules are far finer, with wake turbulence spacing by aircraft type, and everything happens in real time. Here separation is simplified and the clock runs ten times faster.",
  },

  // One line on the result screen: what to try next time.
  "advice.title": { ko: "다음엔 이렇게", en: "Next time" },
  "advice.collision": {
    ko: "충돌은 대개 푸시백이나 활주로에서 일어납니다. 게이트 뒤가 비었는지, 활주로에 한 대만 있는지 확인하고 지시하세요.",
    en: "Collisions mostly happen at pushback or on the runway. Check that the taxilane behind the gate is clear and the runway holds only one aircraft.",
  },
  "advice.incursion": {
    ko: "활주로가 비기 전에 착륙이나 이륙을 허가했습니다. 착륙기가 다가오면 출발기는 정지선에서 기다리게 하고, 늦었으면 GO AROUND로 복행시키세요.",
    en: "A landing or takeoff was cleared before the runway was free. Keep departures at the holding point while an arrival comes in; if it's too late, send the arrival around.",
  },
  "advice.separation": {
    ko: "두 비행기가 너무 가까워졌습니다. 앞 비행기가 활주로를 벗어난 뒤에 다음 착륙·이륙을 허가하세요.",
    en: "Two aircraft got too close. Clear the next landing or takeoff only after the one ahead has left the runway.",
  },
  "advice.emergency": {
    ko: "비상 항공기를 마감 시각 안에 내리지 못했습니다. MAYDAY가 뜨면 다른 착륙기를 기다리게 하고 그 비행기에 먼저 착륙 허가를 주세요.",
    en: "An emergency didn't land in time. When MAYDAY comes up, hold the other arrivals and clear that aircraft to land first.",
  },
  "advice.noFlights": {
    ko: "처리한 편이 없습니다. 스트립에 노란 표시가 붙은 비행기를 고르고, 함께 나오는 지시 버튼을 눌러 보세요.",
    en: "No flights were handled. Pick an aircraft whose strip has a yellow mark and press one of the instruction buttons that come up.",
  },
  "advice.onTime": {
    ko: "출발편은 푸시백한 순간 정시 여부가 정해집니다. 출발 준비가 끝나면 바로 푸시백을 승인하고, 게이트는 착륙 전에 미리 정해 두세요.",
    en: "A departure's punctuality is settled at pushback. Approve pushback as soon as it's ready, and assign gates before landing.",
  },
  "advice.more": { ko: "관제 요령 보기", en: "Read the guide" },
} satisfies Record<string, Entry>;
