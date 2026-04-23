import { useCallback, useEffect, useRef, useState } from "react";
import * as Location from "expo-location";
import { audioService } from "../services/audioService";
import {
  buildLocationEvent,
  evaluateSpeedState,
  MISSION_STATUS,
  resolveDecision,
  shouldTriggerDynamicEvent
} from "../services/eventService";
import {
  createUnknownGeoContext,
  getGeoContextFromCoords
} from "../services/geoContextService";
import { createGpsSimulator } from "../services/gpsSimulatorService";
import { generateDynamicLine } from "../services/openaiService";

const DEFAULT_COORDS = {
  latitude: 4.60971,
  longitude: -74.08175
};

function haversineMeters(a, b) {
  const toRad = (value) => (value * Math.PI) / 180;
  const earthRadius = 6371000;
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);

  const lat1 = toRad(a.latitude);
  const lat2 = toRad(b.latitude);
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);

  return 2 * earthRadius * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function sideByHeading(heading) {
  if (!Number.isFinite(heading)) {
    return Math.random() > 0.5 ? "left" : "right";
  }
  return heading > 180 ? "left" : "right";
}

function buildLogLine(text) {
  const stamp = new Date().toLocaleTimeString("es-CO", { hour12: false });
  return `[${stamp}] ${text}`;
}

