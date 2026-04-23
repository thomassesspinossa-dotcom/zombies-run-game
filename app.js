const SETTINGS = {
  defaultCenter: { lat: 4.60971, lng: -74.08175 },
  tickMs: 1000,
  spawnMs: 15000,
  needIntervalMs: 25000,
  starvationDamage: 12,
  biteDistanceMeters: 9,
  biteCooldownMs: 2600,
  collectPhotoRadiusMeters: 34,
  collectDirectRadiusMeters: 8,
  initialZombies: 4,
  initialItems: 4,
  maxItems: 8,
  zombieSpawnRangeMeters: [90, 220],
  itemSpawnRangeMeters: [30, 170],
  zombieSpeedRange: [1.15, 2.4],
  requestTimeoutMs: 5500,
  routeRefreshMs: 6200,
  minTargetShiftForNewRoute: 8,
  maxRoutePoints: 220,
  routeRequestThrottleMs: 1200,
  maxAccuracyForBite: 35,
  poorAccuracyThreshold: 45
};

const ITEM_TYPES = ["agua", "comida", "botiquin", "bateria"];

const LEAFLET_CSS_CANDIDATES = [
  "https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css",
  "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"
];

const LEAFLET_JS_CANDIDATES = [
  "https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js",
  "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"
];

const TILE_PROVIDERS = [
  {
    name: "OpenStreetMap",
    url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
  },
  {
    name: "OpenStreetMap HOT",
    url: "https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png"
  },
  {
    name: "Carto Light",
    url: "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png"
  }
];

const state = {
  map: null,
  icons: null,
  currentPosition: null,
  manualPinPosition: null,
  accuracyMeters: null,
  playerMarker: null,
  playerAura: null,
  accuracyCircle: null,
  watchId: null,
  indoorMode: false,
  initializedAroundPlayer: false,
  mobileReady: false,
  alive: true,
  gameStarted: false,
  startTimestamp: null,
  timeSurvivedSec: 0,
  health: 100,
  supplies: 2,
  zombies: [],
  items: [],
  lastZombieId: 0,
  lastItemId: 0,
  lastBiteAt: 0,
  nextNeedAt: null,
  tickTimer: null,
  spawnTimer: null,
  cameraStream: null,
  cameraMode: null,
  pendingItemId: null,
  pendingItemKind: null,
  lastRoutingIssueAt: 0,
  bootError: null,
  mapReady: false,
  tileLayer: null,
  tileProviderIndex: 0,
  tileErrorCount: 0
};

const ui = {};

document.addEventListener("DOMContentLoaded", async () => {
  cacheUi();
  bindEvents();
  detectMobileContext();
  refreshHud();
  updateStatus("Cargando mapa...");
  ui.missionText.textContent = "Espera un momento mientras inicia el mapa.";
  await bootstrapMap();
  logEvent("Esta version es movil, con GPS real y rutas en calle.");
});

async function bootstrapMap() {
  const leafletReady = await ensureLeafletReady();
  if (!leafletReady) {
    showBootError(
      "No pude cargar el mapa. Revisa internet del celular y abre por HTTPS."
    );
    return;
  }

  try {
    initMap();
    state.mapReady = true;
    updateStatus("Mapa cargado. Pulsa iniciar.");
    refreshMission();
  } catch (_error) {
    showBootError(
      "Error iniciando el mapa. Revisa navegador o abre en Chrome/Firefox."
    );
  }
}

async function ensureLeafletReady() {
  if (window.L) {
    return true;
  }

  for (const href of LEAFLET_CSS_CANDIDATES) {
    try {
      await withTimeout(loadStylesheet(href), 3500);
      break;
    } catch (_error) {
      // Try next stylesheet CDN.
    }
  }

  for (const src of LEAFLET_JS_CANDIDATES) {
    try {
      await withTimeout(loadScript(src), 4000);
      if (window.L) {
        return true;
      }
    } catch (_error) {
      // Try next script CDN.
    }
  }

  return Boolean(window.L);
}

function loadStylesheet(href) {
  return new Promise((resolve, reject) => {
    const loadedLeafletCss = Array.from(
      document.querySelectorAll('link[rel="stylesheet"][data-leaflet-ready="1"]')
    ).find((entry) => entry.href && entry.href.includes("leaflet"));

    if (loadedLeafletCss) {
      resolve();
      return;
    }

    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    link.onload = () => {
      link.dataset.leafletReady = "1";
      resolve();
    };
    link.onerror = () => reject(new Error(`No se pudo cargar ${href}`));
    document.head.appendChild(link);
  });
}

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const alreadyLoaded = Array.from(document.querySelectorAll("script")).some(
      (entry) => entry.src && entry.src.includes("leaflet")
    );

    if (alreadyLoaded && window.L) {
      resolve();
      return;
    }

    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error(`No se pudo cargar ${src}`));
    document.head.appendChild(script);
  });
}

