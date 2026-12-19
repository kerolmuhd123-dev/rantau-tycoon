/**
 * Generator tekstur prosedural untuk karakter Pemilik Lapau & efek debu langkah.
 *
 * Dibuat memakai Phaser Graphics (`generateTexture`) agar tidak menambah file aset eksternal
 * dan serasi dengan gaya cozy pixel-art `64x64` di `public/assets/sprites/*.png`.
 */
import type Phaser from 'phaser';

export const PLAYER_TEXTURE_KEYS = {
  owner: 'player-owner',
  puffFx: 'fx-gt-puff',
} as const;

const INK = 0x1c1917;
const MAROON = 0x8b1e1e;
const MAROON_DARK = 0x641414;
const GOLD = 0xc89b3c;
const GOLD_LIGHT = 0xf5d67b;
const SKIN = 0xf5cfa0;
const SKIN_SHADOW = 0xdba974;
const CREAM = 0xfaf8f5;
const HAIR = 0x2b1d14;
const PANTS = 0x292524;

/**
 * Membangkitkan tekstur karakter Pemilik Lapau (`64x64`) serta partikel debu langkah.
 * Idempoten: langsung keluar jika tekstur sudah terdaftar di scene.
 */
export function generatePlayerTextures(scene: Phaser.Scene): void {
  const make = (key: string, w: number, h: number, draw: (g: Phaser.GameObjects.Graphics) => void) => {
    if (scene.textures.exists(key)) return;
    const g = scene.make.graphics({ x: 0, y: 0 }, false);
    draw(g);
    g.generateTexture(key, w, h);
    g.destroy();
  };

  // 1. Sprite Pemilik Lapau (64x64 chibi pixel-art Minang)
  make(PLAYER_TEXTURE_KEYS.owner, 64, 64, (g) => {
    // Sepatu / sandal
    g.fillStyle(INK, 1).fillRoundedRect(20, 56, 10, 6, 2).fillRoundedRect(34, 56, 10, 6, 2);
    g.fillStyle(0x6b4423, 1).fillRect(21, 57, 8, 3).fillRect(35, 57, 8, 3);

    // Celana gelap
    g.fillStyle(PANTS, 1).fillRect(22, 48, 8, 9).fillRect(34, 48, 8, 9);
    g.lineStyle(2, INK, 1).strokeRect(22, 48, 8, 9).strokeRect(34, 48, 8, 9);

    // Sarung/kain songket pinggang
    g.fillStyle(MAROON_DARK, 1).fillRect(20, 44, 24, 6);
    g.fillStyle(GOLD, 1).fillRect(20, 45, 24, 2);
    g.fillStyle(GOLD_LIGHT, 1);
    for (let x = 22; x <= 40; x += 4) g.fillRect(x, 48, 2, 1);

    // Badan: baju taluak balango marun + kemeja krem di kerah
    g.fillStyle(MAROON, 1).fillRoundedRect(18, 30, 28, 16, 5);
    g.lineStyle(2, INK, 1).strokeRoundedRect(18, 30, 28, 16, 5);
    g.fillStyle(CREAM, 1).fillTriangle(26, 31, 38, 31, 32, 37);
    g.fillStyle(GOLD, 1).fillRect(31, 36, 2, 9);
    g.fillStyle(GOLD_LIGHT, 1).fillRect(31, 38, 2, 2).fillRect(31, 42, 2, 2);

    // Lengan kanan-kiri + tangan
    g.fillStyle(MAROON, 1).fillRoundedRect(12, 32, 7, 11, 3).fillRoundedRect(45, 32, 7, 11, 3);
    g.lineStyle(2, INK, 1).strokeRoundedRect(12, 32, 7, 11, 3).strokeRoundedRect(45, 32, 7, 11, 3);
    g.fillStyle(SKIN, 1).fillCircle(15, 44, 3).fillCircle(49, 44, 3);

    // Kepala chibi
    g.fillStyle(SKIN, 1).fillRoundedRect(19, 12, 26, 20, 9);
    g.fillStyle(SKIN_SHADOW, 1).fillRect(21, 29, 22, 2);
    g.lineStyle(2, INK, 1).strokeRoundedRect(19, 12, 26, 20, 9);

    // Rambut samping
    g.fillStyle(HAIR, 1).fillRect(19, 15, 3, 7).fillRect(42, 15, 3, 7);

    // Kopiah / Peci Minang hitam berlist emas songket
    g.fillStyle(INK, 1).fillRoundedRect(18, 4, 28, 11, 4);
    g.fillStyle(GOLD, 1).fillRect(19, 12, 26, 3);
    g.fillStyle(GOLD_LIGHT, 1);
    for (let x = 21; x <= 41; x += 4) g.fillRect(x, 13, 2, 1);

    // Mata ekspresif + kilau putih + pipi hangat + senyum
    g.fillStyle(INK, 1).fillRect(24, 19, 4, 5).fillRect(36, 19, 4, 5);
    g.fillStyle(0xffffff, 1).fillRect(25, 20, 2, 2).fillRect(37, 20, 2, 2);
    g.fillStyle(0xfca5a5, 0.7).fillRect(21, 24, 3, 2).fillRect(40, 24, 3, 2);
    g.fillStyle(INK, 1).fillRect(29, 26, 6, 2);
    g.fillStyle(0xfef2f2, 1).fillRect(30, 26, 4, 1);
  });

  // 2. Partikel Debu Langkah (16x16)
  make(PLAYER_TEXTURE_KEYS.puffFx, 16, 16, (g) => {
    g.fillStyle(CREAM, 0.9).fillCircle(8, 9, 5);
    g.fillStyle(0xffffff, 0.95).fillCircle(5, 8, 3).fillCircle(11, 8, 3).fillCircle(8, 6, 3);
  });
}
