/**
 * Pengaturan pemain (volume, kecepatan animasi, intro) — tersimpan di `localStorage`
 * terpisah dari save game, divalidasi Zod v4. Data rusak/asing (termasuk field lama
 * seperti `movementKeys`) dipulihkan/diabaikan tanpa crash. SSR-safe: state awal selalu
 * default; `hydrateSettings()` dipanggil di klien.
 */
import { z } from 'zod';
import { create } from 'zustand';

export const SETTINGS_STORAGE_KEY = 'rantau-tycoon-settings-v1';

export type AnimationSpeed = 'normal' | 'cepat';

/** Intro "Pulang ka Lapau" saat masuk dari lobby ke game. */
export type IntroMode = 'penuh' | 'singkat' | 'mati';

export interface GameSettings {
  musicVolume: number;
  sfxVolume: number;
  animationSpeed: AnimationSpeed;
  introMode: IntroMode;
}

export const DEFAULT_SETTINGS: Readonly<GameSettings> = Object.freeze({
  musicVolume: 70,
  sfxVolume: 80,
  animationSpeed: 'normal',
  introMode: 'penuh',
});

/** Pengali kecepatan animasi Phaser per opsi. */
export const ANIMATION_TIME_SCALE: Record<AnimationSpeed, number> = {
  normal: 1,
  cepat: 1.6,
};

function volumeSchema(fallback: number) {
  return z
    .number()
    .refine((v) => Number.isFinite(v))
    .transform((v) => Math.min(100, Math.max(0, Math.round(v))))
    .catch(fallback);
}

const settingsSchema = z.object({
  musicVolume: volumeSchema(DEFAULT_SETTINGS.musicVolume),
  sfxVolume: volumeSchema(DEFAULT_SETTINGS.sfxVolume),
  animationSpeed: z.enum(['normal', 'cepat']).catch(DEFAULT_SETTINGS.animationSpeed),
  introMode: z.enum(['penuh', 'singkat', 'mati']).catch(DEFAULT_SETTINGS.introMode),
});

/** Validasi + perbaikan per-field. Input non-objek mengembalikan default. */
export function parseSettings(raw: unknown): GameSettings {
  const source = raw !== null && typeof raw === 'object' ? raw : {};
  return settingsSchema.parse(source);
}

function readStoredSettings(): GameSettings {
  if (typeof window === 'undefined') return { ...DEFAULT_SETTINGS };
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (raw === null) return { ...DEFAULT_SETTINGS };
    return parseSettings(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function writeStoredSettings(settings: GameSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Kuota penuh / mode privat: pengaturan tetap berlaku di sesi ini.
  }
}

export interface SettingsActions {
  setMusicVolume: (value: number) => void;
  setSfxVolume: (value: number) => void;
  setAnimationSpeed: (value: AnimationSpeed) => void;
  setIntroMode: (value: IntroMode) => void;
  hydrateSettings: () => void;
  resetSettings: () => void;
}

export type SettingsStore = GameSettings & SettingsActions;

function pickSettings(state: GameSettings): GameSettings {
  return {
    musicVolume: state.musicVolume,
    sfxVolume: state.sfxVolume,
    animationSpeed: state.animationSpeed,
    introMode: state.introMode,
  };
}

export const useSettingsStore = create<SettingsStore>()((set, get) => {
  const update = (patch: Partial<GameSettings>) => {
    const next = parseSettings({ ...pickSettings(get()), ...patch });
    set(next);
    writeStoredSettings(next);
  };

  return {
    ...DEFAULT_SETTINGS,
    setMusicVolume: (value) => update({ musicVolume: value }),
    setSfxVolume: (value) => update({ sfxVolume: value }),
    setAnimationSpeed: (value) => update({ animationSpeed: value }),
    setIntroMode: (value) => update({ introMode: value }),
    hydrateSettings: () => set(readStoredSettings()),
    resetSettings: () => {
      const defaults = { ...DEFAULT_SETTINGS };
      set(defaults);
      writeStoredSettings(defaults);
    },
  };
});