function withTimeout(promise, timeoutMs) {
  return new Promise((resolve, reject) => {
    const timerId = setTimeout(() => reject(new Error("Timeout de carga")), timeoutMs);
    promise
      .then((value) => {
        clearTimeout(timerId);
        resolve(value);
      })
      .catch((error) => {
        clearTimeout(timerId);
        reject(error);
      });
  });
}

function cacheUi() {
  ui.statusText = document.getElementById("statusText");
  ui.missionText = document.getElementById("missionText");
  ui.healthText = document.getElementById("healthText");
  ui.suppliesText = document.getElementById("suppliesText");
  ui.zombiesText = document.getElementById("zombiesText");
  ui.timeText = document.getElementById("timeText");
  ui.accuracyText = document.getElementById("accuracyText");
  ui.modeText = document.getElementById("modeText");
  ui.startBtn = document.getElementById("startBtn");
  ui.collectBtn = document.getElementById("collectBtn");
  ui.useSupplyBtn = document.getElementById("useSupplyBtn");
  ui.centerBtn = document.getElementById("centerBtn");
  ui.indoorBtn = document.getElementById("indoorBtn");
  ui.restartBtn = document.getElementById("restartBtn");
  ui.togglePanelBtn = document.getElementById("togglePanelBtn");
  ui.logPanel = document.getElementById("logPanel");
  ui.eventLog = document.getElementById("eventLog");
  ui.mobileOverlay = document.getElementById("mobileOverlay");
  ui.photoInput = document.getElementById("photoInput");
  ui.cameraModal = document.getElementById("cameraModal");
  ui.cameraTitle = document.getElementById("cameraTitle");
  ui.cameraPreview = document.getElementById("cameraPreview");
  ui.cameraCanvas = document.getElementById("cameraCanvas");
  ui.snapBtn = document.getElementById("snapBtn");
  ui.uploadBtn = document.getElementById("uploadBtn");
  ui.closeCameraBtn = document.getElementById("closeCameraBtn");
}

function initMap() {
  state.map = L.map("map", { zoomControl: false, preferCanvas: true }).setView(
    [SETTINGS.defaultCenter.lat, SETTINGS.defaultCenter.lng],
    16
  );

  attachTileLayer(0);

  L.control.zoom({ position: "bottomright" }).addTo(state.map);
  state.icons = createIcons();

  state.map.on("click", (event) => {
    if (!state.alive || !state.indoorMode) {
      return;
    }

    state.manualPinPosition = { lat: event.latlng.lat, lng: event.latlng.lng };
    updatePlayerPosition(event.latlng);
    updateStatus("Punto interior ajustado manualmente.");
    logEvent("Punto interior actualizado.");
    refreshMission();
  });

  // Ensure correct render after mobile browser UI settles.
  setTimeout(() => state.map.invalidateSize(), 250);
  window.addEventListener("resize", () => state.map.invalidateSize());
  window.addEventListener("orientationchange", () => {
    setTimeout(() => state.map.invalidateSize(), 250);
  });
}

function attachTileLayer(providerIndex) {
  state.tileProviderIndex = providerIndex;
  state.tileErrorCount = 0;

  if (state.tileLayer) {
    state.map.removeLayer(state.tileLayer);
  }

  const provider = TILE_PROVIDERS[providerIndex];
  state.tileLayer = L.tileLayer(provider.url, {
    attribution: "&copy; OpenStreetMap contributors &copy; CARTO",
    maxZoom: 20
  }).addTo(state.map);

  state.tileLayer.on("tileerror", () => {
    state.tileErrorCount += 1;
    if (state.tileErrorCount < 8) {
      return;
    }

    if (state.tileProviderIndex < TILE_PROVIDERS.length - 1) {
      const nextIndex = state.tileProviderIndex + 1;
      attachTileLayer(nextIndex);
      logEvent(`Cambio de mapa base: ${TILE_PROVIDERS[nextIndex].name}.`);
      updateStatus("Cambiando proveedor de mapa para recuperar señal.");
      return;
    }

    showBootError(
      "No pude descargar tiles del mapa. Revisa datos moviles/WiFi y recarga."
    );
  });
}

