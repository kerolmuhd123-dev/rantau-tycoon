/**
 * Generator tekstur prosedural untuk Dapur Terbuka (Open Kitchen) di belakang etalase kaca:
 * - Interior dapur berkeramik hangat, cerobong asap, rak rempah, dan 3 tungku kuali/wajan.
 * - Jendela kaca panoramik besar lengkap dengan bingkai kayu & kilau kaca.
 * - Muka etalase Lv0 berkaca transparan agar dapur terlihat menembus etalase.
 * - 3 NPC koki yang memasak & 1 NPC pengantar masakan ke etalase.
 */
import type Phaser from 'phaser';
import { ETALASE_LV0_RECT, KITCHEN_COOK_STATIONS, KITCHEN_WINDOW } from '@/game/open-kitchen';

export const KITCHEN_TEXTURE_KEYS = {
  backdrop: 'kitchen-backdrop',
  glassOverlay: 'kitchen-glass-overlay',
  etalaseLv0Front: 'etalase-lv0-front',
  cook1: 'kitchen-cook-1',
  cook2: 'kitchen-cook-2',
  cook3: 'kitchen-cook-3',
  runner: 'kitchen-runner',
} as const;

const INK = 0x1c1917;
const WOOD_DARK = 0x4f2e17;
const WOOD_MID = 0x7c4a24;
const WOOD_LIGHT = 0xa4693a;
const MAROON = 0x8b1e1e;
const GOLD = 0xc89b3c;
const GOLD_BRIGHT = 0xf5d67b;
const CREAM = 0xfaf8f5;
const SKIN = 0xf5cfa0;
const STEEL_DARK = 0x475569;
const STEEL_MID = 0x94a3b8;
const STEEL_LIGHT = 0xe2e8f0;

export function generateKitchenTextures(scene: Phaser.Scene): void {
  const make = (key: string, w: number, h: number, draw: (g: Phaser.GameObjects.Graphics) => void) => {
    if (scene.textures.exists(key)) return;
    const g = scene.make.graphics({ x: 0, y: 0 }, false);
    draw(g);
    g.generateTexture(key, w, h);
    g.destroy();
  };

  make(KITCHEN_TEXTURE_KEYS.backdrop, KITCHEN_WINDOW.w, KITCHEN_WINDOW.h, drawKitchenBackdrop);
  make(KITCHEN_TEXTURE_KEYS.glassOverlay, KITCHEN_WINDOW.w, KITCHEN_WINDOW.h, drawKitchenGlassOverlay);
  make(KITCHEN_TEXTURE_KEYS.etalaseLv0Front, ETALASE_LV0_RECT.w, ETALASE_LV0_RECT.h, drawEtalaseLv0Front);

  make(KITCHEN_TEXTURE_KEYS.cook1, 48, 48, (g) =>
    drawKitchenNpc(g, { headStyle: 'kerudung', shirtColor: MAROON, apronColor: CREAM, prop: 'spatula' }),
  );
  make(KITCHEN_TEXTURE_KEYS.cook2, 48, 48, (g) =>
    drawKitchenNpc(g, { headStyle: 'kopiah', shirtColor: 0x3f6212, apronColor: CREAM, prop: 'ladle' }),
  );
  make(KITCHEN_TEXTURE_KEYS.cook3, 48, 48, (g) =>
    drawKitchenNpc(g, { headStyle: 'bandana', shirtColor: 0x9a3412, apronColor: 0xfef3c7, prop: 'spatula' }),
  );
  make(KITCHEN_TEXTURE_KEYS.runner, 48, 48, (g) =>
    drawKitchenNpc(g, { headStyle: 'cap', shirtColor: MAROON, apronColor: CREAM, prop: 'none' }),
  );
}

