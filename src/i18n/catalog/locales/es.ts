/**
 * Spanish (neutral, international). Radio phraseology (sim.atc.*) stays
 * English, as on a real frequency.
 */
import { counted } from "../../format";
import type { Locale } from "../../locales";
import type { Params } from "../../text";

/** Spanish plural: `pl(2, "vuelo", "vuelos")` → "2 vuelos". */
const pl = (n: number | string | undefined, one: string, many: string) => counted("es", n, { one, other: many });

/** The departure's callsign, or a stand-in before it shows up. */
const dep = (p: Params) => p.cs ?? "El vuelo de salida";

export const ES: Locale = {
  // ══ sim ═══════════════════════════════════════════════════════════════════
  // Weather names, also used inside other lines.
  "sim.weather.CLEAR": "Despejado",
  "sim.weather.CLOUDY": "Nublado",
  "sim.weather.RAIN": "Lluvia",
  "sim.weather.FOG": "Niebla",
  "sim.weather.STORM": "Tormenta",
  "sim.weather.SNOW": "Nieve",

  "sim.weatherNotice.CLEAR": "Tiempo: despejado. Viento {dir}° {kt}kt.",
  "sim.weatherNotice.CLOUDY": "Tiempo: nublado. Viento {dir}° {kt}kt.",
  "sim.weatherNotice.RAIN": "Tiempo: lluvia. La pista mojada alarga la carrera de aterrizaje.",
  "sim.weatherNotice.FOG":
    "Tiempo: niebla, visibilidad {vis} m. Procedimientos de baja visibilidad — rodaje más lento, posibles aproximaciones frustradas en mínimos.",
  "sim.weatherNotice.STORM":
    "Tiempo: tormenta, viento {dir}° {kt}kt. Posibles aproximaciones frustradas por cizalladura en final.",
  "sim.weatherNotice.SNOW":
    "Tiempo: nieve, visibilidad {vis} m. Si se acumula nieve, la pista cierra para limpiarla. Las salidas necesitan deshielo.",

  // Reasons, inside go-around and closure lines.
  "sim.reason.minimums": "pista no a la vista en mínimos",
  "sim.reason.windshear": "alerta de cizalladura",
  "sim.reason.snowMinimums": "pista no a la vista por la nieve",
  "sim.reason.gusts": "rachas",
  "sim.reason.atc": "instrucción de la torre",
  "sim.reason.unstable": "aproximación inestable",
  "sim.reason.runwayClosed": "pista cerrada",
  "sim.reason.birdDebris": "Restos de un impacto con aves",
  "sim.reason.snowOnRunway": "Nieve en la pista",
  "sim.reason.birds": "Bandada de aves cerca de la pista",
  "sim.reason.fod": "Objeto extraño (FOD) en la pista",

  "sim.closure.work.SNOW_REMOVAL": "limpieza de nieve",
  "sim.closure.work.BIRD_STRIKE": "retirada de restos",
  "sim.closure.work.INSPECTION": "inspección",
  "sim.closure.done.SNOW_REMOVAL": "nieve retirada",
  "sim.closure.done.BIRD_STRIKE": "restos retirados",
  "sim.closure.done.INSPECTION": "inspección completada",

  // Delay notes appended to landing and pushback lines.
  "sim.note.onTime": " (a tiempo)",
  "sim.note.onTimeLate": " (+{min} min, a tiempo)",
  "sim.note.late": " (retraso +{min} min)",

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
  "sim.cmd.noAircraft": "No existe esa aeronave",
  "sim.cmd.notNow": "{cs} no puede recibir esa instrucción ahora ({phase})",
  "sim.cmd.noRoute": "Sin ruta",
  "sim.gate.unknown": "No existe la puerta {gate}",
  "sim.gate.heavyOnly": "El A380 solo cabe en la puerta para aviones grandes ({gate} no sirve)",
  "sim.gate.outOfService": "{gate}: pasarela fuera de servicio hasta las {until}",
  "sim.gate.inUse": "{gate} en uso ({cs})",
  "sim.gate.noRouteCalc": "No se puede calcular la ruta",
  "sim.gate.passed": "Sin ruta a {gate} (ya la pasó)",
  "sim.injectUnavailable": "No se puede provocar ahora — ningún avión o condición lo permite.",

  // The comms log.
  "sim.opening": "Aeropuerto abierto. Pista 09 en uso. Tiempo: {weather}.",
  "sim.autopilotOn": "Control automático activado.",
  "sim.autopilotOff": "Control automático desactivado — tienes el control.",
  "sim.entered": "{cs} ({type}, desde {origin}) entra en control de aproximación.",
  "sim.holdingShort": "{cs} en el punto de espera de la pista {rwy}.",
  "sim.holdNoClearance": "{cs} sin autorización de aterrizaje — entra en espera.",
  "sim.shortFinalOccupied": "{cs} en final corta — ¡pista ocupada! Considera un motor y al aire.",
  "sim.incursionLanding": "{cs} aterrizó con la pista ocupada — ¡incursión en pista!",
  "sim.landed": "{cs} aterrizó.{delay}",
  "sim.emergencyLanded": "{cs}: aterrizaje de emergencia completado — resuelto a tiempo (+{pts}).",
  "sim.arffInspecting": "{cs} detenido en la pista — inspección de los bomberos. Pista ocupada hasta las {until}.",
  "sim.arffDone": "{cs}: inspección completada — sin daños, libera la pista por sus propios medios.",
  "sim.onStand": "{arr} en la puerta {gate} → comienza la escala ({cs}).",
  "sim.birdCheck": "{cs}: revisión por impacto con aves — escala +{min} min.",
  "sim.noGate": "{cs} sin puerta — espera en la calle de rodaje.",
  "sim.deice": "{cs}: nieva — deshielo antes de la salida (+{min} min).",
  "sim.ready": "{cs}: escala completada — solicita retroceso.",
  "sim.pushedBack": "{cs}: retroceso completado — espera autorización de rodaje.",
  "sim.incursionTakeoff": "{cs} inició el despegue con la pista ocupada — ¡incursión en pista!",
  "sim.tookOff": "{cs} en el aire → {dest}.",
  "sim.handoff": "{cs} transferido a control de salidas.",
  "sim.goAround": "{cs} hace motor y al aire ({reason}).",
  "sim.sessionEnd": "{title} — {reason}",
  "sim.runwayReopened": "Pista {rwy}: {done} — de nuevo en uso.",
  "sim.gateRestored": "{gate}: pasarela reparada — disponible de nuevo.",
  "sim.emergencyOverdue.FUEL": "{cs}: emergencia de combustible — ¡no aterrizó a tiempo! Riesgo de quedarse sin combustible.",
  "sim.emergencyOverdue.ENGINE": "{cs}: fallo de motor — ¡no aterrizó a tiempo!",
  "sim.runwayClosed": "{reason} — pista {rwy} cerrada por {work} hasta las {until}.",
  "sim.landingCancelledClosed": "{cs}, autorización de aterrizaje cancelada — pista cerrada.",
  "sim.windEased": "El viento ha amainado — seguimos con la pista {rwy}.",
  "sim.runwayChangeAnnounced":
    "Viento {wind} — supera el límite de viento de cola. Preparando el cambio a la pista {rwy}. Autorizaciones de aterrizaje y despegue en suspenso.",
  "sim.landingCancelledChange": "{cs}, autorización de aterrizaje cancelada — cambio de pista.",
  "sim.runwayChanged": "Pista {rwy} en uso — las aproximaciones y salidas cambian de sentido.",
  "sim.mayday.FUEL": "MAYDAY — {cs} declara emergencia de combustible. Límite para aterrizar: {until}.",
  "sim.mayday.ENGINE":
    "MAYDAY — {cs} declara fallo de motor — bomberos en alerta. Límite para aterrizar: {until}.",
  "sim.gateFailure": "{gate}: avería en la pasarela — fuera de servicio hasta las {until}.",
  "sim.maintenance": "{cs}: avería técnica en reparación — salida {from} → {to}.",
  "sim.birdStrike":
    "{cs} notifica un impacto con aves — revisión de restos en la pista tras aterrizar y del avión en la puerta.",
  "sim.strongWind": "Aviso de viento fuerte — del oeste, {wind}, con rachas.",
  "sim.originDelay": "{cs} retrasado en {origin} — llegada {from} → {to}.",
  "sim.diversions": (p) =>
    `Mal tiempo en la zona — se ${Number(p.n) === 1 ? "acepta" : "aceptan"} ${pl(p.n, "vuelo desviado", "vuelos desviados")} (${p.names}).`,
  "sim.gateAssigned": "{cs}, puerta {gate}.",
  "sim.separationLoss": "{a} / {b}: ¡pérdida de separación!",
  "sim.collision": "¡Colisión entre {a} y {b}!",

  // Controller evaluation.
  "sim.grade.S": "Sobresaliente",
  "sim.grade.A": "Excelente",
  "sim.grade.B": "Bueno",
  "sim.grade.C": "Regular",
  "sim.grade.D": "Deficiente",
  "sim.eval.collisions": (p) => pl(p.n, "colisión", "colisiones"),
  "sim.eval.noViolations": "Sin infracciones",
  "sim.eval.violations": (p) => pl(p.n, "infracción", "infracciones"),
  "sim.eval.noMovements": "Ningún vuelo gestionado",
  "sim.eval.onTimeRate": "{pct}% a tiempo",
  "sim.eval.handled": (p) => pl(p.n, "vuelo gestionado", "vuelos gestionados"),
  "sim.eval.handledOfDue": "{n} de {due} vuelos programados",
  "sim.eval.emergencyLanded": "{n} de {of} en tierra",

  // ══ modes ═════════════════════════════════════════════════════════════════
  "mode.title.tutorial": "Tutorial",
  "mode.title.endless": "Sin fin",
  "mode.title.scenario": "Escenario",
  "mode.title.sandbox": "Modo libre",
  "mode.title.observe": "Observar",
  "mode.title.career": "Carrera",

  "mode.scenario.snow.title": "Primer vuelo bajo la nevada",
  "mode.scenario.snow.brief": "No ha dejado de nevar desde el amanecer.",
  "mode.scenario.snow.detail":
    "Cuando la nieve se acumula, la pista cierra para limpiarla, y todas las salidas necesitan deshielo. Despacha aterrizajes y despegues mientras la pista esté abierta.",
  "mode.scenario.mayday.title": "Mayday",
  "mode.scenario.mayday.brief": "Dos emergencias llegan en la hora punta de la tarde.",
  "mode.scenario.mayday.detail":
    "Un vuelo con poco combustible y otro con fallo de motor declaran emergencia uno tras otro. Haz aterrizar a los dos antes de que se acabe el tiempo. El del fallo de motor se detiene en la pista para una inspección de los bomberos.",
  "mode.scenario.fog.title": "Hora punta entre la niebla",
  "mode.scenario.fog.brief": "Pico de la tarde, visibilidad inferior a 500 m.",
  "mode.scenario.fog.detail":
    "Los procedimientos de baja visibilidad frenan el tráfico en tierra, y los aviones frustran la aproximación si no ven la pista en mínimos. Mantén la puntualidad de las salidas con menos capacidad.",
  "mode.scenario.wind.title": "El viento cambia",
  "mode.scenario.wind.brief": "Rachas del oeste por la mañana — cambia la pista en uso.",
  "mode.scenario.wind.detail":
    "El viento fuerte obliga a pasar de la pista 09 a la 27. Durante el cambio no se puede usar la pista, y el tráfico en tierra se invierte. Después llega una inspección de pista.",
  "mode.scenario.storm.title": "Tormenta de tarde",
  "mode.scenario.storm.brief": "Bajo un cielo gris se acerca una tormenta.",
  "mode.scenario.storm.detail":
    "La tormenta llega poco después de empezar. Con la pista mojada los aterrizajes necesitan más recorrido, y la cizalladura en final corta provoca más aproximaciones frustradas. Deja hueco para los aviones que vuelven a intentarlo y da salida a las salidas acumuladas cuando quede solo en lluvia.",
  "mode.scenario.birds.title": "Temporada de aves",
  "mode.scenario.birds.brief": "Los impactos con aves se suceden en la hora punta de la mañana.",
  "mode.scenario.birds.detail":
    "Dos llegadas notifican impactos con aves, una tras otra. Tras cada aterrizaje la pista se cierra para retirar restos, y ese avión pasa una inspección en la puerta que retrasa su salida. Entre medias falla una pasarela. Da salida a los despegues antes de que cierre la pista para mantener la puntualidad.",
  "mode.scenario.divert.title": "Sin otro sitio donde aterrizar",
  "mode.scenario.divert.brief": "Noche de lluvia y llegan desvíos en oleadas.",
  "mode.scenario.divert.detail":
    "Un aeropuerto vecino ha cerrado y llegan aviones no previstos en dos oleadas. Las puertas se agotan enseguida y una pasarela está fuera de servicio. Da salida a los despegues para liberar puertas y ordena los aterrizajes para que nadie espere demasiado en el aire.",

  "mode.hm": "{h} h {m} min",
  "mode.list": "{a}, {b}",

  // Session goals: label, value, target.
  "mode.goal.time": "Tiempo de servicio",
  "mode.goal.movements": "Vuelos gestionados",
  "mode.goal.incidents": "Incidentes",
  "mode.goal.onTime": "Puntualidad",
  "mode.goal.emergencies": "Aterrizajes de emergencia",
  "mode.goal.flights": "{n}",
  "mode.goal.times": "{n}",
  "mode.goal.aircraft": "{n}",
  "mode.goal.atLeastFlights": "{n} o más",
  "mode.goal.none": "ninguno",
  "mode.goal.atMostTimes": "{n} o menos",
  "mode.goal.atLeastPct": "{pct}% o más",
  "mode.goal.emergencyTarget": "{n} a tiempo",

  // Session results.
  "mode.result.tutorialStopped": "Tutorial interrumpido",
  "mode.result.tutorialCrash": "Ha habido una colisión. Vuelve a intentarlo desde el principio.",
  "mode.result.tutorialDone": "Tutorial completado",
  "mode.result.tutorialDoneReason":
    "Autorización de aterrizaje, puerta, retroceso, rodaje y autorización de despegue — has completado el ciclo entero. Ahora enfréntate al tráfico real en Sin fin o en Carrera.",
  "mode.result.endlessOver": "Fin del turno",
  "mode.result.endlessCrash": (p) =>
    `Una colisión cerró el aeropuerto. Gestionaste ${pl(p.n, "vuelo", "vuelos")} en ${p.time}.`,
  "mode.result.endlessStrikes": (p) =>
    `${pl(p.strikes, "incidente", "incidentes")} — te relevan del puesto. Gestionaste ${pl(p.n, "vuelo", "vuelos")} en ${p.time}.`,
  "mode.result.scenarioFailed": "Escenario fallido",
  "mode.result.scenarioWon": "Escenario superado",
  "mode.result.collision": "Ha habido una colisión.",
  "mode.result.goalFailed": "{label}: {value} — objetivo: {target}.",
  "mode.result.missedGoal": "{label}: {value} (objetivo: {target})",
  "mode.result.timeUp": "Se acabó el tiempo. {missed}.",
  "mode.result.allGoals": "{title} — todos los objetivos cumplidos.",

  // Career.
  "mode.career.shiftTitle": "Turno del día {day}",
  "mode.career.shiftStopped": "Turno interrumpido",
  "mode.career.shiftCrash": "Una colisión cerró el aeropuerto. Hoy no hay paga.",
  "mode.career.shiftOver": "Turno completado",
  "mode.career.shiftOverReason": (p) => `Día ${p.day} terminado. Gestionaste ${pl(p.n, "vuelo", "vuelos")}.`,
  "mode.career.built": "Construido",
  "mode.career.requires": "Requiere {name}",
  "mode.career.noFunds": "Fondos insuficientes",

  "mode.rank.1": "Aeropuerto local",
  "mode.rank.2": "Aeropuerto regional",
  "mode.rank.3": "Aeropuerto internacional",

  "mode.facility.GROUND_CREW.name": "Más personal de tierra",
  "mode.facility.GROUND_CREW.effect": "Escalas un 20% más rápidas",
  "mode.facility.SNOW_FLEET.name": "Equipos de nieve y deshielo",
  "mode.facility.SNOW_FLEET.effect": "Limpieza de nieve y deshielo en la mitad de tiempo",
  "mode.facility.RAPID_EXITS.name": "Calles de salida rápida",
  "mode.facility.RAPID_EXITS.effect": "Las llegadas liberan antes la pista",
  "mode.facility.CAT3.name": "ILS CAT III",
  "mode.facility.CAT3.effect": "Un 75% menos de aproximaciones frustradas con niebla y nieve",
  "mode.facility.EXTRA_GATES.name": "Ampliación de la terminal",
  "mode.facility.EXTRA_GATES.effect": "Añade las puertas G5 y G6: más puestos",
  "mode.facility.HEAVY_GATE.name": "Puerta para aviones grandes",
  "mode.facility.HEAVY_GATE.effect": "Reforma G2 como puesto de clave F — llega el A380",

  // ══ ui ════════════════════════════════════════════════════════════════════
  // ── General ───────────────────────────────────────────────────────────────
  "ui.toast.refused": "No se puede ejecutar esa instrucción",
  "ui.duration.hm": "{h} h {m} min",
  "ui.duration.m": "{m} min",
  "ui.loading.airport": "Cargando el aeropuerto…",
  "ui.loading.connect": "Conectando con el sistema de control…",
  "ui.error.title": "Se ha perdido el contacto",
  "ui.error.body": "La pantalla ha tenido un error. Si al reintentar sigue igual, recarga la página.",
  "ui.error.retry": "Volver a llamar",
  "ui.error.reload": "Recargar",
  "ui.contact.label": "Colaboraciones y consultas",
  "ui.menu.licenses": "Licencias de código abierto",
  "ui.licenses.intro": "AIRPORT 24H está hecho con la tipografía y el software de código abierto que siguen. Gracias a quienes los crearon.",
  "ui.licenses.own": "Los modelos 3D, las texturas y los sonidos se hicieron para este juego.",
  "ui.licenses.font": "Tipografía",
  "ui.licenses.fontNote": "Diseñada para leerse bien en las pantallas de cabina de los aviones.",
  "ui.licenses.software": "Software",
  "ui.licenses.back": "Volver al juego",
  "ui.menu.privacy": "Privacidad",
  "ui.privacy.intro":
    "AIRPORT 24H no tiene cuentas, ni cookies, ni anuncios. No pide tu nombre ni tu correo, y no recoge nada que indique quién juega.",
  "ui.privacy.updated": "A fecha de {date}",
  "ui.privacy.device.title": "Lo que se guarda en este navegador",
  "ui.privacy.device.about":
    "Lo siguiente se guarda solo en el navegador de este dispositivo y nunca se envía a un servidor.",
  "ui.privacy.device.settings": "Idioma, tema de color, calidad gráfica y ajustes de sonido",
  "ui.privacy.device.progress": "Tu récord en el modo Sin fin y el progreso de tu carrera",
  "ui.privacy.device.learned": "Si ya has visto el tutorial y los consejos",
  "ui.privacy.device.erase":
    "Si borras los datos de este sitio en el navegador, desaparece todo. Para borrar solo la carrera, usa «Reiniciar carrera» en la pantalla de carrera.",
  "ui.privacy.stats.title": "Estadísticas de visitas",
  "ui.privacy.stats.about":
    "Para saber qué modos se juegan y dónde falla algo, el juego usa Vercel Web Analytics. No pone cookies ni sigue a un visitante de un día para otro. Esto es lo que cuenta:",
  "ui.privacy.stats.page": "La dirección de la página que abriste y desde dónde llegaste",
  "ui.privacy.stats.device": "Navegador, sistema operativo, tipo de dispositivo y país",
  "ui.privacy.stats.game":
    "Al empezar y terminar una partida: el modo, el resultado, los vuelos gestionados, el tiempo jugado y el idioma",
  "ui.privacy.stats.share": "Si se usó el botón de compartir (no lo que se compartió)",
  "ui.privacy.stats.error": "Cuando algo falla: el mensaje de error y el lugar del código donde ocurrió",
  "ui.privacy.stats.optOut":
    "Si tu navegador tiene activado «No rastrear» o Global Privacy Control, no se envía ninguna estadística.",
  "ui.privacy.host.title": "Registros del servidor",
  "ui.privacy.host.about":
    "El sitio lo sirve Vercel. Como en cualquier web, al abrirlo pueden quedar registros como tu dirección IP en la empresa de alojamiento, según la política de privacidad de Vercel.",
  "ui.privacy.share.title": "Compartir y códigos de carrera",
  "ui.privacy.share.about":
    "Compartir un resultado y copiar un código de carrera solo ponen texto en el portapapeles de este dispositivo o lo pasan al menú de compartir; nada va a un servidor. Un código de carrera contiene solo el día, los fondos, las instalaciones y el historial de turnos.",
  "ui.privacy.contact.title": "Contacto",
  "ui.privacy.contact.about": "Para dudas o peticiones sobre esta página, escribe a la dirección de abajo.",
  "ui.notFound.title": "No hay pista en esta dirección",
  "ui.notFound.body": "La dirección es incorrecta o ha cambiado.",
  "ui.notFound.home": "Volver a la torre",

  // ── Language ──────────────────────────────────────────────────────────────
  "ui.lang.label": "Idioma",
  /** The browser tab. */
  "ui.meta.description": "Un simulador 3D de control de tráfico aéreo, gratis y sin instalar nada: se juega en el navegador. Una pista, cuatro puertas: dirige el día de un aeropuerto, del aterrizaje al despegue.",
  "ui.meta.title": "AIRPORT 24H — Simulador de control de aeropuerto en tiempo real",
  "ui.meta.modeTitle": "{mode} — AIRPORT 24H: simulador de control de aeropuerto",
  "ui.meta.shareAlt": "AIRPORT 24H: un avión de pasajeros en retroceso desde la terminal, visto desde arriba",
  "ui.quoted": "«{label}»",
  "ui.share.title": "AIRPORT 24H, el juego de control de tráfico aéreo: {mode}",
  "ui.share.pair": "{label} {value}",

  // ── Top bar ───────────────────────────────────────────────────────────────
  "ui.top.localTime": "Hora local",
  "ui.top.day": "Día {day}",
  "ui.top.arrivals": "Llegadas",
  "ui.top.departures": "Salidas",
  "ui.top.onTime": "Puntualidad",
  "ui.top.incidents": "Incidentes",
  "ui.top.score": "Puntos",
  "ui.top.runway": "Pista {rwy}",
  "ui.top.wind": "Viento",
  "ui.top.visibility": "Visibilidad",
  "ui.runway.work.SNOW_REMOVAL": "Nieve",
  "ui.runway.work.BIRD_STRIKE": "Restos",
  "ui.runway.work.INSPECTION": "Cerrada",
  "ui.runway.closedUntil": "{work} ~{time}",
  "ui.runway.changing": "Cambio a {rwy}",
  "ui.runway.busy": "Ocupada",
  "ui.runway.snow": "Nieve {pct}%",
  "ui.runway.clear": "Libre",
  "ui.speed.label": "Velocidad de simulación",
  "ui.speed.pauseHint": "Pausa (Space)",
  "ui.speed.resume": "Reanudar",
  "ui.speed.pause": "Pausa",
  "ui.menu.hint": "Menú de pausa (Esc)",
  "ui.menu.button": "Menú",
  "ui.settings.label": "Sonido y gráficos",
  "ui.settings.sound": "Sonido",
  "ui.settings.soundHint": "Motores, ambiente y radio",
  "ui.settings.radio": "Radio",
  "ui.settings.radioHint": "Voces de controlador y pilotos",
  "ui.settings.theme": "Tema",
  "ui.settings.graphics": "Gráficos: {q}",
  "ui.settings.graphicsAuto": "Gráficos en auto: ahora {level}. Pulsa para fijar en alto",
  "ui.settings.graphicsCycle": "Gráficos: auto → alto → medio → bajo",
  "ui.quality.auto": "auto",
  "ui.quality.high": "alto",
  "ui.quality.medium": "medio",
  "ui.quality.low": "bajo",

  // ── Phases ────────────────────────────────────────────────────────────────
  "ui.phase.APPROACH": "Aproximación",
  "ui.phase.HOLDING": "En espera",
  "ui.phase.FINAL": "Final",
  "ui.phase.GO_AROUND": "Motor y al aire",
  "ui.phase.LANDING": "Aterrizando",
  "ui.phase.TAXI_IN": "Rodaje a puerta",
  "ui.phase.AWAITING_GATE": "Esperando puerta",
  "ui.phase.TURNAROUND": "Escala",
  "ui.phase.READY": "Listo",
  "ui.phase.PUSHBACK": "Retroceso",
  "ui.phase.AWAITING_TAXI": "Esperando rodaje",
  "ui.phase.TAXI_OUT": "Rodaje a pista",
  "ui.phase.HOLD_SHORT": "Punto de espera",
  "ui.phase.LINE_UP": "Alineado",
  "ui.phase.TAKEOFF_ROLL": "Despegando",
  "ui.phase.CLIMB": "Ascenso",
  "ui.phase.DEPARTED": "Salió",
  "ui.phase.CRASHED": "Accidente",

  // ── Weather line ──────────────────────────────────────────────────────────
  "ui.weather.calm": "Viento flojo",
  "ui.weather.line": "{kind} · {wind} · vis. {vis}",

  // ── Strips ────────────────────────────────────────────────────────────────
  "ui.bay.label": "Fichas de progresión de vuelo",
  "ui.bay.approach": "Aproximación",
  "ui.bay.noApproach": "Ningún avión en aproximación",
  "ui.bay.noGround": "Ningún avión en tierra",
  "ui.bay.ground": "Tierra",
  "ui.bay.climb": "Salidas en ascenso",
  "ui.bay.upcoming": "Próximas llegadas",
  "ui.strip.fuel": "combustible",
  "ui.strip.engine": "motor",
  "ui.strip.overdue": "fuera de plazo",
  "ui.strip.trafficHold": "tráfico",
  "ui.strip.holdPosition": "detenido",
  "ui.strip.needsYou": "Necesita una instrucción",
  "ui.strip.arr": "Llegada",
  "ui.strip.dep": "Salida",

  // ── Comms, radar, camera, tags ────────────────────────────────────────────
  "ui.comms.label": "Registro de radio",
  "ui.comms.empty": "Aún no hay comunicaciones.",
  "ui.comms.open": "Registro completo",
  "ui.comms.close": "Cerrar registro",
  "ui.comms.alertsOnly": "Solo avisos",
  "ui.comms.tower": "TWR",
  "ui.comms.fold": "Plegar",
  "ui.comms.unfold": "Desplegar",
  "ui.dock.label": "Sesión y radio",
  "ui.callout.label": "Urgente",
  "ui.callout.dismiss": "Cerrar",
  "ui.radar.label": "Radar",
  "ui.radar.expand": "Ampliar radar",
  "ui.radar.shrink": "Reducir radar",
  "ui.radar.hide": "Ocultar radar",
  "ui.radar.show": "Mostrar radar",
  "ui.tags.label": "Etiquetas de aviones",
  "ui.camera.label": "Cámara",
  "ui.camera.auto": "Realizador",
  "ui.camera.airport": "Aeropuerto",
  "ui.camera.tower": "Torre",
  "ui.camera.follow": "Seguir",
  "ui.camera.needsSelection": "Selecciona antes un avión",
  "ui.camera.autoHint": "La cámara cambia sola a aterrizajes, despegues y otros momentos",
  "ui.camera.captionHint": "Ver este avión",

  // ── Pause menu ────────────────────────────────────────────────────────────
  "ui.pause.title": "En pausa",
  "ui.pause.continue": "Continuar",
  "ui.pause.restart": "Reiniciar",
  "ui.pause.toMenu": "Volver a los modos",
  "ui.pause.leaveTitle": "¿Salir de la partida?",
  "ui.pause.leaveAsk": "Pulsa Atrás otra vez para volver a los modos. La partida en curso se perderá.",
  "ui.pause.note": "Si reinicias o vuelves a los modos, esta partida se pierde.",

  // ── Aircraft panel ────────────────────────────────────────────────────────
  "ui.panel.empty": "Selecciona una ficha para ver los datos del vuelo y los botones de instrucciones.",
  "ui.theme.label": "Tema de color",
  "ui.theme.sign": "Señales",
  "ui.theme.paper": "Papel",
  "ui.theme.board": "Tablero",
  "ui.theme.radar": "Radar",
  "ui.theme.terminal": "Terminal",
  "ui.panel.keyPause": "pausa",
  "ui.panel.keyEsc": "deseleccionar / menú",
  "ui.panel.keyLog": "registro de radio",
  "ui.panel.label": "Datos de {cs}",
  "ui.panel.close": "Deseleccionar",
  "ui.panel.phase": "Fase",
  "ui.panel.alt": "Altitud",
  "ui.panel.onGround": "En tierra",
  "ui.panel.speed": "Velocidad",
  "ui.panel.gate": "Puerta",
  "ui.panel.noGate": "Ninguna",
  "ui.panel.sta": "Llegada prevista",
  "ui.panel.std": "Salida prevista",
  "ui.panel.delay": "Retraso",
  "ui.panel.onTime": "A tiempo",
  "ui.panel.deadline.arr": "Límite para aterrizar a tiempo: {time}",
  "ui.panel.deadline.dep": "Límite para el retroceso a tiempo: {time}",
  "ui.panel.deadline.late": "Pasó el límite de puntualidad ({time}). Cada minuto de retraso resta puntos.",
  "ui.task.DEBOARD": "Desembarque",
  "ui.task.BAGGAGE": "Equipaje",
  "ui.task.FUEL": "Combustible",
  "ui.task.CLEAN": "Limpieza",
  "ui.task.BOARD": "Embarque",
  "ui.task.DEICE": "Deshielo",
  "ui.task.done": "Hecho",
  "ui.task.waiting": "En espera",
  "ui.panel.fuelEmergency": "Poco combustible",
  "ui.panel.engineFailure": "Fallo de motor",
  "ui.panel.inspecting": "Detenido en la pista: inspección de los bomberos hasta las {time}.",
  "ui.panel.overdue": "Fuera de plazo. Haz que aterrice ya.",
  "ui.panel.deadline":
    "Límite para aterrizar: {time} (quedan {left} min). Autorízalo a aterrizar antes que al resto del tráfico.",
  "ui.panel.closureWork.SNOW_REMOVAL": "limpieza de nieve",
  "ui.panel.closureWork.BIRD_STRIKE": "retirada de restos",
  "ui.panel.closureWork.INSPECTION": "inspección",
  "ui.panel.closure": "{reason}. Pista {rwy} cerrada por {work}; reapertura: {time}.",
  "ui.panel.runwayChange":
    "El viento de cola es demasiado fuerte, así que se está cambiando a la pista {rwy}. El cambio se hará cuando no queden aviones aterrizando o despegando; entonces podrás autorizar en el nuevo sentido.",
  "ui.panel.hint.APPROACH":
    "Con autorización de aterrizaje, vira a final. Sin ella, entra en espera en el punto de aproximación.",
  "ui.panel.hint.HOLDING": "En espera. Autorízalo a aterrizar cuando la pista quede libre.",
  "ui.panel.hint.FINAL": "Si hay algo en la pista, ordénale motor y al aire.",
  "ui.panel.hint.AWAITING_GATE": "Parado en la calle de rodaje sin puerta; bloquea a los que vienen detrás.",
  "ui.panel.hint.READY": "Escala terminada. Aprueba el retroceso cuando la calle de detrás esté libre.",
  "ui.panel.hint.AWAITING_TAXI": "Retroceso terminado. Autoriza el rodaje al punto de espera de la pista.",
  "ui.panel.hint.HOLD_SHORT": "En el punto de espera. Comprueba la distancia con el tráfico en aproximación.",
  "ui.panel.hint.LINE_UP": "Alineado, espera la autorización de despegue. Mientras tanto la pista está ocupada.",
  "ui.panel.trafficHold": "Parado por tráfico delante. Seguirá solo cuando el camino quede libre.",
  "ui.panel.autoObserve": "El control automático da las instrucciones.",
  "ui.panel.autoSandbox":
    "El control automático está activado. Desactívalo en las herramientas del modo libre para dar instrucciones tú.",
  "ui.panel.commands": "Instrucciones",
  "ui.panel.assignGate": "Asignar puerta",
  "ui.panel.gateBroken": "Pasarela fuera de servicio hasta las {time}",
  "ui.panel.gateTooSmall": "El A380 solo cabe en la puerta para aviones grandes",
  "ui.panel.gateBusy": "En uso",
  "ui.panel.gateHeavy": "Puerta para aviones grandes (A380)",
  "ui.panel.views": "Ver este avión",
  "ui.panel.viewTower": "Ver desde la torre",

  // ── Session HUD ───────────────────────────────────────────────────────────
  "ui.flights": (p) => pl(p.n, "vuelo", "vuelos"),
  "ui.hud.observe": "Modo observación",
  "ui.hud.autopilot": "Control automático",
  "ui.hud.observeLine": "Observando. Selecciona un avión para ver sus datos.",
  "ui.hud.shiftGoals": "Objetivos del turno",
  "ui.hud.scenarioGoals": "Objetivos del escenario",
  "ui.hud.endsAt": "Termina: {time}",
  "ui.hud.left": "Restante: {time}",
  "ui.hud.strikes": "Incidentes: {used} de {max}",
  "ui.hud.strikesRule": "Con {max} incidentes se acaba la partida.",
  "ui.hud.best": "Récord",
  "ui.hud.handled": "Atendidos",
  "ui.hud.beating": "nuevo récord",
  "ui.hud.toGo": "Restantes: {n}",
  "ui.hud.tools": "Herramientas del modo libre",
  "ui.hud.fold": "Ocultar",
  "ui.hud.unfold": "Herramientas",
  "ui.hud.setWeather": "Cambiar el tiempo",
  "ui.hud.weather": "Tiempo",
  "ui.hud.trigger": "Provocar un imprevisto",
  "ui.hud.events": "Imprevistos",
  "ui.hud.eventsUnavailable": "Los imprevistos atenuados no tienen ahora ningún avión o condición que encaje.",
  "ui.event.FUEL_EMERGENCY": "Poco combustible",
  "ui.event.ENGINE_FAILURE": "Fallo de motor",
  "ui.event.BIRD_STRIKE": "Impacto con aves",
  "ui.event.RUNWAY_INSPECTION": "Inspección de pista",
  "ui.event.STRONG_WIND": "Viento fuerte del oeste",
  "ui.event.GATE_FAILURE": "Avería de pasarela",
  "ui.event.MAINTENANCE": "Retraso por avería",
  "ui.event.ORIGIN_DELAY": "Llegada con retraso",
  "ui.event.DIVERSION": "Vuelos desviados",

  // ── Career ────────────────────────────────────────────────────────────────
  "ui.cancel": "Cancelar",
  "ui.money": (p) =>
    new Intl.NumberFormat("es", {
      style: "currency",
      currency: "KRW",
      currencyDisplay: "narrowSymbol",
      notation: "compact",
      maximumFractionDigits: 1,
    }).format(Number(p.n) * 10_000),
  "ui.career.tier": "Categoría del aeropuerto: {tier} de {max}",
  "ui.career.funds": "Fondos",
  "ui.career.nextShift": "Próximo turno",
  "ui.career.traffic.light": "Poco tráfico",
  "ui.career.traffic.normal": "Tráfico normal",
  "ui.career.traffic.heavy": "Mucho tráfico",
  "ui.career.traffic.packed": "Saturado",
  "ui.career.events": ", con imprevistos",
  "ui.career.noEvents": ", sin imprevistos el primer día",
  "ui.career.payNote":
    "Al acabar cada turno, tu nota y los vuelos gestionados te dan fondos. Sin vuelos o con una colisión no hay paga ese día, y los incidentes se multan.",
  "ui.career.works": "Obras",
  "ui.career.buy": "Construir",
  "ui.career.buyLabel": "Construir {name}, {cost}",
  "ui.career.recent": "Turnos recientes",
  "ui.career.dayShort": "D{day}",
  "ui.career.resetWarn": "Perderás todos los fondos y las instalaciones.",
  "ui.career.resetConfirm": "Empezar de cero",
  "ui.career.reset": "Reiniciar carrera",
  "ui.career.keptHere": "Tu carrera se guarda solo en este navegador. Para seguir en otro dispositivo, copia el código y cárgalo allí.",
  "ui.career.copyCode": "Copiar código",
  "ui.career.loadCode": "Cargar código",
  "ui.career.codeCopied": "Código copiado.",
  "ui.career.codeManual": "No se pudo copiar. Copia tú el código de abajo.",
  "ui.career.codeLabel": "Código de carrera",
  "ui.career.loadWarn": "Al cargar se reemplaza la carrera actual.",
  "ui.career.load": "Cargar",
  "ui.career.codeBad": "No se puede leer el código. Comprueba que lo pegaste entero.",
  "ui.career.loaded": "Carrera cargada: día {day}.",

  // ── Result ────────────────────────────────────────────────────────────────
  "ui.result.goals": "Objetivos",
  "ui.result.target": "objetivo: {target}",
  "ui.result.time": "Tiempo de servicio",
  "ui.result.movements": "Vuelos gestionados",
  "ui.result.newBest": "Nuevo récord — anterior: {n}",
  "ui.result.firstRecord": "Primer récord guardado.",
  "ui.result.best": (p) => `Récord: ${pl(p.n, "vuelo", "vuelos")} (${p.time})`,
  "ui.result.nextShift": "Turno del día {day}",
  "ui.result.settling": "Liquidando…",
  "ui.result.settlingShift": "Liquidando el turno…",
  "ui.result.worksMenu": "Obras y menú",
  "ui.result.toModes": "Elegir modo",
  "ui.result.share": "Compartir resultado",
  "ui.result.copied": "Copiado",
  "ui.result.copyFailed": "No se pudo copiar",
  "ui.result.again": "Otra vez",
  "ui.result.retry": "Reintentar",
  "ui.result.evaluation": "Nota de controlador: {grade}, {total} puntos",
  "ui.eval.safety": "Seguridad",
  "ui.eval.punctuality": "Puntualidad",
  "ui.eval.throughput": "Volumen",
  "ui.eval.emergency": "Emergencias",
  "ui.result.pay": "Paga del turno",
  "ui.result.payGrade": "Paga por nota",
  "ui.result.payMovements": "Paga por vuelo",
  "ui.result.fines": "Multas por incidentes",
  "ui.result.thisShift": "Este turno",
  "ui.result.alreadyPaid": "Este turno ya se ha pagado.",
  "ui.result.fundsLeft": "Fondos",

  // ── Mode menu ─────────────────────────────────────────────────────────────
  "ui.menu.lede": "Una pista, cuatro puertas. Dirige el día de un aeropuerto, del aterrizaje al despegue.",
  "ui.menu.modes": "Modos de juego",
  "ui.menu.field": "El aeropuerto ahora",
  "ui.menu.new": "¿Primera vez?",
  "ui.menu.line.tutorial": "Aprende el oficio con una llegada y una salida.",
  "ui.menu.line.endless": "El tráfico no deja de crecer. ¿Cuánto aguantarás?",
  "ui.menu.line.career": "Convierte un aeropuerto local en uno internacional.",
  "ui.menu.line.scenario": "Situaciones fijas, objetivos y tiempo límite.",
  "ui.menu.line.sandbox": "Elige tú la hora, el tiempo y el tráfico.",
  "ui.menu.line.observe": "Mira cómo el control automático lleva el aeropuerto.",
  "ui.menu.settings": "Ajustes: {mode}",
  "ui.menu.tutorial.about":
    "Una mañana despejada, con una llegada y una salida que se prepara en la puerta. Sigue la tarjeta de la parte inferior de la pantalla; lo siguiente que debes pulsar parpadea con un borde amarillo.",
  "ui.menu.tutorial.steps": "Qué aprenderás",
  "ui.menu.tutorial.step1": "Autorización de aterrizaje",
  "ui.menu.tutorial.step2": "Asignación de puerta",
  "ui.menu.tutorial.step3": "Aprobación del retroceso",
  "ui.menu.tutorial.step4": "Rodaje a la pista",
  "ui.menu.tutorial.step5": "Alineación y autorización de despegue",
  "ui.menu.tutorial.note": "Dura unos minutos. No se guardan puntos ni récords.",
  "ui.menu.endless.about":
    "El aeropuerto abre a las 6 de la mañana. Cada hora trae más llegadas y salidas, además de mal tiempo e imprevistos.",
  "ui.menu.endless.rule": "Tres incidentes, o una sola colisión, y se acabó.",
  "ui.menu.endless.record": "{time}, {score} puntos",
  "ui.menu.endless.noRecord": "Aún no hay récord. Marca el primero.",
  "ui.goal.movements": "Gestiona al menos {n} vuelos",
  "ui.goal.noIncidents": "Sin incidentes",
  "ui.goal.maxIncidents": (p) => `Máximo ${pl(p.n, "incidente", "incidentes")}`,
  "ui.goal.onTime": "{pct}% o más a tiempo",
  "ui.goal.emergencies": "Aterrizajes de emergencia a tiempo: {n}",
  "ui.menu.startTime": "Hora de inicio",
  "ui.menu.hour.5": "5:00",
  "ui.menu.hour.8": "8:00",
  "ui.menu.hour.13": "13:00",
  "ui.menu.hour.18": "18:00",
  "ui.menu.hour.22": "22:00",
  "ui.menu.traffic": "Tráfico",
  "ui.menu.density.low": "Tranquilo",
  "ui.menu.density.normal": "Normal",
  "ui.menu.density.busy": "Intenso",
  "ui.menu.density.max": "Máximo",
  "ui.menu.weatherChanges": "El tiempo cambia solo",
  "ui.menu.events": "Imprevistos (emergencias, averías, inspecciones de pista…)",
  "ui.menu.autopilot": "Empezar con el control automático activado",
  "ui.menu.sandboxNote":
    "También puedes cambiar el tiempo y provocar imprevistos durante la partida. No se guardan puntos ni récords.",
  "ui.menu.loadingCareer": "Cargando tu carrera…",
  "ui.menu.observe.about":
    "El control automático se ocupa de todo: orden de aterrizaje, puertas, retroceso y despegue. Selecciona un avión para ver sus datos, o recorre el aeropuerto con las cámaras de torre y de seguimiento.",
  "ui.menu.start.tutorial": "Empezar tutorial",
  "ui.menu.start.observe": "Empezar a observar",
  "ui.menu.start.scenario": "Empezar {title}",
  "ui.menu.start.career": "Empezar día {day}",
  "ui.menu.start.control": "Empezar",

  // ══ tutorial ══════════════════════════════════════════════════════════════
  "tut.coach.track": "Paso {n} de {total}",
  "tut.coach.start": "Empezar",

  // Select the aircraft, then press the button. `stacked` (1 or 0, added by the
  // coach card) is the phone layout, where strips and panel sit under the view.
  "tut.select": (p) =>
    `${p.why} Selecciona ${p.cs} en las fichas de ${p.stacked ? "abajo" : "la izquierda"}, o el propio avión.`,
  "tut.press": (p) => `${p.why} Pulsa ${p.label} en ${p.stacked ? "la ficha abierta" : "el panel de la derecha"}.`,

  "tut.welcome.title": "Estás en la torre",
  "tut.welcome.body": (p) =>
    p.stacked
      ? "Bajo la vista se apilan las fichas de vuelo, una por avión. Selecciona una ficha y se abrirá ahí mismo con los datos y los botones de instrucciones. Al final están las últimas comunicaciones y el radar; las anteriores, en Registro completo. Vamos a gestionar juntos una llegada y una salida."
      : "A la izquierda se apilan las fichas de vuelo, una por avión. Selecciona una ficha y a la derecha aparecerán sus datos y los botones de instrucciones. Abajo están las últimas comunicaciones y el radar; las anteriores, en Registro completo (L). Vamos a gestionar juntos una llegada y una salida.",

  "tut.clear.waitTitle": "Esperando al primer avión",
  "tut.clear.waitBody": "Control de aproximación te está transfiriendo la llegada.",
  "tut.clear.goAroundTitle": "Motor y al aire",
  "tut.clear.goAroundBody": (p) =>
    `${p.cs} ha frustrado el aterrizaje y vuelve a ascender. Autorízalo a aterrizar cuando esté de nuevo en aproximación.`,
  "tut.clear.title": "Autoriza el aterrizaje",
  "tut.clear.holding": (p) => `${p.cs} da vueltas en espera de una autorización.`,
  "tut.clear.approach": (p) =>
    `${p.cs} se aproxima a la pista ${p.rwy}. La pista está libre, así que autorízalo a aterrizar.`,

  "tut.gate.title": "Elige una puerta",
  "tut.gate.select": (p) =>
    `${p.cs} necesita una puerta a la que ir tras aterrizar. Selecciona ${p.cs} en las fichas de ${p.stacked ? "abajo" : "la izquierda"}.`,
  "tut.gate.pick": (p) =>
    `Elige una puerta libre en ${p.stacked ? "la ficha abierta" : "el panel de la derecha"}; las atenuadas están en uso. Si la asignas antes del aterrizaje, el avión irá directo a ella al tomar tierra.`,

  "tut.land.title": "Observa el aterrizaje",
  "tut.land.body": (p) =>
    `${p.cs} está aterrizando en la pista ${p.rwy}. Mientras esperas, ×4 y ×8 (arriba) aceleran el tiempo. Cuando haya mucho trabajo, pulsa Pausa y piensa con calma.`,

  "tut.pushback.waitTitle": "Esperando la salida",
  "tut.pushback.waitBody": (p) =>
    `${dep(p)} está embarcando y cargando equipaje en la puerta${p.gate ? ` ${p.gate}` : ""}. Pasará a Listo cuando termine la escala. Puedes acelerar el tiempo.`,
  "tut.pushback.title": "Aprueba el retroceso",
  "tut.pushback.why": (p) => `${p.cs} está listo para salir. Un tractor lo empujará hacia atrás desde la puerta.`,

  "tut.taxi.pushingTitle": "Retroceso en curso",
  "tut.taxi.pushingBody": (p) =>
    `${p.cs} está saliendo de la puerta marcha atrás. Cuando arranque los motores, autoriza el rodaje.`,
  "tut.taxi.title": "Envíalo a la pista",
  "tut.taxi.why": (p) =>
    `${p.cs} ha arrancado los motores. Envíalo por la calle de rodaje al punto de espera de la pista ${p.rwy}.`,

  "tut.lineup.movingTitle": "Rodando al punto de espera",
  "tut.lineup.movingBody": (p) =>
    `${p.cs} rodará y se detendrá en el punto de espera de la pista. Si ves que puede chocar con otro avión, detenlo con ${p.label}.`,
  "tut.lineup.title": "Hazlo entrar en la pista",
  "tut.lineup.busy": (p) =>
    `${p.cs} está en el punto de espera. Una llegada está usando la pista: espera a que aterrice y la libere antes de alinearlo.`,
  "tut.lineup.free": (p) =>
    `${p.cs} está en el punto de espera. Hazlo entrar en la pista para que espere en posición de despegue.`,

  "tut.takeoff.title": "Autoriza el despegue",
  "tut.takeoff.why": (p) => `${p.cs} está alineado en la pista ${p.rwy}.`,

  "tut.done.title": "Despegando",
  "tut.done.body": (p) => `${dep(p)} acelera por la pista. El tutorial termina cuando despegue.`,

  // ══ guide ═════════════════════════════════════════════════════════════════
  "guide.open": "Guía del controlador",
  "guide.close": "Cerrar",
  "guide.lede":
    "Un controlador le dice a cada avión cuándo puede moverse. Aquí los aviones esperan una instrucción antes de cada paso: elige al que le toca y pulsa su botón.",

  "guide.flow.title": "Un vuelo, de principio a fin",
  "guide.flow.auto": "Automático",
  "guide.flow.land":
    "Autorización de aterrizaje, cuando la pista está libre. Sin ella, el avión da vueltas en espera.",
  "guide.flow.gate": "Puerta. Asígnala antes del aterrizaje y el avión rodará solo hasta ella al tomar tierra.",
  "guide.flow.turnaround":
    "Escala. Bajan y suben pasajeros y equipaje; cuando termina, el vuelo queda listo para salir.",
  "guide.flow.pushback": "Retroceso, cuando la calle de rodaje detrás de la puerta está libre.",
  "guide.flow.taxi": "Autorización de rodaje. El avión rueda hasta el punto de espera de la pista y se detiene.",
  "guide.flow.takeoff":
    "Autorización de despegue, cuando la pista está libre. Para que espere antes en la pista, usa LINE UP AND WAIT.",

  "guide.onTime.title": "Cómo se mide la puntualidad",
  "guide.onTime.when":
    "En las llegadas cuenta la hora de aterrizaje y en las salidas la de retroceso, comparadas con la hora programada. La hora de despegue no cuenta.",
  "guide.onTime.grace":
    "Hasta 15 minutos de retraso sigue contando como a tiempo. Selecciona un avión y verás ese límite sobre sus botones de instrucciones.",

  "guide.tips.title": "Cómo mantener la puntualidad",
  "guide.tips.pushback":
    "Aprueba el retroceso en cuanto un vuelo esté listo. Ese momento decide si sale a tiempo.",
  "guide.tips.gate":
    "Elige la puerta antes del aterrizaje. Sin puerta, el avión se para en la calle de rodaje, empieza tarde la escala y bloquea a los que vienen detrás.",
  "guide.tips.land":
    "Si la pista está libre, no retrases la autorización de aterrizaje. Cada vuelta en espera es tiempo perdido.",
  "guide.tips.flag":
    "Una ficha con una marca amarilla en el borde derecho espera tu instrucción. Atiende primero las marcas amarillas.",
  "guide.tips.pause":
    "Cuando haya mucho trabajo, detén el tiempo con el botón Pausa de arriba (Space). En pausa puedes seguir dando instrucciones.",

  "guide.safety.title": "Cómo evitar accidentes",
  "guide.safety.runway":
    "Un solo avión en la pista cada vez. Mientras se acerca una llegada, mantén las salidas en el punto de espera.",
  "guide.safety.goAround":
    "Si hay algo en la pista delante de una llegada, ordénale motor y al aire con GO AROUND. Dará una vuelta y volverá.",
  "guide.safety.pushback":
    "Aprueba el retroceso solo cuando no pase nadie por detrás de la puerta; el avión podría chocar al salir.",
  "guide.safety.mayday":
    "Haz aterrizar al avión que declare MAYDAY antes que a las demás llegadas. Selecciónalo para ver su límite.",

  "guide.real.title": "Diferencias con una torre real",
  "guide.real.team":
    "En una torre real el trabajo se reparte: un controlador para tierra, otro para la pista, otro para la aproximación, y en los aeropuertos grandes el control de plataforma aprueba el retroceso. Aquí lo haces todo tú.",
  "guide.real.radio":
    "Las instrucciones reales se dan por radio y los pilotos las repiten para confirmarlas (colación). Aquí un botón hace las dos cosas.",
  "guide.real.pilots":
    "Los pilotos reales vuelan el avión por sí mismos; el controlador solo autoriza e instruye. Aquí un avión se detiene y espera si no le das una instrucción.",
  "guide.real.gates":
    "Las puertas suele asignarlas la aerolínea o el aeropuerto, no la torre. Aquí las decides tú.",
  "guide.real.punctuality":
    "La puntualidad es una medida de las aerolíneas, y las llegadas suelen contarse en la puerta, no al aterrizar. El trabajo del controlador es la seguridad y la fluidez; aquí la puntualidad forma parte de tu puntuación.",
  "guide.real.rules":
    "Las normas reales de separación son mucho más estrictas, con distancias por estela turbulenta según el tamaño del avión, y el tiempo corre en tiempo real. Aquí la separación está simplificada y el reloj va diez veces más rápido.",

  // One line on the result screen: what to try next time.
  "advice.title": "La próxima vez",
  "advice.collision":
    "Las colisiones suelen ocurrir en el retroceso o en la pista. Comprueba que la calle detrás de la puerta esté libre y que en la pista haya un solo avión.",
  "advice.incursion":
    "Se autorizó un aterrizaje o un despegue antes de que la pista quedara libre. Mantén las salidas en el punto de espera mientras se acerca una llegada, y si ya es tarde, ordénale motor y al aire.",
  "advice.separation":
    "Dos aviones se acercaron demasiado. Autoriza el siguiente aterrizaje o despegue solo cuando el anterior haya abandonado la pista.",
  "advice.emergency":
    "Un avión en emergencia no aterrizó a tiempo. Cuando aparezca MAYDAY, deja en espera a las demás llegadas y autoriza primero a ese avión.",
  "advice.noFlights":
    "No se gestionó ningún vuelo. Elige un avión cuya ficha tenga una marca amarilla y pulsa uno de los botones de instrucciones que aparecen.",
  "advice.onTime":
    "La puntualidad de una salida se decide en el retroceso. Apruébalo en cuanto esté listo, y asigna las puertas antes del aterrizaje.",
  "advice.more": "Leer la guía",
};
