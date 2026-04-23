const EARTH_METERS_PER_LAT = 111320;

function metersToLat(meters) {
  return meters / EARTH_METERS_PER_LAT;
}

function metersToLng(meters, latitude) {
  return meters / (EARTH_METERS_PER_LAT * Math.cos((latitude * Math.PI) / 180));
}

export function createGpsSimulator({
  startCoords,
  onTick,
  intervalMs = 2000
}) {
  let timerId = null;
  let step = 0;
  let current = {
    latitude: startCoords.latitude,
    longitude: startCoords.longitude
  };

  const emitTick = () => {
    step += 1;

    // Movimiento pseudo-realista en trayectoria ondulada para pruebas.
    const angle = step / 4;
    const speedKmh = Math.max(4.2, Math.min(12.5, 7 + Math.sin(angle) * 2.6 + Math.random()));
    const distanceMeters = (speedKmh * 1000 * intervalMs) / (3600 * 1000);
    const northMeters = Math.cos(angle) * distanceMeters;
    const eastMeters = Math.sin(angle * 1.1) * distanceMeters;

    current = {
      latitude: current.latitude + metersToLat(northMeters),
      longitude: current.longitude + metersToLng(eastMeters, current.latitude)
    };

    onTick({
      coords: {
        latitude: current.latitude,
        longitude: current.longitude,
        accuracy: 4,
        speed: speedKmh / 3.6,
        heading: ((angle * 180) / Math.PI) % 360
      },
      mocked: true,
      timestamp: Date.now()
    });
  };

  return {
    start() {
      if (timerId) {
        return;
      }
      timerId = setInterval(emitTick, intervalMs);
      emitTick();
    },
    stop() {
      if (timerId) {
        clearInterval(timerId);
        timerId = null;
      }
    },
    setAnchor(coords) {
      current = {
        latitude: coords.latitude,
        longitude: coords.longitude
      };
      step = 0;
    }
  };
}
