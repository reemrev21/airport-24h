import type { Locale } from "../../locales";
import type { Params } from "../../text";

/** The departure's callsign, or a stand-in before it shows up. */
const dep = (p: Params) => p.cs ?? "出発機";

export const JA: Locale = {
  // ═══ sim ═════════════════════════════════════════════════════════════════
  // Weather names, also used inside other lines.
  "sim.weather.CLEAR": "快晴",
  "sim.weather.CLOUDY": "曇り",
  "sim.weather.RAIN": "雨",
  "sim.weather.FOG": "霧",
  "sim.weather.STORM": "雷雨",
  "sim.weather.SNOW": "雪",

  "sim.weatherNotice.CLEAR": "天候変化：快晴。風 {dir}° {kt}kt。",
  "sim.weatherNotice.CLOUDY": "天候変化：曇り。風 {dir}° {kt}kt。",
  "sim.weatherNotice.RAIN": "天候変化：雨。滑走路が濡れ、着陸滑走距離が延びます。",
  "sim.weatherNotice.FOG": "天候変化：霧、視程 {vis}m。低視程運用 — 地上走行の速度制限、決心高度で復行の可能性。",
  "sim.weatherNotice.STORM": "天候変化：雷雨、風 {dir}° {kt}kt。最終進入中にウインドシアで復行の可能性。",
  "sim.weatherNotice.SNOW":
    "天候変化：雪、視程 {vis}m。滑走路に雪が積もると除雪のため閉鎖されます。出発機は除氷が必要です。",

  // Reasons, inside go-around and closure lines.
  "sim.reason.minimums": "決心高度で滑走路視認できず",
  "sim.reason.windshear": "ウインドシア警報",
  "sim.reason.snowMinimums": "降雪で滑走路視認できず",
  "sim.reason.gusts": "突風",
  "sim.reason.atc": "管制指示",
  "sim.reason.unstable": "不安定な進入",
  "sim.reason.runwayClosed": "滑走路閉鎖",
  "sim.reason.birdDebris": "バードストライクの残骸回収",
  "sim.reason.snowOnRunway": "滑走路積雪",
  "sim.reason.birds": "滑走路付近に鳥の群れ",
  "sim.reason.fod": "滑走路上の異物（FOD）通報",

  "sim.closure.work.SNOW_REMOVAL": "除雪",
  "sim.closure.work.BIRD_STRIKE": "残骸回収",
  "sim.closure.work.INSPECTION": "点検",
  "sim.closure.done.SNOW_REMOVAL": "除雪完了",
  "sim.closure.done.BIRD_STRIKE": "残骸回収完了",
  "sim.closure.done.INSPECTION": "点検完了",

  // Delay notes appended to landing and pushback lines.
  "sim.note.onTime": "（定時）",
  "sim.note.onTimeLate": "（+{min}分、定時）",
  "sim.note.late": "（遅延 +{min}分）",

  // Clearances read back on frequency.
  "sim.atc.clearedToLand": "{cs}, runway {rwy} cleared to land.",
  "sim.atc.hold": "{cs}, hold as published.",
  "sim.atc.holdPosition": "{cs}, hold position.",
  "sim.atc.continueTaxi": "{cs}, continue taxi.",
  "sim.atc.pushback": "{cs}, pushback approved.{delay}",
  "sim.atc.taxi": "{cs}, taxi to holding point runway {rwy}.",
  "sim.atc.lineUp": "{cs}, runway {rwy} line up and wait.",
  "sim.atc.takeoff": "{cs}, runway {rwy} cleared for takeoff.",

  // Command refusals.
  "sim.cmd.noAircraft": "該当する航空機がありません",
  "sim.cmd.notNow": "{cs}：現在の段階（{phase}）では実行できない指示です",
  "sim.cmd.noRoute": "経路なし",
  "sim.gate.unknown": "ゲート {gate} はありません",
  "sim.gate.heavyOnly": "A380は大型機専用ゲートにのみ駐機可能（{gate} 不可）",
  "sim.gate.outOfService": "{gate} 搭乗橋故障 — {until}まで使用不可",
  "sim.gate.inUse": "{gate} 使用中（{cs}）",
  "sim.gate.noRouteCalc": "経路を計算できません",
  "sim.gate.passed": "{gate}への経路なし（通過済み）",
  "sim.injectUnavailable": "今は発生させられません — 該当する航空機や条件がありません。",

  // The comms log.
  "sim.opening": "空港の運用を開始します。使用滑走路 09、{weather}。",
  "sim.autopilotOn": "自動管制を開始します。",
  "sim.autopilotOff": "自動管制を終了し、管制を引き継ぎます。",
  "sim.entered": "{cs}（{type}、{origin}発）進入管制区に入域。",
  "sim.holdingShort": "{cs}、滑走路{rwy} 停止線で待機中。",
  "sim.holdNoClearance": "{cs} 着陸許可なし — 空中待機に入ります。",
  "sim.shortFinalOccupied": "{cs} ショートファイナル — 滑走路使用中！ 復行を検討してください。",
  "sim.incursionLanding": "{cs} 使用中の滑走路に着陸 — 滑走路誤進入！",
  "sim.landed": "{cs} 着陸。{delay}",
  "sim.emergencyLanded": "{cs} 緊急着陸完了 — 迅速に対応（+{pts}）。",
  "sim.arffInspecting": "{cs} 滑走路上で停止 — 消防隊が機体を点検中。{until}まで滑走路を占有します。",
  "sim.arffDone": "{cs} 消防点検完了 — 異常なし、自力で滑走路を離脱。",
  "sim.onStand": "{arr} {gate} 駐機完了 → 地上作業開始（{cs}）。",
  "sim.birdCheck": "{cs} バードストライクの機体点検 — 地上作業 +{min}分。",
  "sim.noGate": "{cs} ゲート未割当 — 誘導路で待機中。",
  "sim.deice": "{cs} 降雪 — 出発前に除氷作業を追加（+{min}分）。",
  "sim.ready": "{cs} 地上作業完了 — プッシュバックを要求。",
  "sim.pushedBack": "{cs} プッシュバック完了 — 地上走行許可待ち。",
  "sim.incursionTakeoff": "{cs} 使用中の滑走路で離陸開始 — 滑走路誤進入！",
  "sim.tookOff": "{cs} 離陸 → {dest}。",
  "sim.handoff": "{cs} 出域管制へ移管。",
  "sim.goAround": "{cs} 復行（{reason}）。",
  "sim.sessionEnd": "{title} — {reason}",
  "sim.runwayReopened": "滑走路{rwy} {done} — 運用再開。",
  "sim.gateRestored": "{gate} 搭乗橋復旧 — 再び割り当てできます。",
  "sim.emergencyOverdue.FUEL": "{cs} 燃料緊急 — 制限時間内に着陸できず！ 燃料枯渇の危険。",
  "sim.emergencyOverdue.ENGINE": "{cs} エンジン故障 — 制限時間内に着陸できず！",
  "sim.runwayClosed": "{reason} — 滑走路{rwy}は{work}のため{until}まで閉鎖。",
  "sim.landingCancelledClosed": "{cs}、着陸許可取り消し — 滑走路閉鎖。",
  "sim.windEased": "風が弱まりました — 滑走路{rwy}を継続使用。",
  "sim.runwayChangeAnnounced":
    "風 {wind} — 追い風制限超過。滑走路{rwy}への変更を準備します。着陸・離陸許可は保留。",
  "sim.landingCancelledChange": "{cs}、着陸許可取り消し — 使用滑走路変更。",
  "sim.runwayChanged": "使用滑走路を{rwy}に変更完了 — 進入・出発の方向が変わりました。",
  "sim.mayday.FUEL": "MAYDAY — {cs} 燃料緊急を宣言。{until}までに着陸させてください。",
  "sim.mayday.ENGINE":
    "MAYDAY — {cs} エンジン1基故障を宣言 — 消防隊が出動待機。{until}までに着陸させてください。",
  "sim.gateFailure": "{gate} 搭乗橋故障 — {until}まで使用できません。",
  "sim.maintenance": "{cs} 機材不具合の整備 — 出発予定 {from} → {to}。",
  "sim.birdStrike": "{cs} バードストライクを報告 — 着陸後に滑走路の残骸回収、ゲートで機体点検が必要です。",
  "sim.strongWind": "強風注意報 — 西風 {wind}、突風を伴います。",
  "sim.originDelay": "{cs} 出発地（{origin}）で遅延 — 到着予定 {from} → {to}。",
  "sim.diversions": "近隣空港の天候悪化 — ダイバート機{n}便を追加受け入れ（{names}）。",
  "sim.gateAssigned": "{cs}、{gate} 割当。",
  "sim.separationLoss": "{a} / {b} 管制間隔違反！",
  "sim.collision": "{a}と{b}が衝突！",

  // Controller evaluation.
  "sim.grade.S": "卓越",
  "sim.grade.A": "優秀",
  "sim.grade.B": "良好",
  "sim.grade.C": "普通",
  "sim.grade.D": "要改善",
  "sim.eval.collisions": "衝突 {n}件",
  "sim.eval.noViolations": "違反なし",
  "sim.eval.violations": "違反 {n}件",
  "sim.eval.noMovements": "処理便なし",
  "sim.eval.onTimeRate": "定時率 {pct}%",
  "sim.eval.handled": "{n}便処理",
  "sim.eval.handledOfDue": "{n}便 / 予定{due}便",
  "sim.eval.emergencyLanded": "{n} / {of}機着陸",

  // ═══ modes ═══════════════════════════════════════════════════════════════
  "mode.title.tutorial": "チュートリアル",
  "mode.title.endless": "エンドレス",
  "mode.title.scenario": "シナリオ",
  "mode.title.sandbox": "サンドボックス",
  "mode.title.observe": "観察",
  "mode.title.career": "キャリア",

  "mode.scenario.snow.title": "大雪の中の初便",
  "mode.scenario.snow.brief": "明け方から雪が降り続いています。",
  "mode.scenario.snow.detail":
    "雪が積もると滑走路は除雪で閉鎖され、出発機はすべて除氷が必要です。滑走路が開いているうちに着陸と離陸をまとめてさばきましょう。",
  "mode.scenario.mayday.title": "メーデー",
  "mode.scenario.mayday.brief": "午後のラッシュに緊急機が2機やって来ます。",
  "mode.scenario.mayday.detail":
    "燃料不足の機とエンジン故障の機が相次いで緊急事態を宣言します。制限時間内に両方を着陸させてください。エンジン故障機は滑走路上で停止し、消防隊の点検を受けます。",
  "mode.scenario.fog.title": "霧の夕方ラッシュ",
  "mode.scenario.fog.brief": "夕方のピークに視程500m未満。",
  "mode.scenario.fog.detail":
    "低視程運用で地上走行が遅くなり、決心高度で滑走路が見えなければ復行します。落ちた処理能力で出発の定時率を守り抜いてください。",
  "mode.scenario.wind.title": "風向きが変わる",
  "mode.scenario.wind.brief": "午前中に西の突風、使用滑走路が変わります。",
  "mode.scenario.wind.detail":
    "強風で滑走路の向きが09から27に変わります。切り替え中は滑走路を使えず、地上の流れも逆になります。さらに滑走路点検も重なります。",
  "mode.scenario.storm.title": "午後の雷雨",
  "mode.scenario.storm.brief": "曇り空に雷雨が近づいてきます。",
  "mode.scenario.storm.detail":
    "開始後まもなく雷雨になります。濡れた滑走路では着陸滑走が長くなり、最終進入中のウインドシアで復行が増えます。復行した機が戻ってくる余裕を残し、雨に変わってからたまった出発機を送り出しましょう。",
  "mode.scenario.birds.title": "渡り鳥の季節",
  "mode.scenario.birds.brief": "朝のラッシュにバードストライクが続きます。",
  "mode.scenario.birds.detail":
    "到着機2機が相次いでバードストライクを報告します。着陸後は残骸の回収で滑走路が閉鎖され、その機はゲートで機体点検を受けるため出発が遅れます。その間に搭乗橋も1か所故障します。滑走路が閉まる前に出発機を先に出して、定時率を守りましょう。",
  "mode.scenario.divert.title": "行き場のない夜",
  "mode.scenario.divert.brief": "雨の夜、ダイバート機が押し寄せます。",
  "mode.scenario.divert.detail":
    "近くの空港が閉鎖され、予定になかった機が2回に分かれてまとまって到着します。ゲートはすぐに足りなくなり、搭乗橋も1か所故障で使えません。出発機を早めに出してゲートを空け、空中待機が長引かないよう着陸の順番を決めましょう。",

  "mode.hm": "{h}時間{m}分",
  "mode.list": "{a}、{b}",

  // Session goals: label, value, target.
  "mode.goal.time": "運用時間",
  "mode.goal.movements": "処理便数",
  "mode.goal.incidents": "事故・違反",
  "mode.goal.onTime": "定時率",
  "mode.goal.emergencies": "緊急機の着陸",
  "mode.goal.flights": "{n}便",
  "mode.goal.times": "{n}回",
  "mode.goal.aircraft": "{n}機",
  "mode.goal.atLeastFlights": "{n}便以上",
  "mode.goal.none": "ゼロ",
  "mode.goal.atMostTimes": "{n}回以下",
  "mode.goal.atLeastPct": "{pct}%以上",
  "mode.goal.emergencyTarget": "{n}機を制限時間内",

  // Session results.
  "mode.result.tutorialStopped": "チュートリアル中断",
  "mode.result.tutorialCrash": "衝突事故が起きました。最初からやり直してみましょう。",
  "mode.result.tutorialDone": "チュートリアル完了",
  "mode.result.tutorialDoneReason":
    "着陸許可、ゲート割当、プッシュバック、地上誘導、離陸許可まで、管制の一連の流れを終えました。次はエンドレスやキャリアで本番の交通量に挑戦してください。",
  "mode.result.endlessOver": "管制終了",
  "mode.result.endlessCrash": "衝突事故で空港が閉鎖されました。{time}で{n}便を処理しました。",
  "mode.result.endlessStrikes": "事故・違反{strikes}回で管制席を降ります。{time}で{n}便を処理しました。",
  "mode.result.scenarioFailed": "シナリオ失敗",
  "mode.result.scenarioWon": "シナリオ成功",
  "mode.result.collision": "衝突事故が起きました。",
  "mode.result.goalFailed": "{label} {value} — 目標 {target}。",
  "mode.result.missedGoal": "{label} {value}（目標 {target}）",
  "mode.result.timeUp": "時間切れ。{missed}。",
  "mode.result.allGoals": "{title} — すべての目標を達成しました。",

  // Career.
  "mode.career.shiftTitle": "{day}日目の勤務",
  "mode.career.shiftStopped": "勤務中断",
  "mode.career.shiftCrash": "衝突事故で空港が閉鎖されました。今日の報酬はありません。",
  "mode.career.shiftOver": "勤務終了",
  "mode.career.shiftOverReason": "{day}日目の勤務を終えました。{n}便を処理しました。",
  "mode.career.built": "完成",
  "mode.career.requires": "{name}が必要",
  "mode.career.noFunds": "予算不足",

  "mode.rank.1": "地方空港",
  "mode.rank.2": "地域拠点空港",
  "mode.rank.3": "国際空港",

  "mode.facility.GROUND_CREW.name": "地上作業員の増員",
  "mode.facility.GROUND_CREW.effect": "地上作業時間を20%短縮",
  "mode.facility.SNOW_FLEET.name": "除雪・除氷車両",
  "mode.facility.SNOW_FLEET.effect": "滑走路の除雪と除氷の時間が半分",
  "mode.facility.RAPID_EXITS.name": "高速離脱誘導路",
  "mode.facility.RAPID_EXITS.effect": "着陸機がより早く滑走路を空ける",
  "mode.facility.CAT3.name": "CAT III 計器着陸装置",
  "mode.facility.CAT3.effect": "霧・雪での復行確率を75%低減",
  "mode.facility.EXTRA_GATES.name": "ターミナル拡張",
  "mode.facility.EXTRA_GATES.effect": "ゲートG5・G6を追加、駐機場に余裕",
  "mode.facility.HEAVY_GATE.name": "大型機専用ゲート",
  "mode.facility.HEAVY_GATE.effect": "G2をコードFに改修、A380が就航",

  // ═══ ui ══════════════════════════════════════════════════════════════════
  // ── General ───────────────────────────────────────────────────────────────
  "ui.toast.refused": "指示を実行できません",
  "ui.duration.hm": "{h}時間{m}分",
  "ui.duration.m": "{m}分",
  "ui.loading.airport": "空港を読み込み中…",
  "ui.loading.connect": "管制システムに接続中…",
  "ui.error.title": "交信が途絶えました",
  "ui.error.body": "画面でエラーが起きました。もう一度試しても直らない場合は、再読み込みしてください。",
  "ui.error.retry": "もう一度交信",
  "ui.error.reload": "再読み込み",
  "ui.contact.label": "協業・コラボのお問い合わせ",
  "ui.menu.licenses": "オープンソースライセンス",
  "ui.licenses.intro": "AIRPORT 24Hは、以下の書体とオープンソースソフトウェアで作られています。作者の皆さまに感謝します。",
  "ui.licenses.own": "3Dモデル、テクスチャ、サウンドはこのゲームのために制作したものです。",
  "ui.licenses.font": "書体",
  "ui.licenses.fontNote": "航空機のコックピット画面で読みやすいように作られた書体です。",
  "ui.licenses.software": "ソフトウェア",
  "ui.licenses.back": "ゲームに戻る",
  "ui.menu.privacy": "プライバシー",
  "ui.privacy.intro": "AIRPORT 24Hにはアカウントも、Cookieも、広告もありません。名前やメールアドレスを尋ねることはなく、誰がプレイしているか分かる情報は集めません。",
  "ui.privacy.updated": "{date}現在",
  "ui.privacy.device.title": "このブラウザに保存するもの",
  "ui.privacy.device.about": "以下の内容はこの端末のブラウザにだけ保存され、サーバーには送信されません。",
  "ui.privacy.device.settings": "言語、配色、画質、サウンドの設定",
  "ui.privacy.device.progress": "エンドレスの最高記録とキャリアの進行状況",
  "ui.privacy.device.learned": "チュートリアルや管制のコツを既に見たかどうか",
  "ui.privacy.device.erase": "ブラウザでこのサイトのデータを消去すると、すべて削除されます。キャリアだけを消すには、キャリア画面の「キャリアをリセット」を使ってください。",
  "ui.privacy.stats.title": "アクセス統計",
  "ui.privacy.stats.about":
    "どのモードがどれだけ遊ばれているか、どこでエラーが起きるかを知るために、Vercel Web Analyticsを使っています。Cookieは使わず、訪問者を日をまたいで追跡しません。集計するのは次の内容です。",
  "ui.privacy.stats.page": "開いたページのアドレスと、どこから来たか",
  "ui.privacy.stats.device": "ブラウザ、OS、端末の種類、国",
  "ui.privacy.stats.game": "ゲームの開始時と終了時のモード、結果、処理便数、運用時間、言語",
  "ui.privacy.stats.share": "結果の共有ボタンを押したかどうか（共有した内容は送信しません）",
  "ui.privacy.stats.error": "エラーが起きたときのエラーメッセージと、コード上の発生箇所",
  "ui.privacy.stats.optOut": "ブラウザで「トラッキング拒否」またはGlobal Privacy Controlを有効にしている場合、統計は一切送信しません。",
  "ui.privacy.host.title": "サーバーの記録",
  "ui.privacy.host.about":
    "このサイトはVercelから配信されています。他のウェブサイトと同様に、アクセス時にIPアドレスなどの記録がホスティング会社に残る場合があり、その扱いはVercelのプライバシーポリシーに従います。",
  "ui.privacy.share.title": "結果の共有とキャリアコード",
  "ui.privacy.share.about":
    "結果の共有とキャリアコードは、文字をこの端末のクリップボードにコピーするか、端末の共有画面に渡すだけで、サーバーには送信しません。キャリアコードに含まれるのは、勤務日数、予算、施設、勤務記録だけです。",
  "ui.privacy.contact.title": "お問い合わせ",
  "ui.privacy.contact.about": "この案内についてのご質問やご要望は、下記のアドレスまでお送りください。",
  "ui.notFound.title": "このアドレスに滑走路はありません",
  "ui.notFound.body": "アドレスが間違っているか、変更されています。",
  "ui.notFound.home": "管制塔に戻る",

  // ── Language ──────────────────────────────────────────────────────────────
  "ui.lang.label": "言語",
  /** The browser tab. */
  "ui.meta.description": "インストール不要、ブラウザですぐ遊べる無料の3D空港管制シミュレーターゲーム。滑走路1本、ゲート4つ。着陸から離陸まで、空港の一日を管制しましょう。",
  "ui.meta.title": "AIRPORT 24H — リアルタイム空港管制シミュレーター",
  "ui.meta.modeTitle": "{mode} — AIRPORT 24H：空港管制シミュレーター",
  "ui.meta.shareAlt": "AIRPORT 24H：ターミナルからプッシュバックする旅客機を上空から見た様子",
  "ui.quoted": "「{label}」",
  "ui.share.title": "空港管制ゲーム AIRPORT 24H、{mode}",
  "ui.share.pair": "{label} {value}",

  // ── Top bar ───────────────────────────────────────────────────────────────
  "ui.top.localTime": "現地時刻",
  "ui.top.day": "{day}日目",
  "ui.top.arrivals": "到着",
  "ui.top.departures": "出発",
  "ui.top.onTime": "定時率",
  "ui.top.incidents": "事故・違反",
  "ui.top.score": "スコア",
  "ui.top.runway": "滑走路 {rwy}",
  "ui.runway.work.SNOW_REMOVAL": "除雪",
  "ui.runway.work.BIRD_STRIKE": "残骸回収",
  "ui.runway.work.INSPECTION": "閉鎖",
  "ui.runway.closedUntil": "{work} 〜{time}",
  "ui.runway.changing": "{rwy}へ切替待ち",
  "ui.runway.busy": "使用中",
  "ui.runway.snow": "積雪 {pct}%",
  "ui.runway.clear": "空き",
  "ui.speed.label": "シミュレーション速度",
  "ui.speed.pauseHint": "一時停止 (Space)",
  "ui.speed.resume": "再開",
  "ui.speed.pause": "停止",
  "ui.menu.hint": "一時停止メニュー (Esc)",
  "ui.menu.button": "メニュー",
  "ui.settings.label": "サウンド・画質",
  "ui.settings.sound": "サウンド",
  "ui.settings.soundHint": "エンジン音・環境音・交信すべて",
  "ui.settings.radio": "交信",
  "ui.settings.radioHint": "管制官・パイロットの無線音声",
  "ui.settings.graphics": "画質 {q}",
  "ui.settings.graphicsAuto": "画質 自動：現在 {level}。押すと「高」に固定",
  "ui.settings.graphicsCycle": "画質：自動 → 高 → 中 → 低",
  "ui.quality.auto": "自動",
  "ui.quality.high": "高",
  "ui.quality.medium": "中",
  "ui.quality.low": "低",

  // ── Phases ────────────────────────────────────────────────────────────────
  "ui.phase.APPROACH": "進入",
  "ui.phase.HOLDING": "空中待機",
  "ui.phase.FINAL": "最終進入",
  "ui.phase.GO_AROUND": "復行",
  "ui.phase.LANDING": "着陸滑走",
  "ui.phase.TAXI_IN": "地上走行",
  "ui.phase.AWAITING_GATE": "ゲート待ち",
  "ui.phase.TURNAROUND": "地上作業",
  "ui.phase.READY": "出発準備完了",
  "ui.phase.PUSHBACK": "プッシュバック",
  "ui.phase.AWAITING_TAXI": "走行許可待ち",
  "ui.phase.TAXI_OUT": "滑走路へ走行",
  "ui.phase.HOLD_SHORT": "停止線待機",
  "ui.phase.LINE_UP": "滑走路上待機",
  "ui.phase.TAKEOFF_ROLL": "離陸滑走",
  "ui.phase.CLIMB": "上昇",
  "ui.phase.DEPARTED": "出発",
  "ui.phase.CRASHED": "事故",

  // ── Weather line ──────────────────────────────────────────────────────────
  "ui.weather.calm": "風弱い",
  "ui.weather.line": "{kind} · {wind} · 視程 {vis}",

  // ── Strips ────────────────────────────────────────────────────────────────
  "ui.bay.label": "運航票（ストリップ）",
  "ui.bay.approach": "進入管制",
  "ui.bay.noApproach": "進入中の航空機なし",
  "ui.bay.ground": "地上管制",
  "ui.bay.climb": "出発上昇",
  "ui.bay.upcoming": "到着予定",
  "ui.strip.fuel": "燃料",
  "ui.strip.engine": "エンジン",
  "ui.strip.overdue": "超過",
  "ui.strip.trafficHold": "交通待ち",
  "ui.strip.holdPosition": "停止指示",
  "ui.strip.needsYou": "指示が必要",

  // ── Comms, radar, camera, tags ────────────────────────────────────────────
  "ui.comms.label": "交信記録",
  "ui.comms.empty": "まだ交信はありません。",
  "ui.comms.open": "全記録",
  "ui.comms.close": "記録を閉じる",
  "ui.comms.alertsOnly": "注意・警報のみ",
  "ui.comms.tower": "管制",
  "ui.callout.label": "緊急通知",
  "ui.callout.dismiss": "通知を閉じる",
  "ui.radar.label": "レーダー",
  "ui.radar.expand": "レーダーを拡大",
  "ui.radar.shrink": "レーダーを縮小",
  "ui.tags.label": "航空機ラベル",
  "ui.camera.label": "カメラ",
  "ui.camera.auto": "自動演出",
  "ui.camera.airport": "空港全景",
  "ui.camera.tower": "管制塔",
  "ui.camera.follow": "航空機追尾",
  "ui.camera.needsSelection": "先に航空機を選択してください",
  "ui.camera.autoHint": "着陸・離陸などの場面に合わせてカメラが自動で切り替わります",
  "ui.camera.captionHint": "この航空機の情報を見る",

  // ── Pause menu ────────────────────────────────────────────────────────────
  "ui.pause.title": "一時停止",
  "ui.pause.continue": "続ける",
  "ui.pause.restart": "最初からやり直す",
  "ui.pause.toMenu": "モード選択へ",
  "ui.pause.leaveTitle": "ゲームをやめますか？",
  "ui.pause.leaveAsk": "もう一度「戻る」を押すとモード選択に戻り、進行中のゲームは失われます。",
  "ui.pause.note": "やり直すかモード選択に戻ると、現在の進行は失われます。",

  // ── Aircraft panel ────────────────────────────────────────────────────────
  "ui.panel.empty": "ストリップを選ぶと、運航情報と指示ボタンが表示されます。",
  "ui.theme.label": "カラーテーマ",
  "ui.theme.sign": "標識",
  "ui.theme.paper": "ペーパー",
  "ui.theme.board": "案内板",
  "ui.panel.keyPause": "一時停止",
  "ui.panel.keyEsc": "選択解除・メニュー",
  "ui.panel.keyLog": "交信記録",
  "ui.panel.label": "{cs}の情報",
  "ui.panel.close": "選択解除",
  "ui.panel.phase": "段階",
  "ui.panel.alt": "高度",
  "ui.panel.onGround": "地上",
  "ui.panel.speed": "速度",
  "ui.panel.gate": "ゲート",
  "ui.panel.noGate": "未割当",
  "ui.panel.sta": "到着予定",
  "ui.panel.std": "出発予定",
  "ui.panel.delay": "遅延",
  "ui.panel.onTime": "定時",
  "ui.panel.deadline.arr": "{time}までに着陸すれば定時",
  "ui.panel.deadline.dep": "{time}までにプッシュバックすれば定時",
  "ui.panel.deadline.late": "定時の期限（{time}）を過ぎました。遅れるほど減点されます。",
  "ui.task.DEBOARD": "降機",
  "ui.task.BAGGAGE": "手荷物",
  "ui.task.FUEL": "給油",
  "ui.task.CLEAN": "機内清掃",
  "ui.task.BOARD": "搭乗",
  "ui.task.DEICE": "除氷",
  "ui.panel.fuelEmergency": "燃料緊急",
  "ui.panel.engineFailure": "エンジン故障",
  "ui.panel.inspecting": "滑走路上で停止し、消防隊が点検中です。{time}に終わります。",
  "ui.panel.overdue": "制限時間を過ぎました。ただちに着陸させてください。",
  "ui.panel.deadline":
    "{time}までに着陸が必要です（残り{left}分）。他の航空機より先に着陸許可を出してください。",
  "ui.panel.closureWork.SNOW_REMOVAL": "除雪して",
  "ui.panel.closureWork.BIRD_STRIKE": "清掃して",
  "ui.panel.closureWork.INSPECTION": "点検して",
  "ui.panel.closure": "{reason} — 滑走路{rwy}を{work}います。{time}に再開します。",
  "ui.panel.runwayChange":
    "追い風が強いため、滑走路{rwy}へ切り替え中です。着陸・離陸中の航空機がすべていなくなると切り替わり、新しい向きで許可を出せるようになります。",
  "ui.panel.hint.APPROACH":
    "着陸許可を出すと最終進入に入ります。許可がなければ進入フィックスで空中待機します。",
  "ui.panel.hint.HOLDING": "空中待機中です。滑走路が空いたら着陸を許可してください。",
  "ui.panel.hint.FINAL": "滑走路に他の航空機がいる場合は復行させてください。",
  "ui.panel.hint.AWAITING_GATE": "ゲートがなく誘導路で停止しています。後続機も進めなくなります。",
  "ui.panel.hint.READY":
    "地上作業が終わりました。後方の誘導路が空いているときにプッシュバックを承認してください。",
  "ui.panel.hint.AWAITING_TAXI":
    "プッシュバックを終えました。滑走路の停止線まで地上走行を許可してください。",
  "ui.panel.hint.HOLD_SHORT": "滑走路手前で待機中です。進入中の航空機との間隔を確認してください。",
  "ui.panel.hint.LINE_UP":
    "滑走路上で離陸許可を待っています。この間、滑走路は使用中になります。",
  "ui.panel.trafficHold": "前方の交通のため停止しています。前の航空機が動けば自動で進みます。",
  "ui.panel.autoObserve": "自動管制が指示します。",
  "ui.panel.autoSandbox":
    "自動管制がオンです。サンドボックスツールでオフにすると自分で指示できます。",
  "ui.panel.commands": "管制指示",
  "ui.panel.assignGate": "ゲート割当",
  "ui.panel.gateBroken": "搭乗橋故障 — {time}まで",
  "ui.panel.gateTooSmall": "A380は大型機ゲートにしか駐機できません",
  "ui.panel.gateBusy": "使用中",
  "ui.panel.gateHeavy": "大型機（A380）ゲート",
  "ui.panel.views": "この航空機を見る",
  "ui.panel.viewTower": "管制塔から見る",

  // ── Session HUD ───────────────────────────────────────────────────────────
  "ui.flights": "{n}便",
  "ui.hud.observe": "観察モード",
  "ui.hud.autopilot": "自動管制",
  "ui.hud.observeLine": "観察中です。航空機を選ぶと情報を見られます。",
  "ui.hud.shiftGoals": "勤務目標",
  "ui.hud.scenarioGoals": "シナリオ目標",
  "ui.hud.endsAt": "{time}に終了",
  "ui.hud.left": "残り {time}",
  "ui.hud.strikes": "事故・違反 {used}回（{max}回で終了）",
  "ui.hud.strikesRule": "事故・違反{max}回で終了します。",
  "ui.hud.best": "最高記録",
  "ui.hud.beating": "更新中",
  "ui.hud.toGo": "あと{n}便",
  "ui.hud.tools": "サンドボックスツール",
  "ui.hud.fold": "たたむ",
  "ui.hud.unfold": "ツール",
  "ui.hud.setWeather": "天気を変える",
  "ui.hud.weather": "天気",
  "ui.hud.trigger": "突発イベントを起こす",
  "ui.hud.events": "突発イベント",
  "ui.hud.eventsUnavailable":
    "薄く表示されたボタンは、今は該当する航空機や条件がないため起こせません。",
  "ui.event.FUEL_EMERGENCY": "燃料緊急",
  "ui.event.ENGINE_FAILURE": "エンジン故障",
  "ui.event.BIRD_STRIKE": "バードストライク",
  "ui.event.RUNWAY_INSPECTION": "滑走路点検",
  "ui.event.STRONG_WIND": "西の強風",
  "ui.event.GATE_FAILURE": "搭乗橋故障",
  "ui.event.MAINTENANCE": "整備遅延",
  "ui.event.ORIGIN_DELAY": "出発地遅延",
  "ui.event.DIVERSION": "ダイバート機",

  // ── Career ────────────────────────────────────────────────────────────────
  "ui.cancel": "キャンセル",
  "ui.money": (p) => `${Number(p.n).toLocaleString("ja-JP")}万ウォン`,
  "ui.career.tier": "空港ランク {tier}/{max}",
  "ui.career.funds": "予算",
  "ui.career.nextShift": "次の勤務",
  "ui.career.traffic.light": "交通量 少なめ",
  "ui.career.traffic.normal": "交通量 普通",
  "ui.career.traffic.heavy": "交通量 多め",
  "ui.career.traffic.packed": "交通量 混雑",
  "ui.career.events": "、突発イベントあり",
  "ui.career.noEvents": "、初日のため突発イベントなし",
  "ui.career.payNote":
    "勤務が終わると、評価ランクと処理便数に応じて予算が入ります。1便も処理できなかったり衝突が起きたりするとその日は無給で、事故・違反には罰金が科されます。",
  "ui.career.works": "施設工事",
  "ui.career.buy": "着工",
  "ui.career.buyLabel": "{name}を着工、{cost}",
  "ui.career.recent": "最近の勤務",
  "ui.career.dayShort": "{day}日",
  "ui.career.resetWarn": "予算と施設がすべて失われます。",
  "ui.career.resetConfirm": "最初からやり直す",
  "ui.career.reset": "キャリアをリセット",
  "ui.career.keptHere": "キャリアはこのブラウザにだけ保存されます。別の端末で続けるには、コードをコピーしてその端末で読み込んでください。",
  "ui.career.copyCode": "コードをコピー",
  "ui.career.loadCode": "コードを読み込む",
  "ui.career.codeCopied": "コードをコピーしました。",
  "ui.career.codeManual": "コピーできませんでした。下のコードを手動でコピーしてください。",
  "ui.career.codeLabel": "キャリアコード",
  "ui.career.loadWarn": "読み込むと現在のキャリアは上書きされます。",
  "ui.career.load": "読み込む",
  "ui.career.codeBad": "コードを読み取れません。全体を貼り付けたか確認してください。",
  "ui.career.loaded": "{day}日目のキャリアを読み込みました。",

  // ── Result ────────────────────────────────────────────────────────────────
  "ui.result.goals": "目標",
  "ui.result.target": "目標 {target}",
  "ui.result.time": "運用時間",
  "ui.result.movements": "処理便数",
  "ui.result.newBest": "最高記録更新 — 前回 {n}便",
  "ui.result.firstRecord": "初めての記録を保存しました。",
  "ui.result.best": "最高記録 {n}便（運用 {time}）",
  "ui.result.nextShift": "{day}日目の勤務",
  "ui.result.settling": "精算中…",
  "ui.result.settlingShift": "勤務を精算中…",
  "ui.result.worksMenu": "施設工事・メニュー",
  "ui.result.toModes": "モード選択へ",
  "ui.result.share": "結果を共有",
  "ui.result.copied": "コピーしました",
  "ui.result.copyFailed": "コピーできませんでした",
  "ui.result.again": "もう一度",
  "ui.result.retry": "やり直す",
  "ui.result.evaluation": "管制評価 {grade}ランク、{total}点",
  "ui.eval.safety": "安全",
  "ui.eval.punctuality": "定時性",
  "ui.eval.throughput": "処理量",
  "ui.eval.emergency": "緊急対応",
  "ui.result.pay": "勤務精算",
  "ui.result.payGrade": "ランク手当",
  "ui.result.payMovements": "処理便数手当",
  "ui.result.fines": "事故・違反の罰金",
  "ui.result.thisShift": "今回の勤務",
  "ui.result.alreadyPaid": "この勤務はすでに精算済みです。",
  "ui.result.fundsLeft": "保有予算",

  // ── Mode menu ─────────────────────────────────────────────────────────────
  "ui.menu.lede": "滑走路1本、ゲート4つ。着陸から離陸まで、空港の一日を管制しましょう。",
  "ui.menu.modes": "ゲームモード",
  "ui.menu.new": "初めての方へ",
  "ui.menu.line.tutorial": "着陸1機、離陸1機で管制を学びます。",
  "ui.menu.line.endless": "交通量が増え続けます。どこまで耐えられるでしょうか？",
  "ui.menu.line.career": "地方空港から始めて国際空港へ育てます。",
  "ui.menu.line.scenario": "決められた状況と目標、制限時間。",
  "ui.menu.line.sandbox": "時刻・天気・交通量を自分で決めます。",
  "ui.menu.line.observe": "自動管制が空港を運用します。",
  "ui.menu.settings": "{mode}の設定",
  "ui.menu.tutorial.about":
    "晴れた午前、着陸機が1機と、ゲートで出発準備中の航空機が1機だけです。画面下の案内カードに沿って指示を出しましょう。次に押す場所は黄色い枠で点滅します。",
  "ui.menu.tutorial.steps": "学ぶ内容",
  "ui.menu.tutorial.step1": "着陸許可",
  "ui.menu.tutorial.step2": "ゲート割当",
  "ui.menu.tutorial.step3": "プッシュバック承認",
  "ui.menu.tutorial.step4": "滑走路までの地上誘導",
  "ui.menu.tutorial.step5": "滑走路進入と離陸許可",
  "ui.menu.tutorial.note": "数分で終わります。スコアと記録は残りません。",
  "ui.menu.endless.about":
    "朝6時に開港します。1時間ごとに到着・出発する便が増え、天候の変化や突発イベントも続きます。",
  "ui.menu.endless.rule": "事故・違反が3回たまるか、衝突が一度でも起きると終了です。",
  "ui.menu.endless.record": "運用 {time}、{score}点",
  "ui.menu.endless.noRecord": "まだ記録がありません。最初の記録を作りましょう。",
  "ui.goal.movements": "{n}便以上を処理",
  "ui.goal.noIncidents": "事故・違反なし",
  "ui.goal.maxIncidents": "事故・違反 {n}回以下",
  "ui.goal.onTime": "定時率 {pct}%以上",
  "ui.goal.emergencies": "緊急機{n}機を制限時間内に着陸",
  "ui.menu.startTime": "開始時刻",
  "ui.menu.hour.5": "早朝5時",
  "ui.menu.hour.8": "朝8時",
  "ui.menu.hour.13": "午後1時",
  "ui.menu.hour.18": "夕方6時",
  "ui.menu.hour.22": "夜10時",
  "ui.menu.traffic": "交通量",
  "ui.menu.density.low": "閑散",
  "ui.menu.density.normal": "普通",
  "ui.menu.density.busy": "混雑",
  "ui.menu.density.max": "最大",
  "ui.menu.weatherChanges": "天気が自動で変わる",
  "ui.menu.events": "突発イベント（緊急機、故障、滑走路点検など）",
  "ui.menu.autopilot": "自動管制をオンにして開始",
  "ui.menu.sandboxNote":
    "ゲーム中にも天気や突発イベントを自分で起こせます。スコアと記録は残りません。",
  "ui.menu.loadingCareer": "保存されたキャリアを読み込み中…",
  "ui.menu.observe.about":
    "自動管制が着陸順、ゲート、プッシュバック、離陸まですべて処理します。航空機を選んで情報を見たり、管制塔カメラや追尾カメラで空港を見て回ったりできます。",
  "ui.menu.start.tutorial": "チュートリアル開始",
  "ui.menu.start.observe": "観察開始",
  "ui.menu.start.scenario": "{title}を開始",
  "ui.menu.start.career": "{day}日目の勤務開始",
  "ui.menu.start.control": "管制開始",

  // ═══ tutorial ════════════════════════════════════════════════════════════
  "tut.coach.track": "ステップ {n}/{total}",
  "tut.coach.start": "はじめる",

  // Select the aircraft, then press the button. `stacked` (1 or 0, added by the
  // coach card) is the phone layout, where strips and panel sit under the view.
  "tut.select": (p) =>
    `${p.why}${p.stacked ? "下" : "左"}のストリップで${p.cs}を選んでください。画面上の航空機を押しても選べます。`,
  "tut.press": (p) => `${p.why}${p.stacked ? "開いたストリップ" : "右のパネル"}で${p.label}ボタンを押してください。`,

  "tut.welcome.title": "管制席に着きました",
  "tut.welcome.body": (p) =>
    p.stacked
      ? "画面の下に、航空機1機につき1枚のストリップが並びます。ストリップを選ぶとその場で開き、情報と指示ボタンが出ます。一番下に最新の無線とレーダーがあり、過去の無線は「全記録」で見られます。着陸機1機と出発機1機を一緒にさばいてみましょう。"
      : "左に、航空機1機につき1枚のストリップが並びます。ストリップを選ぶと、右にその航空機の情報と指示ボタンが出ます。下に最新の無線とレーダーがあり、過去の無線は「全記録」(L) で見られます。着陸機1機と出発機1機を一緒にさばいてみましょう。",

  "tut.clear.waitTitle": "最初の航空機を待っています",
  "tut.clear.waitBody": "進入管制から着陸機を引き継いでいるところです。",
  "tut.clear.goAroundTitle": "復行中です",
  "tut.clear.goAroundBody":
    "{cs}が着陸をやり直すため上昇しています。再び進入を始めたら着陸許可を出してください。",
  "tut.clear.title": "着陸を許可しましょう",
  "tut.clear.holding": "{cs}が許可を待って旋回中です。",
  "tut.clear.approach": "{cs}が滑走路{rwy}へ進入しています。滑走路は空いているので着陸を許可します。",

  "tut.gate.title": "ゲートを決めましょう",
  "tut.gate.select": (p) =>
    `${p.cs}には着陸後に入るゲートが必要です。${p.stacked ? "下" : "左"}のストリップで${p.cs}を選んでください。`,
  "tut.gate.pick": (p) =>
    `${p.stacked ? "開いたストリップ" : "右のパネル"}のゲートから空いているものを1つ選んでください。薄く表示されたゲートは他の航空機が使用中です。着陸前でも先に決めておけば、着陸後すぐに向かいます。`,

  "tut.land.title": "着陸を見守りましょう",
  "tut.land.body":
    "{cs}が滑走路{rwy}に着陸します。待つ間は上の ×4、×8 で時間を早送りできます。忙しいときは「停止」を押してじっくり考えてもかまいません。",

  "tut.pushback.waitTitle": "出発準備を待っています",
  "tut.pushback.waitBody": (p) =>
    `${dep(p)}が${p.gate ?? "ゲート"}で乗客を乗せ、荷物を積んでいます。作業が終わると出発準備完了に変わります。時間を早送りしてもかまいません。`,
  "tut.pushback.title": "プッシュバックを承認しましょう",
  "tut.pushback.why": "{cs}の出発準備が整いました。トーイングカーが航空機をゲートから後ろへ押し出します。",

  "tut.taxi.pushingTitle": "プッシュバック中です",
  "tut.taxi.pushingBody": "{cs}がゲートから出ています。エンジンがかかったら地上走行を指示します。",
  "tut.taxi.title": "滑走路へ向かわせましょう",
  "tut.taxi.why": "{cs}がエンジン始動を終えました。誘導路を通って滑走路{rwy}手前の停止線まで向かわせます。",

  "tut.lineup.movingTitle": "停止線へ走行中です",
  "tut.lineup.movingBody":
    "{cs}は誘導路を通り、滑走路手前の停止線で止まります。他の航空機とぶつかりそうなときは{label}ボタンで止められます。",
  "tut.lineup.title": "滑走路に進入させましょう",
  "tut.lineup.busy":
    "{cs}が停止線に着きました。着陸機が滑走路を使用中なので、着陸して離脱するまで待ってから進入させます。",
  "tut.lineup.free": "{cs}が停止線に着きました。滑走路に進入させ、離陸位置で待機させます。",

  "tut.takeoff.title": "離陸を許可しましょう",
  "tut.takeoff.why": "{cs}が滑走路{rwy}上で離陸準備を整えました。",

  "tut.done.title": "離陸滑走中です",
  "tut.done.body": (p) => `${dep(p)}が滑走路を走っています。車輪が浮いたらチュートリアル終了です。`,

  // ═══ guide ═══════════════════════════════════════════════════════════════
  "guide.open": "管制のコツ",
  "guide.close": "閉じる",
  "guide.lede":
    "管制官は、航空機にいつ動いてよいかを伝える人です。この空港の航空機は、指示を受けてから次の段階へ進みます。順番が来た航空機を選んでボタンを押してください。",

  "guide.flow.title": "1機がたどる流れ",
  "guide.flow.auto": "自動",
  "guide.flow.land": "着陸許可。滑走路が空いているときに出します。許可がなければ空中で旋回して待ちます。",
  "guide.flow.gate": "ゲート割当。着陸前に決めておけば、着陸後に自分で向かいます。",
  "guide.flow.turnaround":
    "地上作業。乗客と荷物の積み降ろしが終わるまで待ちます。終わると出発準備完了になります。",
  "guide.flow.pushback": "プッシュバック承認。ゲート後方の誘導路が空いているときに出します。",
  "guide.flow.taxi": "地上走行許可。滑走路手前の停止線まで進んで止まります。",
  "guide.flow.takeoff":
    "離陸許可。滑走路が空いているときに出します。先に滑走路へ入れて待たせるには LINE UP AND WAIT を使います。",

  "guide.onTime.title": "定時の決まり方",
  "guide.onTime.when":
    "到着便は着陸した時刻、出発便はプッシュバックした時刻を予定時刻と比べます。出発便は離陸時刻ではありません。",
  "guide.onTime.grace":
    "予定より15分遅れまでは定時とみなします。航空機を選ぶと、指示ボタンの上にその期限が表示されます。",

  "guide.tips.title": "定時を守るコツ",
  "guide.tips.pushback":
    "出発準備が終わったらすぐにプッシュバックを承認してください。定時かどうかはその瞬間に決まります。",
  "guide.tips.gate":
    "ゲートは着陸前に決めましょう。ゲートがないと着陸後に誘導路で止まって地上作業の開始が遅れ、後続機も進めなくなります。",
  "guide.tips.land":
    "滑走路が空いていれば着陸許可を先延ばしにしないでください。空中待機に入るとその分遅れます。",
  "guide.tips.flag":
    "ストリップの右端に黄色いマークが付いた航空機は指示を待っています。黄色いマークから処理しましょう。",
  "guide.tips.pause":
    "忙しいときは上の停止ボタン (Space) で止めましょう。止めている間も指示を出せます。",

  "guide.safety.title": "事故を防ぐには",
  "guide.safety.runway":
    "滑走路に入れるのは一度に1機だけです。着陸機が近づいている間、出発機は停止線で待たせてください。",
  "guide.safety.goAround":
    "着陸機の前方の滑走路に何かあるときは GO AROUND で復行させてください。一周して再び進入します。",
  "guide.safety.pushback":
    "プッシュバックは、ゲートの後ろを通る航空機がいないときに承認してください。後ろへ出る途中でぶつかることがあります。",
  "guide.safety.mayday":
    "MAYDAY を宣言した航空機は、他の着陸機より先に着陸させてください。その航空機を選ぶと着陸期限が表示されます。",

  "guide.real.title": "実際の管制との違い",
  "guide.real.team":
    "実際は複数の管制官が分担します。地上走行、離着陸、進入をそれぞれ別の人が担当し、大きな空港ではプッシュバックをランプコントロールが別に承認します。このゲームでは一人で全部こなします。",
  "guide.real.radio":
    "実際の指示は無線で伝え、パイロットが受けた指示を復唱して確認します。ここではボタン一つで代用します。",
  "guide.real.pilots":
    "実際のパイロットは自分で判断して飛び、管制官は許可と指示だけを出します。ここでは指示がないと航空機は止まって待ちます。",
  "guide.real.gates": "ゲートは通常、航空会社や空港運用側が決めます。ここでは管制官が決めます。",
  "guide.real.punctuality":
    "定時率は本来、航空会社が見る数字で、到着便は通常ゲートに着いた時刻で測ります。管制官の目標は安全と流れです。ここではスコアにするために管制官に任せています。",
  "guide.real.rules":
    "実際の間隔基準は、機種ごとの後方乱気流間隔などはるかに細かく、時間も実時間で流れます。ここでは間隔を簡略に判定し、時間は10倍速で流れます。",

  // One line on the result screen: what to try next time.
  "advice.title": "次はこうしましょう",
  "advice.collision":
    "衝突はたいていプッシュバック時か滑走路上で起こります。ゲートの後ろが空いているか、滑走路に1機だけかを確認してから指示しましょう。",
  "advice.incursion":
    "滑走路が空く前に着陸や離陸を許可しました。着陸機が近づいたら出発機は停止線で待たせ、間に合わなければ GO AROUND で復行させてください。",
  "advice.separation":
    "2機が近づきすぎました。前の航空機が滑走路を離れてから、次の着陸・離陸を許可してください。",
  "advice.emergency":
    "緊急機を期限内に着陸させられませんでした。MAYDAY が出たら他の着陸機を待たせ、その航空機に先に着陸許可を出してください。",
  "advice.noFlights":
    "処理した便がありません。ストリップに黄色いマークが付いた航空機を選び、表示される指示ボタンを押してみましょう。",
  "advice.onTime":
    "出発便はプッシュバックした瞬間に定時かどうかが決まります。出発準備が終わったらすぐにプッシュバックを承認し、ゲートは着陸前に決めておきましょう。",
  "advice.more": "管制のコツを見る",
};