export function useMissionEngine() {
  const [isRunning, setIsRunning] = useState(false);
  const [testingMode, setTestingMode] = useState(false);
  const [permissionState, setPermissionState] = useState("pending");
  const [status, setStatus] = useState(MISSION_STATUS.SAFE);
  const [speedKmh, setSpeedKmh] = useState(0);
  const [distanceMeters, setDistanceMeters] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [geoContext, setGeoContext] = useState(createUnknownGeoContext());
  const [currentEvent, setCurrentEvent] = useState(null);
  const [missionLog, setMissionLog] = useState([]);

  const isRunningRef = useRef(false);
  const testingModeRef = useRef(false);
  const statusRef = useRef(MISSION_STATUS.SAFE);
  const speedRef = useRef(0);
  const distanceRef = useRef(0);
  const elapsedRef = useRef(0);
  const geoContextRef = useRef(createUnknownGeoContext());
  const currentEventRef = useRef(null);
  const lastPositionRef = useRef(null);
  const lastMovementAtRef = useRef(Date.now());
  const lastGeoRefreshAtRef = useRef(0);
  const lastEventMetaRef = useRef({ atMs: 0, distance: 0 });
  const aiBusyRef = useRef(false);

  const locationWatchRef = useRef(null);
  const simulatorRef = useRef(null);
  const clockTimerRef = useRef(null);
  const aiTimerRef = useRef(null);
  const noMovementTimerRef = useRef(null);

  // Guarda una bitacora corta para debugging y feedback en UI.
  const pushLog = useCallback((text) => {
    setMissionLog((prev) => [buildLogLine(text), ...prev].slice(0, 9));
  }, []);

  // Solicita una linea narrativa a OpenAI (o fallback local) segun estado actual.
  const speakRadioLine = useCallback(
    async (eventTitleOverride) => {
      if (!isRunningRef.current || aiBusyRef.current) {
        return;
      }

      aiBusyRef.current = true;
      try {
        const line = await generateDynamicLine({
          speedKmh: speedRef.current,
          elapsedSec: elapsedRef.current,
          status: statusRef.current,
          geoLabel: geoContextRef.current.label,
          lastEventTitle: eventTitleOverride || currentEventRef.current?.title || ""
        });
        audioService.narrate(line);
        pushLog(`Radio IA: ${line}`);
      } catch (_error) {
        // Ignorar para no bloquear mision.
      } finally {
        aiBusyRef.current = false;
      }
    },
    [pushLog]
  );

  // Mantiene sincronizados estado de juego y mezcla de audio.
  const setStatusWithMusic = useCallback(async (nextStatus) => {
    statusRef.current = nextStatus;
    setStatus(nextStatus);
    await audioService.setMusicByStatus(nextStatus);
  }, []);

  const applyEvent = useCallback(
    async (event, movementSample) => {
      if (!event) {
        return;
      }

      currentEventRef.current = event;
      setCurrentEvent(event);
      pushLog(`${event.title}: ${event.text}`);

      const nextStatus = event.forceStatus || statusRef.current;
      await setStatusWithMusic(event.musicMode || nextStatus);

      if (event.effectSound) {
        const direction = sideByHeading(movementSample?.coords?.heading);
        await audioService.playEffect(event.effectSound, direction);
      }

      if (event.forceStatus === MISSION_STATUS.DANGER || event.type === "choice") {
        speakRadioLine(event.title);
      }
    },
    [pushLog, setStatusWithMusic, speakRadioLine]
  );

  const stopLocationWatch = useCallback(() => {
    if (locationWatchRef.current) {
      locationWatchRef.current.remove();
      locationWatchRef.current = null;
    }
  }, []);

  const stopSimulator = useCallback(() => {
    if (simulatorRef.current) {
      simulatorRef.current.stop();
      simulatorRef.current = null;
    }
  }, []);

  const refreshGeoContext = useCallback(async (coords) => {
    const context = await getGeoContextFromCoords(coords);
    geoContextRef.current = context;
    setGeoContext(context);
  }, []);

  // Convierte cada muestra GPS en velocidad/distancia y evalua eventos.
  const processMovementSample = useCallback(
    (sample) => {
      if (!isRunningRef.current || !sample?.coords) {
        return;
      }

      const timestamp = sample.timestamp || Date.now();
      const coords = {
        latitude: sample.coords.latitude,
        longitude: sample.coords.longitude,
        speed: sample.coords.speed,
        heading: sample.coords.heading
      };

      let deltaMeters = 0;
      let speedMs = Number.isFinite(coords.speed) && coords.speed >= 0 ? coords.speed : 0;

      if (lastPositionRef.current) {
        deltaMeters = haversineMeters(lastPositionRef.current.coords, coords);
        const deltaSec = (timestamp - lastPositionRef.current.timestamp) / 1000;
        if ((!Number.isFinite(speedMs) || speedMs < 0.2) && deltaSec > 0.5) {
          speedMs = deltaMeters / deltaSec;
        }
      }

      lastPositionRef.current = { coords, timestamp };
      if (deltaMeters > 0.6) {
        distanceRef.current += deltaMeters;
        setDistanceMeters(distanceRef.current);
      }

      const rawSpeedKmh = Math.max(0, speedMs * 3.6);
      const smoothedSpeed =
        speedRef.current === 0 ? rawSpeedKmh : speedRef.current * 0.55 + rawSpeedKmh * 0.45;
      speedRef.current = smoothedSpeed;
      setSpeedKmh(smoothedSpeed);

      if (smoothedSpeed > 1) {
        lastMovementAtRef.current = timestamp;
      }

      if (timestamp - lastGeoRefreshAtRef.current >= 20000) {
        lastGeoRefreshAtRef.current = timestamp;
        refreshGeoContext(coords);
      }

      const speedEvent = evaluateSpeedState({
        speedKmh: smoothedSpeed,
        currentStatus: statusRef.current,
        locationLabel: geoContextRef.current.label
      });
      if (speedEvent) {
        applyEvent(speedEvent, sample);
        return;
      }

      const dynamicTrigger = shouldTriggerDynamicEvent({
        nowMs: timestamp,
        lastEventAtMs: lastEventMetaRef.current.atMs,
        totalDistanceMeters: distanceRef.current,
        lastEventDistanceMeters: lastEventMetaRef.current.distance
      });

      if (dynamicTrigger) {
        const locationEvent = buildLocationEvent({
          geoContext: geoContextRef.current,
          speedKmh: smoothedSpeed,
          elapsedSec: elapsedRef.current,
          currentStatus: statusRef.current
        });
        lastEventMetaRef.current = {
          atMs: timestamp,
          distance: distanceRef.current
        };
        applyEvent(locationEvent, sample);
      }
    },
    [applyEvent, refreshGeoContext]
  );

  // Activa ruta simulada cuando no hay movimiento real o para testing manual.
  const startSimulator = useCallback(() => {
    stopLocationWatch();

    const anchor = lastPositionRef.current?.coords || DEFAULT_COORDS;
    const simulator = createGpsSimulator({
      startCoords: anchor,
      onTick: processMovementSample
    });
    simulator.start();
    simulatorRef.current = simulator;
    pushLog("Modo testing activo: GPS simulado.");
  }, [processMovementSample, pushLog, stopLocationWatch]);

  // Activa GPS real con permisos y fallback automatico a simulacion.
  const startRealLocation = useCallback(async () => {
    stopSimulator();

    try {
      const currentPermission = await Location.getForegroundPermissionsAsync();
      let statusResult = currentPermission.status;
      if (statusResult !== "granted") {
        const requested = await Location.requestForegroundPermissionsAsync();
        statusResult = requested.status;
      }

      setPermissionState(statusResult);
      if (statusResult !== "granted") {
        pushLog("Permiso GPS denegado. Se habilita modo testing.");
        testingModeRef.current = true;
        setTestingMode(true);
        startSimulator();
        return;
      }

      locationWatchRef.current = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.BestForNavigation,
          distanceInterval: 2,
          timeInterval: 2000,
          mayShowUserSettingsDialog: true
        },
        (location) => processMovementSample(location)
      );

      pushLog("GPS real activo.");
    } catch (_error) {
      pushLog("Error activando GPS real. Cambiando a testing.");
      testingModeRef.current = true;
      setTestingMode(true);
      startSimulator();
    }
  }, [processMovementSample, pushLog, startSimulator, stopSimulator]);

  const clearTimers = useCallback(() => {
    if (clockTimerRef.current) {
      clearInterval(clockTimerRef.current);
      clockTimerRef.current = null;
    }
    if (aiTimerRef.current) {
      clearInterval(aiTimerRef.current);
      aiTimerRef.current = null;
    }
    if (noMovementTimerRef.current) {
      clearInterval(noMovementTimerRef.current);
      noMovementTimerRef.current = null;
    }
  }, []);

  // Inicializa estado de mision, audio y fuentes de ubicacion.
  const startMission = useCallback(async () => {
    if (isRunningRef.current) {
      return;
    }

    isRunningRef.current = true;
    setIsRunning(true);
    statusRef.current = MISSION_STATUS.SAFE;
    setStatus(MISSION_STATUS.SAFE);
    setSpeedKmh(0);
    speedRef.current = 0;
    setDistanceMeters(0);
    distanceRef.current = 0;
    setElapsedSec(0);
    elapsedRef.current = 0;
    setCurrentEvent(null);
    currentEventRef.current = null;
    setGeoContext(createUnknownGeoContext());
    geoContextRef.current = createUnknownGeoContext();
    lastPositionRef.current = null;
    lastMovementAtRef.current = Date.now();
    lastGeoRefreshAtRef.current = 0;
    lastEventMetaRef.current = { atMs: 0, distance: 0 };
    setMissionLog([buildLogLine("Mision iniciada.")]);

    try {
      await audioService.initialize();
      await audioService.setMusicByStatus(MISSION_STATUS.SAFE);
    } catch (_error) {
      pushLog("Audio no disponible en este dispositivo. Se continua sin bloqueo.");
    }
    audioService.narrate("Mision iniciada. Mantente en movimiento y escucha la radio.");

    if (testingModeRef.current) {
      startSimulator();
    } else {
      await startRealLocation();
    }

    clockTimerRef.current = setInterval(() => {
      elapsedRef.current += 1;
      setElapsedSec(elapsedRef.current);
    }, 1000);

    aiTimerRef.current = setInterval(() => {
      speakRadioLine();
    }, 35000);

    noMovementTimerRef.current = setInterval(() => {
      if (!isRunningRef.current || testingModeRef.current) {
        return;
      }
      const idleMs = Date.now() - lastMovementAtRef.current;
      if (idleMs > 30000) {
        testingModeRef.current = true;
        setTestingMode(true);
        pushLog("Sin movimiento real por 30s. Modo testing activado automatico.");
        startSimulator();
      }
    }, 10000);
  }, [pushLog, speakRadioLine, startRealLocation, startSimulator]);

  // Cierra timers, GPS/simulador y audio sin perder logs.
  const stopMission = useCallback(async () => {
    if (!isRunningRef.current) {
      return;
    }

    isRunningRef.current = false;
    setIsRunning(false);
    clearTimers();
    stopLocationWatch();
    stopSimulator();
    setCurrentEvent(null);
    currentEventRef.current = null;
    await audioService.stopAll();
    pushLog("Mision detenida.");
  }, [clearTimers, pushLog, stopLocationWatch, stopSimulator]);

  const toggleTestingMode = useCallback(() => {
    const nextMode = !testingModeRef.current;
    testingModeRef.current = nextMode;
    setTestingMode(nextMode);

    if (!isRunningRef.current) {
      pushLog(nextMode ? "Testing listo para la siguiente mision." : "GPS real listo para la siguiente mision.");
      return;
    }

    if (nextMode) {
      startSimulator();
    } else {
      startRealLocation();
    }
  }, [pushLog, startRealLocation, startSimulator]);

  // Resuelve decisiones "arriesgarse o escapar" de eventos tipo juego.
  const chooseDecision = useCallback(
    (choiceId) => {
      if (!currentEventRef.current?.choices) {
        return;
      }

      const outcome = resolveDecision({
        choiceId,
        speedKmh: speedRef.current,
        geoContext: geoContextRef.current
      });

      applyEvent(outcome, {
        coords: { heading: lastPositionRef.current?.coords?.heading }
      });
    },
    [applyEvent]
  );

  useEffect(() => {
    return () => {
      isRunningRef.current = false;
      clearTimers();
      stopLocationWatch();
      stopSimulator();
      audioService.dispose();
    };
  }, [clearTimers, stopLocationWatch, stopSimulator]);

  return {
    isRunning,
    testingMode,
    permissionState,
    status,
    speedKmh,
    distanceMeters,
    elapsedSec,
    geoContext,
    currentEvent,
    missionLog,
    startMission,
    stopMission,
    toggleTestingMode,
    chooseDecision
  };
}
