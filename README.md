# Zombie Run Inmersivo (Expo + React Native)

Prototipo funcional de app tipo "Zombies Run" con:

- GPS real para detectar movimiento y velocidad.
- Eventos dinamicos por tiempo/distancia y por contexto de ubicacion (parque/calle).
- Audio inmersivo con narracion + musica de tension + efectos.
- Dialogos dinamicos con OpenAI API (con fallback local si no hay API key).
- Decisiones tipo juego: `arriesgarse` o `escapar`.
- Modo testing con GPS simulado.

## 1) Instalacion en VS Code

1. Abre la carpeta del proyecto en VS Code.
2. Abre una terminal integrada.
3. Instala dependencias:

```bash
npm install
```

4. Si Expo reporta versiones incompatibles, sincroniza:

```bash
npx expo install --fix
```

5. Crea tu archivo `.env` copiando `.env.example`.
6. En `.env` agrega tu clave:

```env
EXPO_PUBLIC_OPENAI_API_KEY=sk-...
EXPO_PUBLIC_OPENAI_MODEL=gpt-4.1
```

Importante: `EXPO_PUBLIC_*` expone variables al cliente. Para produccion, mueve OpenAI a backend.

## 2) Ejecutar en celular

1. Inicia Expo:

```bash
npm run start
```

2. Instala **Expo Go** en tu celular.
3. Escanea el QR que aparece en terminal.
4. Acepta permisos de ubicacion cuando la app lo pida.
5. Pulsa **Iniciar mision**.

## 3) Flujo de juego

1. Si corres lento (`< 6 km/h`) entra en estado `peligro`.
2. Si subes ritmo (`>= 9 km/h`) vuelves a `seguro`.
3. Cada cierto tiempo/distancia se dispara un evento:
   - `Zombies cerca`: sube tension.
   - `Zona segura`: baja tension.
   - `Decision en parque`: arriesgarse o escapar.
4. La radio (OpenAI) genera frases segun velocidad, estado y tiempo de carrera.

## 4) Modo testing (simulacion GPS)

- Boton `Modo testing` activa una ruta simulada con velocidad variable.
- Si no hay movimiento real por 30 segundos, se activa automaticamente.

## 5) Estructura

```text
components/
hooks/
screens/
services/
AppEntry.js
index.js
```

## 6) Notas de audio

El prototipo usa una pista de muestra para simplificar la ejecucion inmediata.
Puedes reemplazar URLs en `services/audioService.js` por tus audios narrativos/musicales reales.