function drawKitchenBackdrop(g: Phaser.GameObjects.Graphics): void {
  const { w, h } = KITCHEN_WINDOW;

  // 1. Dinding keramik dapur hangat (y: 0..108)
  g.fillStyle(0xf6ead6, 1).fillRect(0, 0, w, 108);
  g.lineStyle(1, 0xdec8a7, 0.75);
  for (let ty = 26; ty <= 104; ty += 14) {
    g.lineBetween(0, ty, w, ty);
  }
  for (let tx = 0; tx <= w; tx += 22) {
    g.lineBetween(tx, 26, tx, 108);
  }

  // 2. Cerobong asap stainless steel di bagian atas (y: 4..26)
  g.fillStyle(STEEL_DARK, 1).fillRect(8, 4, w - 16, 22);
  g.fillStyle(STEEL_MID, 1).fillRect(10, 6, w - 20, 14);
  g.fillStyle(STEEL_LIGHT, 0.65).fillRect(14, 8, w - 28, 3);
  g.lineStyle(2, INK, 0.75).strokeRect(8, 4, w - 16, 22);
  // Lampu sorot hangat di bawah cerobong asap
  for (const lx of [64, 156, 248, 326, 396]) {
    g.fillStyle(0xfff3c4, 0.95).fillRect(lx - 14, 24, 28, 3);
    g.fillStyle(0xffdf8e, 0.18).fillTriangle(lx - 16, 27, lx + 16, 27, lx + 30, 82);
    g.fillStyle(0xffdf8e, 0.18).fillTriangle(lx - 16, 27, lx + 16, 27, lx - 30, 82);
  }

  // 3. Rak bumbu & gantungan alat masak di dinding belakang (y: 34..64)
  g.fillStyle(WOOD_MID, 1).fillRect(18, 48, w - 36, 5);
  g.lineStyle(1, INK, 0.7).strokeRect(18, 48, w - 36, 5);
  // Toples rempah & botol kecap/sambal di atas rak
  const jars: Array<[number, number, number]> = [
    [34, 0xdc2626, 10],
    [48, 0xd97706, 12],
    [64, 0x65a30d, 10],
    [136, 0x7c2d12, 11],
    [152, 0xeab308, 9],
    [166, 0xb91c1c, 12],
    [232, 0xd97706, 10],
    [248, 0x15803d, 11],
    [346, 0xdc2626, 12],
    [364, 0xf59e0b, 10],
    [408, 0x7c2d12, 11],
  ];
  for (const [jx, color, jh] of jars) {
    g.fillStyle(color, 1).fillRoundedRect(jx, 48 - jh, 9, jh, 2);
    g.fillStyle(CREAM, 1).fillRect(jx + 1, 48 - jh - 2, 7, 3);
    g.lineStyle(1, INK, 0.65).strokeRoundedRect(jx, 48 - jh, 9, jh, 2);
  }
  // Penggorengan & sendok gulai menggantung di bawah rak
  for (const px of [190, 212, 272, 392]) {
    g.lineStyle(2, STEEL_DARK, 0.9).lineBetween(px, 53, px, 64);
    g.fillStyle(0x334155, 1).fillCircle(px, 67, 6);
    g.fillStyle(STEEL_MID, 0.5).fillCircle(px - 2, 65, 2);
  }

  // 4. Lantai dapur ubin terakota hangat (y: 108..h)
  g.fillStyle(0xc89b6e, 1).fillRect(0, 108, w, h - 108);
  g.fillStyle(0xb78759, 0.75);
  for (let fy = 112; fy < h; fy += 16) {
    for (let fx = ((fy / 16) % 2) * 18; fx < w; fx += 36) {
      g.fillRect(fx, fy, 18, 16);
    }
  }

  // 5. Meja kompor panjang di belakang (y: 80..118)
  g.fillStyle(STEEL_MID, 1).fillRect(10, 80, w - 20, 14);
  g.fillStyle(STEEL_LIGHT, 0.8).fillRect(12, 82, w - 24, 4);
  g.fillStyle(WOOD_MID, 1).fillRect(10, 94, w - 20, 24);
  g.fillStyle(WOOD_DARK, 0.5).fillRect(10, 112, w - 20, 6);
  g.lineStyle(2, INK, 0.75).strokeRect(10, 80, w - 20, 38);
  // Garis pintu kabinet bawah meja kompor
  g.lineStyle(1, WOOD_DARK, 0.9);
  for (let cx = 56; cx < w - 20; cx += 48) {
    g.lineBetween(cx, 95, cx, 117);
  }

  // 6. Tiga tungku kuali & panci sesuai posisi `KITCHEN_COOK_STATIONS`
  KITCHEN_COOK_STATIONS.forEach((station, idx) => {
    const sx = station.stoveX - KITCHEN_WINDOW.x;
    const sy = station.stoveY - KITCHEN_WINDOW.y;

    // Dudukan tungku hitam
    g.fillStyle(0x1f2937, 1).fillRoundedRect(sx - 20, sy - 2, 40, 10, 2);
    g.lineStyle(1, INK, 0.9).strokeRoundedRect(sx - 20, sy - 2, 40, 10, 2);

    if (idx === 0) {
      // Tungku 1: Kuali besi besar berisi rendang gelap kaya rempah
      g.fillStyle(0x27272a, 1).fillEllipse(sx, sy - 6, 40, 16);
      g.fillStyle(0x5b2c0f, 1).fillEllipse(sx, sy - 9, 32, 9);
      g.fillStyle(0x92400e, 1).fillCircle(sx - 5, sy - 9, 3).fillCircle(sx + 6, sy - 8, 3);
      g.lineStyle(2, INK, 0.85).strokeEllipse(sx, sy - 6, 40, 16);
    } else if (idx === 1) {
      // Tungku 2: Wajan lebar berisi balado merah menyala
      g.fillStyle(0x334155, 1).fillEllipse(sx, sy - 6, 38, 15);
      g.fillStyle(0xb91c1c, 1).fillEllipse(sx, sy - 9, 30, 8);
      g.fillStyle(0xf97316, 0.9).fillCircle(sx - 4, sy - 9, 2.5).fillCircle(sx + 5, sy - 9, 2.5);
      g.lineStyle(2, INK, 0.85).strokeEllipse(sx, sy - 6, 38, 15);
    } else {
      // Tungku 3: Panci gulai stainless kuning santan
      g.fillStyle(STEEL_MID, 1).fillRoundedRect(sx - 16, sy - 16, 32, 16, 3);
      g.fillStyle(0xeab308, 1).fillEllipse(sx, sy - 15, 28, 7);
      g.fillStyle(0xfde047, 0.9).fillEllipse(sx, sy - 16, 18, 4);
      g.lineStyle(2, INK, 0.85).strokeRoundedRect(sx - 16, sy - 16, 32, 16, 3);
    }
  });

  // Meja persiapan bumbu kecil di tengah (di antara tungku 1 & 2)
  g.fillStyle(0xd6a674, 1).fillRoundedRect(184, 79, 44, 12, 2);
  g.lineStyle(1, INK, 0.7).strokeRoundedRect(184, 79, 44, 12, 2);
  // Mangkuk cabai & daun kunyit
  g.fillStyle(CREAM, 1).fillCircle(196, 84, 5).fillCircle(214, 84, 5);
  g.fillStyle(0xdc2626, 1).fillCircle(196, 83, 3);
  g.fillStyle(0x16a34a, 1).fillCircle(214, 83, 3);
}