function createIcons() {
  return {
    player: L.divIcon({
      className: "player-pin",
      html: '<div class="dot"></div>',
      iconSize: [22, 22],
      iconAnchor: [11, 11]
    }),
    zombie: L.divIcon({
      className: "zombie-pin",
      html: '<div class="dot"></div>',
      iconSize: [18, 18],
      iconAnchor: [9, 9]
    }),
    item: L.divIcon({
      className: "item-pin",
      html: '<div class="dot"></div>',
      iconSize: [16, 16],
      iconAnchor: [8, 8]
    })
  };
}

function bindEvents() {
  ui.startBtn.addEventListener("click", startGame);
  ui.collectBtn.addEventListener("click", onCollectClick);
  ui.useSupplyBtn.addEventListener("click", useSupply);
  ui.centerBtn.addEventListener("click", centerOnPlayer);
  ui.indoorBtn.addEventListener("click", toggleIndoorMode);
  ui.restartBtn.addEventListener("click", () => openCamera("revive"));
  ui.togglePanelBtn.addEventListener("click", () => ui.logPanel.classList.toggle("hidden"));
  ui.snapBtn.addEventListener("click", captureFromCamera);
  ui.uploadBtn.addEventListener("click", () => ui.photoInput.click());
  ui.closeCameraBtn.addEventListener("click", closeCamera);
  ui.photoInput.addEventListener("change", handlePhotoUpload);
  window.addEventListener("beforeunload", cleanup);
}

function detectMobileContext() {
  state.mobileReady = isLikelyMobile();

  if (!state.mobileReady) {
    // Do not hard-block to avoid false negatives from browsers in desktop mode.
    ui.mobileOverlay.classList.add("hidden");
    ui.startBtn.disabled = false;
    updateStatus("Recomendado en celular, pero puedes probar aqui.");
    ui.missionText.textContent = "Si estas en telefono, desactiva 'Sitio de escritorio'.";
    return;
  }

  ui.mobileOverlay.classList.add("hidden");
  updateStatus("Listo. Pulsa iniciar y camina con tu celular.");
  ui.missionText.textContent = "Tu personaje se movera con tu GPS real.";
}

function isLikelyMobile() {
  const ua = navigator.userAgent || "";
  const uaMatch = /Android|iPhone|iPad|iPod|Mobile|Windows Phone|Opera Mini/i.test(ua);
  const touchMatch = navigator.maxTouchPoints > 1 && window.innerWidth < 1100;
  return uaMatch || touchMatch;
}

