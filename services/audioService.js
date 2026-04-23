import { Audio } from "expo-av";
import * as Speech from "expo-speech";
import { MISSION_STATUS } from "./eventService";

const SAMPLE_TRACK = "https://d23dyxeqlo5psv.cloudfront.net/bach.mp3";

const TRACKS = {
  ambientSafe: { uri: SAMPLE_TRACK },
  ambientDanger: { uri: SAMPLE_TRACK },
  zombie: { uri: SAMPLE_TRACK },
  breath: { uri: SAMPLE_TRACK }
};

class MissionAudioService {
  constructor() {
    this.sounds = {};
    this.initialized = false;
  }

  async initialize() {
    if (this.initialized) {
      return;
    }

    await Audio.setAudioModeAsync({
      allowsRecordingIOS: false,
      staysActiveInBackground: false,
      playsInSilentModeIOS: true,
      shouldDuckAndroid: true
    });

    await this.preloadSound("ambientSafe", TRACKS.ambientSafe, {
      isLooping: true,
      shouldPlay: false,
      volume: 0.22,
      rate: 0.92
    });

    await this.preloadSound("ambientDanger", TRACKS.ambientDanger, {
      isLooping: true,
      shouldPlay: false,
      volume: 0.4,
      rate: 1.12
    });

    await this.preloadSound("zombie", TRACKS.zombie, {
      isLooping: false,
      shouldPlay: false,
      volume: 0.75,
      rate: 1.18
    });

    await this.preloadSound("breath", TRACKS.breath, {
      isLooping: false,
      shouldPlay: false,
      volume: 0.55,
      rate: 0.86
    });

    this.initialized = true;
  }

  async preloadSound(key, source, initialStatus) {
    try {
      const { sound } = await Audio.Sound.createAsync(source, initialStatus);
      this.sounds[key] = sound;
    } catch (_error) {
      this.sounds[key] = null;
    }
  }

  async setMusicByStatus(status) {
    if (!this.initialized) {
      await this.initialize();
    }

    const safe = this.sounds.ambientSafe;
    const danger = this.sounds.ambientDanger;

    if (status === MISSION_STATUS.DANGER) {
      if (safe) {
        await safe.setStatusAsync({ shouldPlay: true, volume: 0.12 });
      }
      if (danger) {
        await danger.setStatusAsync({ shouldPlay: true, volume: 0.42 });
      }
      return;
    }

    if (safe) {
      await safe.setStatusAsync({ shouldPlay: true, volume: 0.24 });
    }
    if (danger) {
      await danger.setStatusAsync({ shouldPlay: false, volume: 0 });
    }
  }

  async playEffect(effectName, direction = "center") {
    const sound = this.sounds[effectName];
    if (!sound) {
      return;
    }

    // audioPan permite simular "izquierda/derecha" en plataformas compatibles.
    const pan = direction === "left" ? -1 : direction === "right" ? 1 : 0;

    try {
      await sound.stopAsync();
    } catch (_error) {
      // Ignorar: puede no estar reproduciendose.
    }

    try {
      await sound.setPositionAsync(0);
      await sound.setStatusAsync({
        shouldPlay: false,
        audioPan: pan
      });
    } catch (_error) {
      await sound.setStatusAsync({ shouldPlay: false });
    }

    try {
      await sound.playAsync();
    } catch (_error) {
      // Ignorar: si falla un efecto, la mision no se interrumpe.
    }
  }

  narrate(text) {
    if (!text) {
      return;
    }

    Speech.stop();
    Speech.speak(text, {
      language: "es-CO",
      pitch: 1.05,
      rate: 0.95
    });
  }

  async stopAll() {
    const entries = Object.values(this.sounds).filter(Boolean);
    for (const sound of entries) {
      try {
        await sound.stopAsync();
      } catch (_error) {
        // Ignorar.
      }
    }
    Speech.stop();
  }

  async dispose() {
    const entries = Object.values(this.sounds).filter(Boolean);
    for (const sound of entries) {
      try {
        await sound.unloadAsync();
      } catch (_error) {
        // Ignorar.
      }
    }
    this.sounds = {};
    this.initialized = false;
  }
}

export const audioService = new MissionAudioService();