function drawKitchenGlassOverlay(g: Phaser.GameObjects.Graphics): void {
  const { w, h } = KITCHEN_WINDOW;

  // Tint kaca bening yang sangat ringan agar isi dapur tetap terang & tajam
  g.fillStyle(0xe0f2fe, 0.1).fillRect(6, 6, w - 12, h - 10);

  // Kilau refleksi diagonal halus khas jendela kaca besar
  g.fillStyle(0xffffff, 0.18);
  g.fillPoints(
    [
      { x: 26, y: 8 },
      { x: 54, y: 8 },
      { x: 14, y: h - 8 },
      { x: 6, y: h - 8 },
    ],
    true,
  );
  g.fillPoints(
    [
      { x: 312, y: 8 },
      { x: 344, y: 8 },
      { x: 298, y: h - 8 },
      { x: 282, y: h - 8 },
    ],
    true,
  );
  g.fillPoints(
    [
      { x: 356, y: 8 },
      { x: 370, y: 8 },
      { x: 324, y: h - 8 },
      { x: 316, y: h - 8 },
    ],
    true,
  );

  // Tiang pemisah kaca vertikal ramping (di tepi kanan etalase, localX = 292)
  g.fillStyle(WOOD_MID, 0.95).fillRect(290, 4, 8, h - 8);
  g.fillStyle(WOOD_LIGHT, 0.8).fillRect(292, 4, 2, h - 8);
  g.lineStyle(1, INK, 0.8).strokeRect(290, 4, 8, h - 8);

  // Bingkai kayu luar jendela kaca besar
  g.lineStyle(6, WOOD_DARK, 1).strokeRect(3, 3, w - 6, h - 6);
  g.lineStyle(2, WOOD_LIGHT, 0.95).strokeRect(6, 6, w - 12, h - 12);
  g.lineStyle(2, INK, 0.9).strokeRect(1, 1, w - 2, h - 2);

  // Papan kecil "DAPUR" di bagian atas kaca kanan (selalu terlihat bebas dari etalase)
  g.fillStyle(MAROON, 0.96).fillRoundedRect(334, 2, 74, 16, 4);
  g.lineStyle(1.5, GOLD_BRIGHT, 1).strokeRoundedRect(334, 2, 74, 16, 4);
}