function startGame() {
  if (state.gameStarted) {
    return;
  }

  if (!state.mapReady || !state.map) {
    updateStatus("El mapa aun no esta listo.");
    logEvent("Espera a que cargue el mapa y vuelve a intentar.");
    return;
  }

  if (!isSecureContext && location.hostname !== "localhost" && location.hostname !== "127.0.0.1") {
    updateStatus("Sin HTTPS, GPS/camara pueden fallar.");
    logEvent("Recomendado abrir con HTTPS para permisos completos.");
  }

  state.gameStarted = true;
  state.alive = true;
  state.startTimestamp = Date.now();
  state.nextNeedAt = Date.now() + SETTINGS.needIntervalMs;
  ui.startBtn.disabled = true;

  updateStatus("Buscando tu posicion real...");
  logEvent("Permite geolocalizacion para mover al personaje al caminar.");

  if (!navigator.geolocation) {
    updateStatus("Este navegador no soporta geolocalizacion.");
    return;
  }

  state.watchId = navigator.geolocation.watchPosition(
    onGeolocationSuccess,
    onGeolocationError,
    { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
  );

  state.tickTimer = setInterval(gameTick, SETTINGS.tickMs);
  state.spawnTimer = setInterval(spawnWave, SETTINGS.spawnMs);
}

function onGeolocationSuccess(position) {
  state.accuracyMeters = Number.isFinite(position.coords.accuracy)
    ? position.coords.accuracy
    : null;

  if (state.indoorMode && state.manualPinPosition) {
    const manual = L.latLng(state.manualPinPosition.lat, state.manualPinPosition.lng);
    updateAccuracyCircle(manual);
    refreshHud();
    return;
  }

  const latlng = L.latLng(position.coords.latitude, position.coords.longitude);
  updatePlayerPosition(latlng);

  if (!state.initializedAroundPlayer) {
    state.initializedAroundPlayer = true;
    state.map.setView(latlng, 18);
    spawnInitialWave();
    updateStatus("GPS activo. Camina en la vida real.");
    logEvent("Partida iniciada con GPS real.");
  }

  if (state.accuracyMeters !== null && state.accuracyMeters > SETTINGS.poorAccuracyThreshold) {
    ui.missionText.textContent = "GPS debil. Si estas en casa, activa modo interior.";
  }

  refreshHud();
}

function onGeolocationError(error) {
  if (error && error.code === error.PERMISSION_DENIED) {
    updateStatus("Sin permiso de ubicacion no se puede jugar.");
    logEvent("Debes permitir ubicacion para moverte en tiempo real.");
    return;
  }

  updateStatus("No pude obtener tu ubicacion. Revisa GPS del celular.");
}

function toggleIndoorMode() {
  if (!state.gameStarted) {
    return;
  }

  state.indoorMode = !state.indoorMode;
  state.manualPinPosition = null;
  ui.indoorBtn.textContent = state.indoorMode ? "Salir interior" : "Modo interior";

  if (state.indoorMode) {
    updateStatus("Modo interior activo: toca el mapa donde estas.");
    logEvent("Modo interior activado.");
  } else {
    updateStatus("Modo GPS real activo.");
    logEvent("Modo interior desactivado.");
  }

  refreshMission();
  refreshHud();
}

function updatePlayerPosition(latlng) {
  state.currentPosition = { lat: latlng.lat, lng: latlng.lng };

  if (!state.playerMarker) {
    state.playerMarker = L.marker(latlng, {
      icon: state.icons.player,
      zIndexOffset: 1200
    }).addTo(state.map);

    state.playerAura = L.circle(latlng, {
      radius: 20,
      color: "#2a9d8f",
      fillColor: "#2a9d8f",
      fillOpacity: 0.22,
      weight: 1
    }).addTo(state.map);
  } else {
    state.playerMarker.setLatLng(latlng);
    state.playerAura.setLatLng(latlng);
  }

  const auraRadius = Math.max(12, Math.min(38, (state.accuracyMeters || 14) * 0.4));
  state.playerAura.setRadius(auraRadius);

  updateAccuracyCircle(latlng);
  refreshMission();
}

function updateAccuracyCircle(latlng) {
  if (state.accuracyMeters === null) {
    if (state.accuracyCircle) {
      state.map.removeLayer(state.accuracyCircle);
      state.accuracyCircle = null;
    }
    return;
  }

  if (!state.accuracyCircle) {
    state.accuracyCircle = L.circle(latlng, {
      radius: Math.max(6, state.accuracyMeters),
      color: "#1d6d8b",
      dashArray: "5 6",
      fillColor: "#1d6d8b",
      fillOpacity: 0.08,
      weight: 1
    }).addTo(state.map);
  } else {
    state.accuracyCircle.setLatLng(latlng);
    state.accuracyCircle.setRadius(Math.max(6, state.accuracyMeters));
  }
}

function spawnInitialWave() {
  for (let i = 0; i < SETTINGS.initialZombies; i += 1) {
    spawnZombie();
  }

  for (let i = 0; i < SETTINGS.initialItems; i += 1) {
    spawnItem();
  }
}

function spawnWave() {
  if (!state.alive || !getPlayerPoint()) {
    return;
  }

  spawnZombie();
  if (Math.random() > 0.35) {
    spawnItem();
  }
  logEvent("Nueva amenaza detectada.");
}

function spawnZombie() {
  const playerPoint = getPlayerPoint();
  if (!playerPoint) {
    return;
  }

  const point = randomPointAround(
    playerPoint,
    SETTINGS.zombieSpawnRangeMeters[0],
    SETTINGS.zombieSpawnRangeMeters[1]
  );

  const speed =
    randomBetween(SETTINGS.zombieSpeedRange[0], SETTINGS.zombieSpeedRange[1]) +
    Math.min(0.9, state.timeSurvivedSec / 260);

  const marker = L.marker([point.lat, point.lng], {
    icon: state.icons.zombie,
    zIndexOffset: 900
  }).addTo(state.map);

  const zombie = {
    id: ++state.lastZombieId,
    lat: point.lat,
    lng: point.lng,
    speed,
    marker,
    routePoints: [],
    routeIndex: 0,
    lastRouteAt: 0,
    nextRouteAllowedAt: 0,
    lastRouteTarget: null,
    routing: false
  };

  state.zombies.push(zombie);
  routeZombieToTarget(zombie, playerPoint, true);
}

function spawnItem() {
  const playerPoint = getPlayerPoint();
  if (!playerPoint || state.items.length >= SETTINGS.maxItems) {
    return;
  }

  const point = randomPointAround(
    playerPoint,
    SETTINGS.itemSpawnRangeMeters[0],
    SETTINGS.itemSpawnRangeMeters[1]
  );

  const kind = ITEM_TYPES[Math.floor(Math.random() * ITEM_TYPES.length)];
  const marker = L.marker([point.lat, point.lng], {
    icon: state.icons.item,
    zIndexOffset: 700
  }).addTo(state.map);
  marker.bindTooltip(`Recurso: ${kind}`, { direction: "top", offset: [0, -9] });

  const item = {
    id: ++state.lastItemId,
    kind,
    lat: point.lat,
    lng: point.lng,
    marker
  };
  state.items.push(item);
  snapItemToWalkable(item);
}

async function snapItemToWalkable(item) {
  const snapped = await snapPointToWalkable({ lat: item.lat, lng: item.lng });
  if (!snapped) {
    return;
  }

  const current = state.items.find((entry) => entry.id === item.id);
  if (!current) {
    return;
  }

  current.lat = snapped.lat;
  current.lng = snapped.lng;
  current.marker.setLatLng([snapped.lat, snapped.lng]);
}

function gameTick() {
  if (!state.gameStarted) {
    return;
  }

  state.timeSurvivedSec = Math.floor((Date.now() - state.startTimestamp) / 1000);

  if (!state.alive || !getPlayerPoint()) {
    refreshHud();
    return;
  }

  moveZombies();
  consumeSuppliesOverTime();
  refreshMission();
  refreshHud();
}

function moveZombies() {
  const playerPoint = getPlayerPoint();
  if (!playerPoint) {
    return;
  }

  state.zombies.forEach((zombie) => {
    maybeRefreshZombieRoute(zombie, playerPoint);
    moveZombieAlongRoute(zombie, zombie.speed * (SETTINGS.tickMs / 1000));

    const distance = state.map.distance(
      [zombie.lat, zombie.lng],
      [playerPoint.lat, playerPoint.lng]
    );

    if (distance <= SETTINGS.biteDistanceMeters) {
      applyBite();
    }
  });
}

function maybeRefreshZombieRoute(zombie, targetPoint) {
  const now = Date.now();
  if (zombie.routing || now < zombie.nextRouteAllowedAt) {
    return;
  }

  const noRoute = zombie.routePoints.length < 2 || zombie.routeIndex >= zombie.routePoints.length;
  const stale = now - zombie.lastRouteAt >= SETTINGS.routeRefreshMs;
  const targetMoved =
    !zombie.lastRouteTarget ||
    state.map.distance(
      [zombie.lastRouteTarget.lat, zombie.lastRouteTarget.lng],
      [targetPoint.lat, targetPoint.lng]
    ) >= SETTINGS.minTargetShiftForNewRoute;

  if (noRoute || (stale && targetMoved)) {
    routeZombieToTarget(zombie, targetPoint, noRoute);
  }
}

function moveZombieAlongRoute(zombie, stepMeters) {
  if (zombie.routePoints.length < 2 || zombie.routeIndex >= zombie.routePoints.length) {
    return;
  }

  let remaining = stepMeters;

  while (remaining > 0 && zombie.routeIndex < zombie.routePoints.length) {
    const nextPoint = zombie.routePoints[zombie.routeIndex];
    const segmentDistance = state.map.distance(
      [zombie.lat, zombie.lng],
      [nextPoint.lat, nextPoint.lng]
    );

    if (segmentDistance < 0.8) {
      zombie.routeIndex += 1;
      continue;
    }

    if (remaining >= segmentDistance) {
      zombie.lat = nextPoint.lat;
      zombie.lng = nextPoint.lng;
      zombie.routeIndex += 1;
      remaining -= segmentDistance;
      continue;
    }

    const ratio = remaining / segmentDistance;
    zombie.lat += (nextPoint.lat - zombie.lat) * ratio;
    zombie.lng += (nextPoint.lng - zombie.lng) * ratio;
    remaining = 0;
  }

  zombie.marker.setLatLng([zombie.lat, zombie.lng]);
}

async function routeZombieToTarget(zombie, targetPoint, forceRelock) {
  if (!targetPoint || zombie.routing) {
    return;
  }

  zombie.routing = true;
  zombie.nextRouteAllowedAt = Date.now() + SETTINGS.routeRequestThrottleMs;

  const from = { lat: zombie.lat, lng: zombie.lng };
  const routeUrl =
    "https://router.project-osrm.org/route/v1/foot/" +
    `${toOsrmPoint(from)};${toOsrmPoint(targetPoint)}` +
    "?overview=full&geometries=geojson&steps=false";

  try {
    const data = await fetchJsonWithTimeout(routeUrl, SETTINGS.requestTimeoutMs);
    if (!state.zombies.some((candidate) => candidate.id === zombie.id)) {
      return;
    }

    const coordinates =
      data &&
      data.code === "Ok" &&
      Array.isArray(data.routes) &&
      data.routes[0] &&
      data.routes[0].geometry &&
      Array.isArray(data.routes[0].geometry.coordinates)
        ? data.routes[0].geometry.coordinates
        : null;

    if (!coordinates || coordinates.length < 2) {
      zombie.routePoints = [];
      zombie.routeIndex = 0;
      zombie.lastRouteAt = Date.now();
      return;
    }

    const points = coordinates
      .slice(0, SETTINGS.maxRoutePoints)
      .map((coord) => ({ lng: coord[0], lat: coord[1] }));

    const firstPoint = points[0];
    const distanceToFirst = state.map.distance(
      [zombie.lat, zombie.lng],
      [firstPoint.lat, firstPoint.lng]
    );

    if (forceRelock || distanceToFirst < 34) {
      zombie.lat = firstPoint.lat;
      zombie.lng = firstPoint.lng;
    }

    zombie.routePoints = points;
    zombie.routeIndex = 1;
    zombie.lastRouteAt = Date.now();
    zombie.lastRouteTarget = { lat: targetPoint.lat, lng: targetPoint.lng };
    zombie.marker.setLatLng([zombie.lat, zombie.lng]);
  } catch (_error) {
    maybeLogRoutingIssue();
  } finally {
    zombie.routing = false;
  }
}

async function snapPointToWalkable(point) {
  const url =
    "https://router.project-osrm.org/nearest/v1/foot/" +
    `${toOsrmPoint(point)}?number=1`;

  try {
    const data = await fetchJsonWithTimeout(url, SETTINGS.requestTimeoutMs);
    if (!data || data.code !== "Ok" || !Array.isArray(data.waypoints) || data.waypoints.length === 0) {
      return null;
    }

    const location = data.waypoints[0].location;
    if (!Array.isArray(location) || location.length < 2) {
      return null;
    }

    return { lng: location[0], lat: location[1] };
  } catch (_error) {
    return null;
  }
}

async function fetchJsonWithTimeout(url, timeoutMs) {
  const controller = new AbortController();
  const timerId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    return await response.json();
  } finally {
    clearTimeout(timerId);
  }
}

