export const MISSION_STATUS = {
  SAFE: "seguro",
  DANGER: "peligro"
};

export const SPEED_RULES = {
  dangerKmh: 6,
  escapeKmh: 9
};

export const EVENT_RULES = {
  minTimeBetweenMs: 30000,
  distanceStepMeters: 220
};

function randomPick(items) {
  if (!Array.isArray(items) || items.length === 0) {
    return null;
  }
  return items[Math.floor(Math.random() * items.length)];
}

function buildEventBase({
  id,
  type = "moment",
  title,
  text,
  forceStatus,
  musicMode,
  effectSound,
  locationHint,
  choices
}) {
  return {
    id,
    type,
    title,
    text,
    forceStatus,
    musicMode,
    effectSound,
    locationHint,
    choices
  };
}

function createId(prefix) {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
}

export function shouldTriggerDynamicEvent({
  nowMs,
  lastEventAtMs,
  totalDistanceMeters,
  lastEventDistanceMeters
}) {
  // Dispara eventos si pasaron X segundos o si avanzaste X metros.
  const byTime = nowMs - lastEventAtMs >= EVENT_RULES.minTimeBetweenMs;
  const byDistance =
    totalDistanceMeters - lastEventDistanceMeters >= EVENT_RULES.distanceStepMeters;

  return byTime || byDistance;
}

export function evaluateSpeedState({ speedKmh, currentStatus, locationLabel }) {
  // Regla principal del juego: lento => peligro, rapido => escape.
  if (currentStatus !== MISSION_STATUS.DANGER && speedKmh < SPEED_RULES.dangerKmh) {
    return buildEventBase({
      id: createId("danger-speed"),
      title: "Zombies cerca",
      text: "Tu ritmo bajo activo la persecucion. Aumenta velocidad para sobrevivir.",
      forceStatus: MISSION_STATUS.DANGER,
      musicMode: MISSION_STATUS.DANGER,
      effectSound: "zombie",
      locationHint: locationLabel || "Zona de riesgo"
    });
  }

  if (currentStatus === MISSION_STATUS.DANGER && speedKmh >= SPEED_RULES.escapeKmh) {
    return buildEventBase({
      id: createId("escape-speed"),
      title: "Escapaste",
      text: "Buen sprint. Abriste distancia y recuperaste una zona segura.",
      forceStatus: MISSION_STATUS.SAFE,
      musicMode: MISSION_STATUS.SAFE,
      effectSound: "breath",
      locationHint: locationLabel || "Ruta de escape"
    });
  }

  return null;
}

export function buildLocationEvent({ geoContext, speedKmh, elapsedSec, currentStatus }) {
  // Eventos contextuales: parque (decision), calle (riesgo/seguro), o generico.
  const zoneType = geoContext?.zoneType || "unknown";
  const label = geoContext?.label || "Zona sin identificar";

  if (zoneType === "park") {
    return buildEventBase({
      id: createId("park-choice"),
      type: "choice",
      title: "Decision en parque",
      text:
        "Entraste en una zona verde real. Puedes tomar el atajo oscuro (arriesgarse) o rodear por la avenida (escapar).",
      forceStatus: currentStatus,
      musicMode: currentStatus,
      effectSound: speedKmh < 7 ? "zombie" : "breath",
      locationHint: label,
      choices: [
        {
          id: "risk",
          label: "Arriesgarse",
          description: "Camino corto, posible emboscada."
        },
        {
          id: "escape",
          label: "Escapar",
          description: "Ruta larga pero mas segura."
        }
      ]
    });
  }

  if (zoneType === "street") {
    if (speedKmh < SPEED_RULES.dangerKmh + 1) {
      return buildEventBase({
        id: createId("street-danger"),
        title: "Ruido en la calle",
        text: "Los pasos resonaron en la avenida. Los zombies te detectaron.",
        forceStatus: MISSION_STATUS.DANGER,
        musicMode: MISSION_STATUS.DANGER,
        effectSound: "zombie",
        locationHint: label
      });
    }

    return buildEventBase({
      id: createId("street-safe"),
      title: "Zona segura",
      text: "La calle esta despejada por ahora. Mantente alerta.",
      forceStatus: MISSION_STATUS.SAFE,
      musicMode: MISSION_STATUS.SAFE,
      effectSound: "breath",
      locationHint: label
    });
  }

  const genericOptions = [
    buildEventBase({
      id: createId("generic-danger"),
      title: "Eco sospechoso",
      text: "Escuchas gruñidos dispersos. Puede haber una manada cerca.",
      forceStatus: MISSION_STATUS.DANGER,
      musicMode: MISSION_STATUS.DANGER,
      effectSound: "zombie",
      locationHint: label
    }),
    buildEventBase({
      id: createId("generic-safe"),
      title: "Respiro tactico",
      text: "Tomaste un tramo limpio para recuperar aire sin detenerte.",
      forceStatus: MISSION_STATUS.SAFE,
      musicMode: MISSION_STATUS.SAFE,
      effectSound: "breath",
      locationHint: label
    }),
    buildEventBase({
      id: createId("generic-story"),
      title: "Mensaje de radio",
      text: `Llevas ${Math.floor(elapsedSec / 60)} min de carrera. Sigue el rumbo.`,
      forceStatus: currentStatus,
      musicMode: currentStatus,
      effectSound: null,
      locationHint: label
    })
  ];

  return randomPick(genericOptions);
}

export function resolveDecision({ choiceId, speedKmh, geoContext }) {
  const locationHint = geoContext?.label || "Zona urbana";

  if (choiceId === "risk") {
    if (speedKmh >= 8) {
      return buildEventBase({
        id: createId("risk-win"),
        title: "Atajo exitoso",
        text: "Te arriesgaste por el parque y pasaste sin ser rodeado.",
        forceStatus: MISSION_STATUS.SAFE,
        musicMode: MISSION_STATUS.SAFE,
        effectSound: "breath",
        locationHint
      });
    }

    return buildEventBase({
      id: createId("risk-lose"),
      title: "Emboscada",
      text: "La ruta corta estaba infestada. Sube ritmo inmediatamente.",
      forceStatus: MISSION_STATUS.DANGER,
      musicMode: MISSION_STATUS.DANGER,
      effectSound: "zombie",
      locationHint
    });
  }

  return buildEventBase({
    id: createId("escape-choice"),
    title: "Retirada tactica",
    text: "Escogiste la ruta larga. Menos riesgo y mejor control del entorno.",
    forceStatus: MISSION_STATUS.SAFE,
    musicMode: MISSION_STATUS.SAFE,
    effectSound: "breath",
    locationHint
  });
}