/**
 * Muka etalase Lv0 berkaca transparan (menutup bagian dasar kayu & tepi bingkai,
 * namun membiarkan kaca tengah transparan supaya dapur & koki terlihat menembus etalase).
 */
function drawEtalaseLv0Front(g: Phaser.GameObjects.Graphics): void {
  const { w, h } = ETALASE_LV0_RECT;

  // Kanopi kayu atas (y: 0..30)
  g.fillStyle(WOOD_MID, 1).fillRect(0, 0, w, 30);
  g.fillStyle(WOOD_LIGHT, 1).fillRect(4, 4, w - 8, 8);
  g.lineStyle(2, INK, 0.85).strokeRect(1, 1, w - 2, 28);

  // Tiang kayu kiri & kanan bagian kaca (y: 30..128)
  const glassY = 30;
  const glassH = 98;
  g.fillStyle(WOOD_MID, 1).fillRect(0, glassY, 10, glassH).fillRect(w - 10, glassY, 10, glassH);
  g.lineStyle(2, INK, 0.8).strokeRect(1, glassY, 9, glassH).strokeRect(w - 10, glassY, 9, glassH);

  // Kaca etalase transparan (alpha 0.16) + 2 rak kaca + tiang tengah
  const gx = 10;
  const gw = w - 20;
  g.fillStyle(0xdbeafe, 0.16).fillRect(gx, glassY, gw, glassH);
  // 2 rak kaca
  for (const sy of [glassY + 34, glassY + 66]) {
    g.fillStyle(0x9bd3e6, 0.85).fillRect(gx, sy, gw, 4);
    g.fillStyle(0xffffff, 0.8).fillRect(gx, sy, gw, 1);
  }
  // Kilau kaca etalase lembut
  g.fillStyle(0xffffff, 0.2).fillTriangle(gx + 12, glassY + 4, gx + 36, glassY + 4, gx + 4, glassY + glassH - 4);
  // Tiang pemisah tengah etalase
  g.fillStyle(WOOD_MID, 1).fillRect(Math.round(w / 2) - 4, glassY, 8, glassH);
  g.lineStyle(1, INK, 0.8).strokeRect(Math.round(w / 2) - 4, glassY, 8, glassH);

  // Kabinet dasar kayu solid (y: 128..170)
  const baseY = glassY + glassH;
  const baseH = h - baseY;
  g.fillStyle(WOOD_MID, 1).fillRect(0, baseY, w, baseH);
  g.fillStyle(WOOD_DARK, 0.7).fillRect(4, baseY + baseH - 6, w - 8, 5);
  g.lineStyle(2, INK, 0.85).strokeRect(1, baseY, w - 2, baseH - 1);
  const panelW = Math.floor((w - 24) / 4);
  for (let i = 0; i < 4; i += 1) {
    const px = 8 + i * (panelW + 3);
    g.fillStyle(WOOD_LIGHT, 0.7).fillRoundedRect(px, baseY + 8, panelW, baseH - 16, 3);
    g.lineStyle(1, WOOD_DARK, 0.9).strokeRoundedRect(px, baseY + 8, panelW, baseH - 16, 3);
  }
}