function toOsrmPoint(point) {
  return `${Number(point.lng).toFixed(6)},${Number(point.lat).toFixed(6)}`;
}

function maybeLogRoutingIssue() {
  const now = Date.now();
  if (now - state.lastRoutingIssueAt < 20000) {
    return;
  }
  state.lastRoutingIssueAt = now;
  logEvent("No pude recalcular rutas por calle. Revisa internet.");
}

function applyBite() {
  if (
    !state.indoorMode &&
    state.accuracyMeters !== null &&
    state.accuracyMeters > SETTINGS.maxAccuracyForBite
  ) {
    return;
  }

  const now = Date.now();
  if (now - state.lastBiteAt < SETTINGS.biteCooldownMs) {
    return;
  }

  state.lastBiteAt = now;
  const damage = Math.round(randomBetween(16, 27));
  state.health = Math.max(0, state.health - damage);
  updateStatus("Mordida zombie. Reacciona.");
  logEvent(`Un zombie te mordio (-${damage} vida).`);

  if (state.health <= 0) {
    onPlayerDeath();
  }
}

function consumeSuppliesOverTime() {
  if (Date.now() < state.nextNeedAt) {
    return;
  }

  state.nextNeedAt = Date.now() + SETTINGS.needIntervalMs;

  if (state.supplies > 0) {
    state.supplies -= 1;
    logEvent("Consumiste 1 suministro.");
    return;
  }

  state.health = Math.max(0, state.health - SETTINGS.starvationDamage);
  updateStatus("Sin recursos. Recolecta foto o llega al punto.");
  logEvent(`Te debilitaste (-${SETTINGS.starvationDamage}).`);

  if (state.health <= 0) {
    onPlayerDeath();
  }
}

