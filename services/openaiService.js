const OPENAI_ENDPOINT = "https://api.openai.com/v1/responses";
const DEFAULT_MODEL = "gpt-4.1";

function localFallback({ speedKmh, elapsedSec, status, geoLabel }) {
  const minute = Math.max(1, Math.floor(elapsedSec / 60));
  const isDanger = status === "peligro";

  if (isDanger && speedKmh < 6) {
    return `Ritmo bajo detectado en ${geoLabel}. ¡Corre, estan justo detras de ti!`;
  }
  if (isDanger && speedKmh >= 9) {
    return `Buen sprint. Les abriste distancia en minuto ${minute}.`;
  }
  if (speedKmh < 6) {
    return `Acelera un poco mas. Mantente por encima de 6 km/h.`;
  }
  if (speedKmh >= 9) {
    return `Excelente velocidad. Sigue asi y no mires atras.`;
  }
  return `Minuto ${minute}. Mantente alerta, esta zona puede cambiar en segundos.`;
}

function extractOutputText(payload) {
  if (typeof payload?.output_text === "string" && payload.output_text.trim()) {
    return payload.output_text.trim();
  }

  if (!Array.isArray(payload?.output)) {
    return "";
  }

  for (const item of payload.output) {
    if (!Array.isArray(item?.content)) {
      continue;
    }
    for (const content of item.content) {
      if (content?.type === "output_text" && typeof content.text === "string") {
        const value = content.text.trim();
        if (value) {
          return value;
        }
      }
    }
  }

  return "";
}

export async function generateDynamicLine({
  speedKmh,
  elapsedSec,
  status,
  geoLabel,
  lastEventTitle
}) {
  // En prototipo mobile se permite clave en EXPO_PUBLIC_*. En produccion usa backend.
  const apiKey = process.env.EXPO_PUBLIC_OPENAI_API_KEY;
  const model = process.env.EXPO_PUBLIC_OPENAI_MODEL || DEFAULT_MODEL;

  if (!apiKey) {
    return localFallback({ speedKmh, elapsedSec, status, geoLabel });
  }

  try {
    const response = await fetch(OPENAI_ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model,
        max_output_tokens: 70,
        temperature: 0.9,
        input: [
          {
            role: "system",
            content: [
              {
                type: "input_text",
                text:
                  "Eres la radio tactica de un juego de persecucion zombie. Responde en espanol con una sola frase intensa, corta y motivante."
              }
            ]
          },
          {
            role: "user",
            content: [
              {
                type: "input_text",
                text: `Velocidad actual: ${speedKmh.toFixed(1)} km/h. Tiempo: ${elapsedSec}s. Estado: ${status}. Ubicacion: ${geoLabel}. Ultimo evento: ${lastEventTitle || "ninguno"}.`
              }
            ]
          }
        ]
      })
    });

    if (!response.ok) {
      throw new Error(`OpenAI error: HTTP ${response.status}`);
    }

    const payload = await response.json();
    const line = extractOutputText(payload);
    return line || localFallback({ speedKmh, elapsedSec, status, geoLabel });
  } catch (_error) {
    return localFallback({ speedKmh, elapsedSec, status, geoLabel });
  }
}