interface KitchenNpcStyle {
  headStyle: 'kerudung' | 'kopiah' | 'bandana' | 'cap';
  shirtColor: number;
  apronColor: number;
  prop: 'spatula' | 'ladle' | 'none';
}

function drawKitchenNpc(g: Phaser.GameObjects.Graphics, style: KitchenNpcStyle): void {
  // Kaki & sepatu
  g.fillStyle(INK, 1).fillRect(16, 42, 6, 5).fillRect(26, 42, 6, 5);
  g.fillStyle(0x292524, 1).fillRect(17, 36, 5, 7).fillRect(26, 36, 5, 7);

  // Badan baju + celemek koki putih
  g.fillStyle(style.shirtColor, 1).fillRoundedRect(13, 23, 22, 14, 4);
  g.lineStyle(1.5, INK, 1).strokeRoundedRect(13, 23, 22, 14, 4);
  // Celemek
  g.fillStyle(style.apronColor, 1).fillRect(17, 25, 14, 12);
  g.lineStyle(1, 0xd6d3d1, 1).strokeRect(17, 25, 14, 12);
  g.fillStyle(style.apronColor, 1).fillRect(19, 23, 2, 3).fillRect(27, 23, 2, 3);

  // Lengan
  g.fillStyle(style.shirtColor, 1).fillRoundedRect(9, 25, 5, 9, 2).fillRoundedRect(34, 25, 5, 9, 2);
  g.fillStyle(SKIN, 1).fillCircle(11, 34, 2.5).fillCircle(37, 34, 2.5);

  // Alat masak di tangan kiri (menghadap kompor)
  if (style.prop === 'spatula') {
    g.lineStyle(2, WOOD_LIGHT, 1).lineBetween(10, 34, 5, 22);
    g.fillStyle(WOOD_DARK, 1).fillRoundedRect(2, 18, 6, 5, 1);
  } else if (style.prop === 'ladle') {
    g.lineStyle(2, STEEL_MID, 1).lineBetween(10, 34, 5, 22);
    g.fillStyle(STEEL_LIGHT, 1).fillCircle(4, 20, 3);
  }

  // Kepala chibi
  g.fillStyle(SKIN, 1).fillRoundedRect(15, 9, 18, 15, 6);
  g.lineStyle(1.5, INK, 1).strokeRoundedRect(15, 9, 18, 15, 6);

  // Penutup kepala khas koki/staf Minang
  if (style.headStyle === 'kerudung') {
    g.fillStyle(MAROON, 1).fillRoundedRect(13, 5, 22, 18, 7);
    g.fillStyle(GOLD, 1).fillRect(15, 8, 18, 2);
    g.fillStyle(SKIN, 1).fillRoundedRect(16, 10, 16, 12, 5);
    g.lineStyle(1.5, INK, 0.9).strokeRoundedRect(13, 5, 22, 18, 7);
  } else if (style.headStyle === 'kopiah') {
    g.fillStyle(INK, 1).fillRoundedRect(15, 3, 18, 8, 3);
    g.fillStyle(GOLD, 1).fillRect(16, 9, 16, 2);
  } else if (style.headStyle === 'bandana') {
    g.fillStyle(0x2b1d14, 1).fillRoundedRect(15, 6, 18, 6, 3);
    g.fillStyle(GOLD_BRIGHT, 1).fillRect(15, 8, 18, 3);
    g.fillStyle(MAROON, 1).fillRect(15, 10, 18, 1.5);
  } else {
    // Topi dapur pengantar
    g.fillStyle(0x292524, 1).fillRoundedRect(14, 4, 20, 7, 3);
    g.fillStyle(GOLD, 1).fillRect(15, 9, 18, 2);
    g.fillStyle(0x292524, 1).fillRect(12, 10, 8, 2);
  }

  // Mata & senyum hangat
  g.fillStyle(INK, 1).fillRect(19, 14, 2.5, 3.5).fillRect(26.5, 14, 2.5, 3.5);
  g.fillStyle(0xffffff, 1).fillRect(19.5, 14.5, 1, 1).fillRect(27, 14.5, 1, 1);
  g.fillStyle(INK, 1).fillRect(22, 20, 4, 1.5);
}
