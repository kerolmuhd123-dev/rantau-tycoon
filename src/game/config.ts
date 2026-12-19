/**
 * Konfigurasi Phaser 3 (`^3.90.0`) — kanvas logis 960x540, FIT + CENTER_BOTH.
 *
 * PERINGATAN SSR: file ini mengimpor `phaser` (yang membaca `window` saat di-import).
 * Hanya boleh dimuat lewat `import()` dinamis di sisi klien (`PhaserContainer`).
 */
import Phaser from 'phaser';
import { BootScene } from '@/game/scenes/BootScene';
import { LapauScene } from '@/game/scenes/LapauScene';

export const GAME_WIDTH = 960;
export const GAME_HEIGHT = 540;

export function createGameConfig(parent: HTMLElement): Phaser.Types.Core.GameConfig {
  return {
    type: Phaser.AUTO,
    parent,
    width: GAME_WIDTH,
    height: GAME_HEIGHT,
    backgroundColor: '#1C1917',
    pixelArt: true,
    banner: false,
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
      width: GAME_WIDTH,
      height: GAME_HEIGHT,
    },
    fps: { target: 60 },
    audio: { disableWebAudio: false },
    scene: [BootScene, LapauScene],
  };
}

/** Membuat instance `Phaser.Game` baru di dalam elemen `parent`. */
export function createGame(parent: HTMLElement): Phaser.Game {
  return new Phaser.Game(createGameConfig(parent));
}
