import { beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_SETTINGS,
  SETTINGS_STORAGE_KEY,
  parseSettings,
  useSettingsStore,
} from '@/lib/settings';

function readStored(): unknown {
  const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
  return raw === null ? null : JSON.parse(raw);
}

describe('settings store (localStorage "rantau-tycoon-settings-v1")', () => {
  beforeEach(() => {
    window.localStorage.clear();
    useSettingsStore.getState().resetSettings();
    window.localStorage.clear();
  });

  it('uses the documented storage key and defaults (without movementKeys)', () => {
    expect(SETTINGS_STORAGE_KEY).toBe('rantau-tycoon-settings-v1');
    expect(DEFAULT_SETTINGS).toEqual({
      musicVolume: 70,
      sfxVolume: 80,
      animationSpeed: 'normal',
      introMode: 'penuh',
    });
    expect('movementKeys' in DEFAULT_SETTINGS).toBe(false);
    const s = useSettingsStore.getState();
    expect(s.musicVolume).toBe(70);
    expect(s.sfxVolume).toBe(80);
    expect(s.animationSpeed).toBe('normal');
    expect('movementKeys' in s).toBe(false);
  });

  it('clamps volumes to 0..100 and rounds to integers', () => {
    const { setMusicVolume, setSfxVolume } = useSettingsStore.getState();
    setMusicVolume(150);
    setSfxVolume(-20);
    expect(useSettingsStore.getState().musicVolume).toBe(100);
    expect(useSettingsStore.getState().sfxVolume).toBe(0);

    setMusicVolume(42.6);
    expect(useSettingsStore.getState().musicVolume).toBe(43);

    setSfxVolume(Number.NaN);
    expect(useSettingsStore.getState().sfxVolume).toBe(DEFAULT_SETTINGS.sfxVolume);
  });

  it('persists every change to localStorage', () => {
    const s = useSettingsStore.getState();
    s.setMusicVolume(25);
    s.setSfxVolume(55);
    s.setAnimationSpeed('cepat');
    s.setIntroMode('singkat');
    expect(readStored()).toEqual({
      musicVolume: 25,
      sfxVolume: 55,
      animationSpeed: 'cepat',
      introMode: 'singkat',
    });
  });

  it('hydrates saved settings from localStorage and ignores legacy movementKeys', () => {
    window.localStorage.setItem(
      SETTINGS_STORAGE_KEY,
      JSON.stringify({ musicVolume: 10, sfxVolume: 20, animationSpeed: 'cepat', movementKeys: 'panah' }),
    );
    expect(() => useSettingsStore.getState().hydrateSettings()).not.toThrow();
    const s = useSettingsStore.getState();
    expect(s.musicVolume).toBe(10);
    expect(s.sfxVolume).toBe(20);
    expect(s.animationSpeed).toBe('cepat');
    expect('movementKeys' in s).toBe(false);
  });

  it('falls back to defaults without crashing when stored data is corrupted', () => {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, '{not json');
    expect(() => useSettingsStore.getState().hydrateSettings()).not.toThrow();
    expect(useSettingsStore.getState().musicVolume).toBe(70);

    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify('oops'));
    useSettingsStore.getState().hydrateSettings();
    expect(useSettingsStore.getState().animationSpeed).toBe('normal');
  });

  it('repairs individual invalid fields while keeping the valid ones and ignoring movementKeys', () => {
    expect(
      parseSettings({ musicVolume: 999, sfxVolume: 'loud', animationSpeed: 'turbo', movementKeys: 'panah' }),
    ).toEqual({ musicVolume: 100, sfxVolume: 80, animationSpeed: 'normal', introMode: 'penuh' });
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
  });

  it('resetSettings restores the defaults', () => {
    useSettingsStore.getState().setMusicVolume(5);
    useSettingsStore.getState().resetSettings();
    expect(useSettingsStore.getState().musicVolume).toBe(70);
    expect(readStored()).toEqual(DEFAULT_SETTINGS);
  });

  it('introMode accepts penuh/singkat/mati, repairs invalid values, and defaults for old data', () => {
    expect(parseSettings({ introMode: 'mati' }).introMode).toBe('mati');
    expect(parseSettings({ introMode: 'lama-sekali' }).introMode).toBe('penuh');
    window.localStorage.setItem(
      SETTINGS_STORAGE_KEY,
      JSON.stringify({ musicVolume: 10, sfxVolume: 20, animationSpeed: 'cepat' }),
    );
    useSettingsStore.getState().hydrateSettings();
    expect(useSettingsStore.getState().introMode).toBe('penuh');
    expect(useSettingsStore.getState().musicVolume).toBe(10);
  });
});