function onCollectClick() {
  if (!state.alive) {
    return;
  }

  const nearest = getNearestItem(SETTINGS.collectPhotoRadiusMeters);
  if (!nearest) {
    updateStatus("No hay recurso cerca. Camina al punto naranja.");
    return;
  }

  if (nearest.distance <= SETTINGS.collectDirectRadiusMeters) {
    collectItem(nearest.item, "Llegaste al punto exacto del recurso.");
    return;
  }

  state.pendingItemId = nearest.item.id;
  state.pendingItemKind = nearest.item.kind;
  openCamera("collect");
}

function getNearestItem(maxDistanceMeters) {
  const playerPoint = getPlayerPoint();
  if (!playerPoint || state.items.length === 0) {
    return null;
  }

  let nearest = null;

  for (const item of state.items) {
    const distance = state.map.distance(
      [playerPoint.lat, playerPoint.lng],
      [item.lat, item.lng]
    );

    if (distance <= maxDistanceMeters && (!nearest || distance < nearest.distance)) {
      nearest = { item, distance };
    }
  }

  return nearest;
}

function collectItem(item, reasonText) {
  if (!item) {
    return;
  }

  state.map.removeLayer(item.marker);
  state.items = state.items.filter((entry) => entry.id !== item.id);
  state.pendingItemId = null;
  state.pendingItemKind = null;

  let gained = 1;
  if (item.kind === "comida") {
    gained = 2;
  }
  if (item.kind === "botiquin") {
    state.health = Math.min(100, state.health + 18);
  }
  state.supplies += gained;

  updateStatus("Recurso conseguido.");
  logEvent(`${reasonText} ${item.kind} +${gained} suministro.`);

  if (state.items.length < 2) {
    spawnItem();
    spawnItem();
  }
}

