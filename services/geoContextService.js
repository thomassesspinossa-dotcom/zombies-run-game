import * as Location from "expo-location";

const PARK_PATTERNS = [/parque/i, /park/i, /bosque/i, /jardin/i, /green/i, /plaza/i];
const STREET_PATTERNS = [
  /calle/i,
  /carrera/i,
  /avenida/i,
  /autopista/i,
  /street/i,
  /road/i,
  /highway/i,
  /\bcra\b/i,
  /\bcl\b/i,
  /\bav\b/i
];

export function createUnknownGeoContext() {
  return {
    label: "Ubicacion desconocida",
    zoneType: "unknown",
    isPark: false,
    isStreet: false,
    streetName: "",
    city: ""
  };
}

function composeLabel(place) {
  const firstPart = place.name || place.street || "Area sin nombre";
  const secondPart = place.city || place.subregion || place.region || "";
  return secondPart ? `${firstPart}, ${secondPart}` : firstPart;
}

export async function getGeoContextFromCoords(coords) {
  if (!coords) {
    return createUnknownGeoContext();
  }

  try {
    // Se apoya en geocodificacion inversa para inferir parque/calle reales.
    const reverseList = await Location.reverseGeocodeAsync({
      latitude: coords.latitude,
      longitude: coords.longitude
    });

    const place = Array.isArray(reverseList) ? reverseList[0] : null;
    if (!place) {
      return createUnknownGeoContext();
    }

    const fingerprint = [
      place.name,
      place.street,
      place.district,
      place.subregion,
      place.city,
      place.region
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    const isPark = PARK_PATTERNS.some((pattern) => pattern.test(fingerprint));
    const isStreet =
      Boolean(place.street) || STREET_PATTERNS.some((pattern) => pattern.test(fingerprint));

    return {
      label: composeLabel(place),
      zoneType: isPark ? "park" : isStreet ? "street" : "mixed",
      isPark,
      isStreet,
      streetName: place.street || "",
      city: place.city || place.subregion || place.region || ""
    };
  } catch (_error) {
    return createUnknownGeoContext();
  }
}