async function openCamera(mode) {
  state.cameraMode = mode;

  if (mode === "collect") {
    ui.cameraTitle.textContent = `Foto de recurso: ${state.pendingItemKind || "objeto"}`;
  } else {
    ui.cameraTitle.textContent = "Foto para revivir";
  }

  ui.cameraModal.classList.remove("hidden");

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    logEvent("Camara no soportada. Usa subir imagen.");
    return;
  }

  try {
    state.cameraStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: "environment" } },
      audio: false
    });
    ui.cameraPreview.srcObject = state.cameraStream;
    await ui.cameraPreview.play();
  } catch (_error) {
    logEvent("No se pudo abrir camara. Puedes subir imagen.");
  }
}

function captureFromCamera() {
  if (state.cameraStream && ui.cameraPreview.videoWidth > 0) {
    const canvas = ui.cameraCanvas;
    canvas.width = ui.cameraPreview.videoWidth;
    canvas.height = ui.cameraPreview.videoHeight;

    const context = canvas.getContext("2d");
    context.drawImage(ui.cameraPreview, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.82);
    processCapturedPhoto(dataUrl);
    return;
  }

  ui.photoInput.click();
}

function handlePhotoUpload(event) {
  const file = event.target.files && event.target.files[0];
  if (!file) {
    return;
  }

  const reader = new FileReader();
  reader.onload = () => processCapturedPhoto(reader.result);
  reader.readAsDataURL(file);
  ui.photoInput.value = "";
}

function processCapturedPhoto(_imageData) {
  if (state.cameraMode === "collect") {
    resolveCollectPhoto();
  } else if (state.cameraMode === "revive") {
    resolveRevivePhoto();
  }

  closeCamera();
  refreshHud();
}

function resolveCollectPhoto() {
  if (!state.alive) {
    return;
  }

  const target = state.items.find((item) => item.id === state.pendingItemId);
  if (!target) {
    logEvent("Ese recurso ya no esta disponible.");
    return;
  }

  const playerPoint = getPlayerPoint();
  if (!playerPoint) {
    return;
  }

  const distance = state.map.distance(
    [playerPoint.lat, playerPoint.lng],
    [target.lat, target.lng]
  );

  if (distance > SETTINGS.collectPhotoRadiusMeters + 5) {
    logEvent("Foto rechazada: estas muy lejos del recurso.");
    return;
  }

  collectItem(target, `Foto tomada de ${target.kind}.`);
}

function resolveRevivePhoto() {
  if (state.alive) {
    return;
  }

  state.health = 100;
  state.supplies = 2;
  state.alive = true;
  state.nextNeedAt = Date.now() + SETTINGS.needIntervalMs;
  state.lastBiteAt = 0;

  clearZombies();
  for (let i = 0; i < SETTINGS.initialZombies; i += 1) {
    spawnZombie();
  }

  if (state.items.length < SETTINGS.initialItems) {
    for (let i = state.items.length; i < SETTINGS.initialItems; i += 1) {
      spawnItem();
    }
  }

  ui.restartBtn.classList.add("hidden");
  updateStatus("Reviviste. Sigue moviendote con el celular.");
  logEvent("Reinicio completado con foto.");
}

function onPlayerDeath() {
  state.alive = false;
  state.pendingItemId = null;
  state.pendingItemKind = null;
  ui.restartBtn.classList.remove("hidden");
  updateStatus("Moriste. Toma foto para revivir.");
  refreshMission();
  logEvent("Game over.");
}

function useSupply() {
  if (!state.alive || state.supplies <= 0) {
    return;
  }

  state.supplies -= 1;
  state.health = Math.min(100, state.health + 20);
  updateStatus("Usaste suministro.");
  logEvent("Curacion aplicada (+20 vida).");
  refreshHud();
}

function centerOnPlayer() {
  const playerPoint = getPlayerPoint();
  if (!playerPoint) {
    return;
  }
  state.map.setView([playerPoint.lat, playerPoint.lng], 18);
}

function getPlayerPoint() {
  if (state.indoorMode && state.manualPinPosition) {
    return { lat: state.manualPinPosition.lat, lng: state.manualPinPosition.lng };
  }
  if (state.currentPosition) {
    return { lat: state.currentPosition.lat, lng: state.currentPosition.lng };
  }
  return null;
}

function refreshMission() {
  if (!state.alive) {
    ui.missionText.textContent = "Toma una foto para revivir.";
    return;
  }

  if (state.indoorMode && !state.manualPinPosition) {
    ui.missionText.textContent = "Toca el mapa para fijar tu punto dentro de casa.";
    return;
  }

  const nearest = getNearestItem(SETTINGS.collectPhotoRadiusMeters);
  if (!nearest) {
    ui.missionText.textContent = "Camina en la vida real para buscar recursos.";
    return;
  }

  if (nearest.distance <= SETTINGS.collectDirectRadiusMeters) {
    ui.missionText.textContent = `Llegaste a ${nearest.item.kind}. Pulsa recolectar.`;
    return;
  }

  ui.missionText.textContent = `Toma foto de ${nearest.item.kind} o llega al punto exacto.`;
}

function refreshHud() {
  ui.healthText.textContent = String(state.health);
  ui.suppliesText.textContent = String(state.supplies);
  ui.zombiesText.textContent = String(state.zombies.length);
  ui.timeText.textContent = `${state.timeSurvivedSec}s`;
  ui.accuracyText.textContent =
    state.accuracyMeters === null ? "--" : `${Math.round(state.accuracyMeters)}m`;

  if (!state.gameStarted) {
    ui.modeText.textContent = "espera";
  } else {
    ui.modeText.textContent = state.indoorMode ? "interior" : "gps real";
  }
}

function showBootError(message) {
  state.bootError = message;
  updateStatus(message);
  ui.missionText.textContent = "Reintenta en HTTPS y con internet estable.";

  if (ui.mobileOverlay) {
    ui.mobileOverlay.classList.remove("hidden");
    const paragraph = ui.mobileOverlay.querySelector("p");
    if (paragraph) {
      paragraph.textContent = message;
    }
  }

  if (ui.startBtn) {
    ui.startBtn.disabled = true;
  }
}

function updateStatus(text) {
  ui.statusText.textContent = text;
}

function logEvent(text) {
  const item = document.createElement("li");
  const timestamp = new Date().toLocaleTimeString();
  item.textContent = `[${timestamp}] ${text}`;
  ui.eventLog.prepend(item);

  while (ui.eventLog.children.length > 12) {
    ui.eventLog.removeChild(ui.eventLog.lastChild);
  }
}

function closeCamera() {
  ui.cameraModal.classList.add("hidden");
  ui.cameraPreview.srcObject = null;
  stopCameraStream();
}

function stopCameraStream() {
  if (!state.cameraStream) {
    return;
  }
  state.cameraStream.getTracks().forEach((track) => track.stop());
  state.cameraStream = null;
}

function clearZombies() {
  state.zombies.forEach((zombie) => {
    state.map.removeLayer(zombie.marker);
  });
  state.zombies = [];
}

function cleanup() {
  if (state.watchId !== null && navigator.geolocation) {
    navigator.geolocation.clearWatch(state.watchId);
    state.watchId = null;
  }
  if (state.tickTimer) {
    clearInterval(state.tickTimer);
    state.tickTimer = null;
  }
  if (state.spawnTimer) {
    clearInterval(state.spawnTimer);
    state.spawnTimer = null;
  }
  stopCameraStream();
}

function randomBetween(min, max) {
  return min + Math.random() * (max - min);
}

function randomPointAround(origin, minMeters, maxMeters) {
  const distance = randomBetween(minMeters, maxMeters);
  const angle = randomBetween(0, Math.PI * 2);
  const metersNorth = Math.cos(angle) * distance;
  const metersEast = Math.sin(angle) * distance;

  const dLat = metersNorth / 111320;
  const dLng = metersEast / (111320 * Math.cos((origin.lat * Math.PI) / 180));

  return {
    lat: origin.lat + dLat,
    lng: origin.lng + dLng
  };
}
