/**
 * [Eksperimen Bagian B] Generator tekstur pixel-art perabot (6 perabot × 3 level + sub-bagian animasi).
 *
 * Semua tekstur digambar sekali lewat `Phaser.GameObjects.Graphics.generateTexture(...)`.
 * Aman dipanggil ulang (idempoten): jika kunci tekstur sudah ada (mis. dari PNG override di
 * `public/assets/upgrades/` atau restart scene), tekstur yang ada TIDAK ditimpa.
 */
import Phaser from 'phaser';
import type { Rect } from '@/game/renovation-logic';
import {
  AUX_UPGRADE_TEXTURES,
  FLOOR_EXCLUSION_RECTS,
  FLOOR_TRAPEZOID,
  SONGKET_RUG_RECT,
  UPGRADE_VISUAL_SPECS,
} from '@/game/upgrade-visuals';
import type { UpgradeLevel } from '@/lib/types';

// Palet Warm Modern Minang serasi dengan `lapau-interior.png`
const INK = 0x2f180c;
const WOOD_LIGHT = 0xd39859;
const WOOD_MID = 0xb1723c;
const WOOD_DARK = 0x7b4724;
const TEAK_MID = 0x6c3c20;
const TEAK_DARK = 0x4b2714;
const TEAK_HI = 0x995e36;
const MAROON = 0x8b1e1e;
const MAROON_DARK = 0x5f1212;
const MAROON_LIGHT = 0xb23030;
const GOLD = 0xc89b3c;
const GOLD_BRIGHT = 0xf0c95c;
const GOLD_PALE = 0xfff0b3;
const CREAM = 0xfaf2e1;
const STEEL = 0xb8c0c8;
const STEEL_DARK = 0x6b7480;
const STEEL_HI = 0xe4eaef;

type DrawFn = (g: Phaser.GameObjects.Graphics) => void;

function makeTexture(
  scene: Phaser.Scene,
  key: string,
  w: number,
  h: number,
  draw: DrawFn,
): void {
  if (scene.textures.exists(key)) return;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  draw(g);
  g.generateTexture(key, w, h);
  g.destroy();
}

function outlinedRect(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: number,
  border: number = INK,
  thickness: number = 2,
): void {
  g.fillStyle(fill, 1).fillRect(x, y, w, h);
  g.lineStyle(thickness, border, 1).strokeRect(x + thickness / 2, y + thickness / 2, w - thickness, h - thickness);
}

// ===========================================================================
// 1. MEJA & KURSI (164 x 126) — Lv1 taplak & bantal, Lv2 ukir & kursi bersandaran, Lv3 + vas/lampu & emas
// ===========================================================================
function drawMejaKursi(g: Phaser.GameObjects.Graphics, level: UpgradeLevel): void {
  const woodTop = level === 1 ? WOOD_LIGHT : level === 2 ? TEAK_HI : TEAK_MID;
  const woodBody = level === 1 ? WOOD_MID : level === 2 ? TEAK_MID : TEAK_DARK;
  const woodLeg = level === 1 ? WOOD_DARK : TEAK_DARK;

  // --- Bangku / Kursi Samping Kiri (x: 4..41, y: 24..94) & Kanan (x: 123..160, y: 24..94) ---
  const drawSideSeat = (isLeft: boolean) => {
    const sx = isLeft ? 5 : 124;
    const sw = 35;

    // Bayangan lembut di lantai
    g.fillStyle(0x1c1008, 0.25).fillEllipse(sx + sw / 2, 91, sw + 4, 8);

    if (level === 1) {
      // Bangku kayu dengan bantal duduk merah marun
      outlinedRect(g, sx + 4, 62, 6, 28, woodLeg);
      outlinedRect(g, sx + sw - 10, 62, 6, 28, woodLeg);
      outlinedRect(g, sx + 2, 34, sw - 4, 34, woodBody);
      // Bantal duduk marun berjahit krem
      outlinedRect(g, sx + 4, 32, sw - 8, 28, MAROON);
      g.lineStyle(1, CREAM, 0.85).strokeRect(sx + 7, 35, sw - 14, 22);
      g.fillStyle(MAROON_LIGHT, 1).fillRect(sx + 8, 36, sw - 16, 4);
      // Palang kaki bawah
      g.fillStyle(woodLeg, 1).fillRect(sx + 6, 78, sw - 12, 4);
    } else {
      // Lv2 & Lv3: Kursi kayu ukir bersandaran (sandaran di sisi luar menghadap meja)
      const backX = isLeft ? sx + 1 : sx + sw - 11;
      const seatX = isLeft ? sx + 8 : sx + 1;
      const seatW = 26;

      // Kaki kursi kokoh
      outlinedRect(g, sx + 4, 66, 6, 25, woodLeg);
      outlinedRect(g, sx + sw - 10, 66, 6, 25, woodLeg);
      // Dudukan kursi + bantalan empuk
      outlinedRect(g, seatX, 42, seatW, 28, woodBody);
      outlinedRect(g, seatX + 2, 44, seatW - 4, 22, level === 3 ? MAROON_DARK : MAROON);
      g.lineStyle(1, level === 3 ? GOLD_BRIGHT : CREAM, 0.9).strokeRect(
        seatX + 4,
        46,
        seatW - 8,
        18,
      );
      if (level === 3) {
        g.fillStyle(GOLD, 1).fillRect(seatX + seatW / 2 - 2, 53, 4, 4);
      }
      // Sandaran tinggi berpalang (di sisi luar kiri/kanan)
      outlinedRect(g, backX, 24, 10, 50, woodTop);
      g.fillStyle(woodLeg, 1).fillRect(backX + 2, 30, 6, 4);
      g.fillStyle(woodLeg, 1).fillRect(backX + 2, 40, 6, 4);
      g.fillStyle(woodLeg, 1).fillRect(backX + 2, 50, 6, 4);
      // Aksen ukiran emas di puncak sandaran
      g.fillStyle(level === 3 ? GOLD_BRIGHT : GOLD, 1).fillRect(backX + 2, 25, 6, 3);
    }
  };
  drawSideSeat(true);
  drawSideSeat(false);

  // --- Meja Utama (x: 34..132, top y: 3..58, apron y: 58..68, legs down to y: 108) ---
  // Bayangan meja
  g.fillStyle(0x1c1008, 0.24).fillRect(36, 102, 94, 7);

  // 4 kaki meja kokoh (menutupi kaki asli 35..49 & 117..131 sampai y=109)
  const legW = level === 1 ? 11 : 13;
  outlinedRect(g, 36, 60, legW, 48, woodLeg);
  outlinedRect(g, 130 - legW, 60, legW, 48, woodLeg);
  // Detail kaki bubut/ukir di Lv2 & Lv3
  if (level >= 2) {
    const trim = level === 3 ? GOLD_BRIGHT : GOLD;
    g.fillStyle(trim, 1).fillRect(38, 72, legW - 4, 3).fillRect(38, 94, legW - 4, 3);
    g.fillStyle(trim, 1).fillRect(132 - legW, 72, legW - 4, 3).fillRect(132 - legW, 94, legW - 4, 3);
  }

  // Bingkai apron depan meja
  outlinedRect(g, 34, 52, 98, 16, woodBody);
  if (level >= 2) {
    // Panel ukiran di apron depan
    g.lineStyle(1, level === 3 ? GOLD_BRIGHT : GOLD, 0.95).strokeRect(42, 55, 82, 10);
    g.fillStyle(level === 3 ? GOLD_BRIGHT : GOLD, 1).fillRect(79, 57, 8, 6);
  }

  // Daun meja (x: 33..133, y: 3..55)
  outlinedRect(g, 33, 3, 100, 52, woodTop);
  // Highlight tepi atas kayu & serat
  g.fillStyle(level === 1 ? 0xe4b072 : level === 2 ? 0xb47647 : 0x88522d, 1).fillRect(36, 6, 94, 5);
  g.lineStyle(1, woodLeg, 0.45);
  g.lineBetween(36, 20, 129, 20);
  g.lineBetween(36, 36, 129, 36);

  // Taplak meja
  if (level === 1) {
    // Taplak songket merah marun membentang di tengah + menjuntai ke depan
    outlinedRect(g, 43, 5, 80, 48, MAROON, MAROON_DARK, 2);
    outlinedRect(g, 47, 53, 72, 14, MAROON_DARK, INK, 1);
    // Garis tenun emas tipis di tepi taplak
    g.fillStyle(GOLD, 1).fillRect(46, 8, 74, 2).fillRect(46, 48, 74, 2);
    g.fillStyle(GOLD, 1).fillRect(49, 63, 68, 2);
  } else if (level === 2) {
    // Taplak runner marun & krem rapi di tengah meja ukir (tepi kayu ukir tetap menonjol)
    outlinedRect(g, 48, 5, 70, 48, CREAM, WOOD_DARK, 1);
    outlinedRect(g, 54, 5, 58, 48, MAROON, MAROON_DARK, 1);
    outlinedRect(g, 54, 53, 58, 15, MAROON_DARK, INK, 1);
    g.fillStyle(GOLD, 1).fillRect(57, 7, 52, 2).fillRect(57, 49, 52, 2).fillRect(56, 64, 54, 2);
  } else {
    // Lv3: Taplak songket mewah bermotif emas + rumbai emas + vas bunga & lampu kecil di sudut kiri-belakang
    outlinedRect(g, 37, 5, 92, 48, MAROON_DARK, INK, 2);
    g.fillStyle(MAROON, 1).fillRect(41, 9, 84, 40);
    // Bingkai tenun emas ganda di atas taplak
    g.lineStyle(2, GOLD_BRIGHT, 1).strokeRect(42, 10, 82, 38);
    // Motif ketupat songket emas di kiri & kanan (tengah tetap rapi untuk piring lauk!)
    for (const dx of [50, 114]) {
      for (const dy of [18, 30, 41]) {
        g.fillStyle(GOLD_BRIGHT, 1).fillRect(dx - 2, dy - 1, 5, 3).fillRect(dx - 1, dy - 2, 3, 5);
      }
    }
    // Juntai taplak depan berumbai emas
    outlinedRect(g, 41, 53, 84, 18, MAROON_DARK, INK, 1);
    g.fillStyle(GOLD_BRIGHT, 1).fillRect(43, 65, 80, 3);
    for (let fx = 44; fx <= 120; fx += 6) {
      g.fillStyle(GOLD_PALE, 1).fillRect(fx, 68, 2, 4);
    }

    // Vas bunga kecil + lampu meja hangat di sudut kiri-belakang (x: 48, y: 15) — tidak menutupi tengah piring!
    g.fillStyle(GOLD_PALE, 0.35).fillCircle(51, 14, 12);
    // Lampu meja kecil
    outlinedRect(g, 46, 15, 10, 8, GOLD, INK, 1);
    outlinedRect(g, 44, 8, 14, 8, GOLD_PALE, GOLD, 1);
    g.fillStyle(0xffffff, 0.9).fillRect(48, 10, 6, 4);
    // Vas bunga mungil di sudut kanan-belakang (x: 114, y: 15)
    outlinedRect(g, 111, 14, 8, 10, CREAM, INK, 1);
    g.fillStyle(GOLD, 1).fillRect(112, 18, 6, 2);
    g.fillStyle(0x2e7d32, 1).fillRect(113, 10, 4, 4);
    g.fillStyle(0xe53935, 1).fillRect(111, 7, 4, 4);
    g.fillStyle(GOLD_BRIGHT, 1).fillRect(115, 8, 4, 3);
  }

  // --- Kursi / Bangku Depan (x: 58..111, y: 66..121) ---
  g.fillStyle(0x1c1008, 0.25).fillEllipse(84, 118, 52, 8);
  if (level === 1) {
    // Bangku kayu depan + bantal duduk marun
    outlinedRect(g, 62, 92, 7, 26, woodLeg);
    outlinedRect(g, 99, 92, 7, 26, woodLeg);
    outlinedRect(g, 60, 68, 48, 28, woodBody);
    outlinedRect(g, 63, 70, 42, 22, MAROON);
    g.lineStyle(1, CREAM, 0.85).strokeRect(66, 73, 36, 16);
    g.fillStyle(MAROON_LIGHT, 1).fillRect(67, 74, 34, 3);
    g.fillStyle(woodLeg, 1).fillRect(69, 106, 30, 4);
  } else {
    // Lv2 & Lv3: Kursi depan lebar bersandaran & pegangan tangan berukir
    outlinedRect(g, 60, 94, 8, 25, woodLeg);
    outlinedRect(g, 100, 94, 8, 25, woodLeg);
    outlinedRect(g, 59, 68, 50, 29, woodBody);
    outlinedRect(g, 63, 71, 42, 22, level === 3 ? MAROON_DARK : MAROON);
    g.lineStyle(1, level === 3 ? GOLD_BRIGHT : CREAM, 0.9).strokeRect(66, 74, 36, 16);
    // Sandaran lengan kiri-kanan + palang sandaran bawah
    outlinedRect(g, 58, 66, 7, 30, woodTop);
    outlinedRect(g, 103, 66, 7, 30, woodTop);
    outlinedRect(g, 61, 91, 46, 8, woodTop);
    if (level === 3) {
      g.fillStyle(GOLD_BRIGHT, 1).fillRect(66, 94, 36, 2);
      g.fillStyle(GOLD_BRIGHT, 1).fillRect(60, 68, 3, 4).fillRect(105, 68, 3, 4);
    }
  }
}

// ===========================================================================
// 2. DAPUR & KOMPOR (Lv1 188x146, Lv2 188x178, Lv3 192x188)
// ===========================================================================
function drawDapur(g: Phaser.GameObjects.Graphics, level: UpgradeLevel): void {
  const w = level === 3 ? 192 : 188;
  // Offset vertikal permukaan meja dapur di dalam kanvas tekstur agar selalu menutup meja asli (y: 226..336)
  const counterTopY = level === 1 ? 26 : level === 2 ? 58 : 68;
  const counterH = 114;

  // --- Rak Dinding (Lv2 rak bumbu; Lv3 rak piring + rak bumbu) ---
  if (level >= 2) {
    if (level === 3) {
      // Rak piring bertingkat di dinding kiri (x: 16..72, y: 6..64) — di sebelah kiri jendela!
      outlinedRect(g, 16, 8, 54, 54, TEAK_DARK);
      g.fillStyle(TEAK_MID, 1).fillRect(19, 11, 48, 48);
      // 2 rak horizontal + deretan piring putih khas RM Padang
      for (const ry of [28, 48]) {
        g.fillStyle(GOLD, 1).fillRect(18, ry, 50, 3);
        for (let px = 22; px <= 58; px += 9) {
          g.fillStyle(CREAM, 1).fillEllipse(px + 3, ry - 6, 8, 12);
          g.lineStyle(1, INK, 0.7).strokeEllipse(px + 3, ry - 6, 8, 12);
        }
      }
      g.fillStyle(GOLD_BRIGHT, 1).fillRect(18, 9, 50, 2);
    }

    // Rak bumbu di dinding bawah ambang jendela
    const rackX = level === 3 ? 76 : 22;
    const rackW = level === 3 ? 104 : 148;
    const rackY = counterTopY - 34;
    outlinedRect(g, rackX, rackY + 22, rackW, 7, WOOD_DARK);
    g.fillStyle(WOOD_LIGHT, 1).fillRect(rackX + 2, rackY + 23, rackW - 4, 2);
    // Siku penyangga
    g.fillStyle(INK, 1).fillRect(rackX + 6, rackY + 29, 4, 5).fillRect(rackX + rackW - 10, rackY + 29, 4, 5);

    // Deretan toples bumbu warna-warni (cabai merah, kunyit kuning, ketumbar krem, kecap gelap)
    const spiceColors = [0xdc2626, 0xeab308, 0x16a34a, 0x9a3412, 0xf59e0b, 0x7c2d12, 0xb91c1c, 0xd97706];
    let idx = 0;
    for (let jx = rackX + 6; jx <= rackX + rackW - 16; jx += 14) {
      const col = spiceColors[idx % spiceColors.length];
      idx += 1;
      outlinedRect(g, jx, rackY + 7, 11, 15, col, INK, 1);
      g.fillStyle(CREAM, 0.45).fillRect(jx + 2, rackY + 9, 3, 9);
      outlinedRect(g, jx + 1, rackY + 4, 9, 4, level === 3 ? GOLD_BRIGHT : WOOD_DARK, INK, 1);
    }
  }

  // --- Badan Meja Dapur (menutupi counter asli secara penuh) ---
  g.fillStyle(0x1c1008, 0.25).fillRect(6, counterTopY + counterH - 4, w - 12, 6);
  const bodyColor = level === 1 ? WOOD_DARK : level === 2 ? TEAK_MID : TEAK_DARK;
  const topColor = level === 1 ? WOOD_LIGHT : STEEL;

  // Badan bawah counter
  outlinedRect(g, 4, counterTopY + 34, w - 8, counterH - 36, bodyColor);
  // Laci kiri & panel kanan
  outlinedRect(g, 10, counterTopY + 42, 44, 26, level === 1 ? WOOD_MID : TEAK_DARK);
  outlinedRect(g, 10, counterTopY + 72, 44, 26, level === 1 ? WOOD_MID : TEAK_DARK);
  g.fillStyle(level === 3 ? GOLD_BRIGHT : GOLD, 1).fillRect(26, counterTopY + 53, 12, 4).fillRect(26, counterTopY + 83, 12, 4);

  // Panel depan kanan
  const panelColor = level === 3 ? MAROON_DARK : level === 2 ? TEAK_DARK : WOOD_MID;
  outlinedRect(g, 60, counterTopY + 42, w - 70, 56, panelColor);
  if (level === 3) {
    g.lineStyle(2, GOLD_BRIGHT, 1).strokeRect(65, counterTopY + 47, w - 80, 46);
    // Aksen songket mini
    for (let sx = 76; sx < w - 24; sx += 18) {
      g.fillStyle(GOLD, 1).fillRect(sx, counterTopY + 67, 6, 6);
    }
  } else if (level === 2) {
    g.lineStyle(1, GOLD, 0.7).strokeRect(64, counterTopY + 46, w - 78, 48);
  }

  // Permukaan meja atas (kayu hangat di Lv1, baja tahan karat di Lv2 & Lv3)
  outlinedRect(g, 2, counterTopY, w - 4, 38, topColor);
  g.fillStyle(level === 1 ? 0xe6b576 : STEEL_HI, 1).fillRect(5, counterTopY + 3, w - 10, 6);
  // Tepi depan meja
  outlinedRect(g, 2, counterTopY + 34, w - 4, 8, level === 1 ? WOOD_MID : STEEL_DARK);

  // --- Peralatan Masak di Atas Meja ---
  if (level === 1) {
    // Kompor tungku tradisional (bata/tanah liat gelap) + bara api oranye + kuali besi besar berisi rendang
    outlinedRect(g, 18, counterTopY + 4, 72, 28, 0x574238);
    // Lubang tungku + bara merah oranye
    outlinedRect(g, 34, counterTopY + 18, 28, 12, 0x26120a, INK, 1);
    g.fillStyle(0xf97316, 1).fillRect(38, counterTopY + 22, 20, 6);
    g.fillStyle(0xfef08a, 1).fillRect(42, counterTopY + 24, 12, 3);
    // Kuali besi besar di atas tungku
    g.fillStyle(0x27272a, 1).fillEllipse(54, counterTopY + 6, 62, 26);
    g.lineStyle(2, INK, 1).strokeEllipse(54, counterTopY + 6, 62, 26);
    // Kuah rendang cokelat pekat + potongan daging
    g.fillStyle(0x6b2e0e, 1).fillEllipse(54, counterTopY + 5, 48, 16);
    g.fillStyle(0x9a4317, 1).fillCircle(44, counterTopY + 4, 4).fillCircle(60, counterTopY + 6, 5).fillCircle(53, counterTopY + 2, 4);
    // Pegangan kuali + senduk kayu
    g.fillStyle(0x3f3f46, 1).fillRect(20, counterTopY + 2, 7, 5).fillRect(81, counterTopY + 2, 7, 5);
    g.lineStyle(3, WOOD_LIGHT, 1).lineBetween(62, counterTopY + 4, 88, counterTopY - 12);

    // Talenan kayu + cobek bumbu di kanan meja
    outlinedRect(g, 106, counterTopY + 8, 36, 22, WOOD_LIGHT, WOOD_DARK, 1);
    g.fillStyle(0xdc2626, 1).fillRect(114, counterTopY + 14, 8, 4).fillRect(124, counterTopY + 18, 8, 4);
    g.fillStyle(0x52525b, 1).fillEllipse(160, counterTopY + 18, 24, 16);
    g.lineStyle(1, INK, 1).strokeEllipse(160, counterTopY + 18, 24, 16);
  } else if (level === 2) {
    // Kompor gas dua tungku stainless + tombol + 2 panci/kuali
    outlinedRect(g, 14, counterTopY + 4, 114, 28, STEEL_HI, STEEL_DARK, 2);
    // 2 kenop kontrol depan
    g.fillStyle(0x1c1917, 1).fillCircle(42, counterTopY + 27, 3).fillCircle(98, counterTopY + 27, 3);
    g.fillStyle(0xef4444, 1).fillRect(41, counterTopY + 25, 2, 2).fillRect(97, counterTopY + 25, 2, 2);
    // Tungku kiri + nyala api biru tipis + kuali rendang
    g.fillStyle(0x38bdf8, 0.9).fillEllipse(44, counterTopY + 16, 36, 8);
    g.fillStyle(0x27272a, 1).fillEllipse(44, counterTopY + 5, 44, 22);
    g.lineStyle(2, INK, 1).strokeEllipse(44, counterTopY + 5, 44, 22);
    g.fillStyle(0x6b2e0e, 1).fillEllipse(44, counterTopY + 4, 34, 13);
    // Tungku kanan + api biru + panci gulai kuning
    g.fillStyle(0x38bdf8, 0.9).fillEllipse(98, counterTopY + 16, 34, 8);
    outlinedRect(g, 80, counterTopY - 4, 36, 20, STEEL, INK, 2);
    g.fillStyle(0xeab308, 1).fillEllipse(98, counterTopY - 3, 30, 10);
    g.lineStyle(2, INK, 1).strokeEllipse(98, counterTopY - 3, 34, 12);
    // Mangkuk bumbu & senduk di kanan
    outlinedRect(g, 140, counterTopY + 10, 34, 18, WOOD_MID, INK, 1);
    g.fillStyle(CREAM, 1).fillCircle(150, counterTopY + 18, 6).fillCircle(164, counterTopY + 18, 6);
  } else {
    // Lv3: Dapur besar 3 tungku komersial + deretan periuk tembaga & kuali rendang raksasa
    outlinedRect(g, 10, counterTopY + 3, 172, 29, STEEL_HI, STEEL_DARK, 2);
    // 3 kenop kompor komersial
    for (const kx of [36, 92, 148]) {
      g.fillStyle(0x1c1917, 1).fillCircle(kx, counterTopY + 27, 3);
      g.fillStyle(GOLD_BRIGHT, 1).fillRect(kx - 1, counterTopY + 25, 2, 2);
    }
    // Kuali raksasa kiri (rendang)
    g.fillStyle(0x27272a, 1).fillEllipse(38, counterTopY + 4, 48, 22);
    g.lineStyle(2, INK, 1).strokeEllipse(38, counterTopY + 4, 48, 22);
    g.fillStyle(0x6b2e0e, 1).fillEllipse(38, counterTopY + 3, 38, 14);
    g.fillStyle(0xb45309, 1).fillCircle(31, counterTopY + 3, 4).fillCircle(44, counterTopY + 4, 4);
    // Periuk tembaga tengah (gulai tunjang/kakap)
    outlinedRect(g, 72, counterTopY - 6, 40, 22, 0xb87333, INK, 2);
    g.fillStyle(GOLD_BRIGHT, 0.6).fillRect(76, counterTopY - 3, 5, 16);
    g.fillStyle(0xf59e0b, 1).fillEllipse(92, counterTopY - 5, 34, 11);
    g.lineStyle(2, INK, 1).strokeEllipse(92, counterTopY - 5, 38, 12);
    // Periuk bertutup kanan (ayam pop / kuah)
    outlinedRect(g, 126, counterTopY - 4, 42, 20, STEEL, INK, 2);
    g.fillStyle(STEEL_HI, 1).fillEllipse(147, counterTopY - 6, 40, 12);
    g.lineStyle(2, INK, 1).strokeEllipse(147, counterTopY - 6, 40, 12);
    g.fillStyle(GOLD_BRIGHT, 1).fillCircle(147, counterTopY - 12, 4);
    g.lineStyle(1, INK, 1).strokeCircle(147, counterTopY - 12, 4);
  }
}

// ===========================================================================
// 3. ETALASE KACA (Lv1 244x178, Lv2 248x182, Lv3 264x216 dengan atap gonjong)
// ===========================================================================
function drawEtalase(g: Phaser.GameObjects.Graphics, level: UpgradeLevel): void {
  const w = level === 1 ? 244 : level === 2 ? 248 : 264;
  const h = level === 1 ? 178 : level === 2 ? 182 : 216;
  // Offset tubuh lemari etalase di dalam tekstur
  const bodyX = level === 3 ? 12 : 4;
  const bodyW = w - bodyX * 2;
  const bodyY = level === 3 ? 38 : 4;
  const bodyH = h - bodyY - 4;

  // --- Atap Gonjong Rumah Gadang khusus Lv3 (y: 0..44) ---
  if (level === 3) {
    // Lengkung atap gonjong kiri-tengah-kanan
    g.fillStyle(0x3a1c14, 1);
    g.beginPath();
    g.moveTo(4, 10); // ujung gonjong kiri
    g.lineTo(38, 30);
    g.lineTo(106, 26);
    g.lineTo(132, 4); // puncak gonjong tengah
    g.lineTo(158, 26);
    g.lineTo(226, 30);
    g.lineTo(260, 10); // ujung gonjong kanan
    g.lineTo(254, 42);
    g.lineTo(10, 42);
    g.closePath();
    g.fillPath();
    g.lineStyle(2, INK, 1).strokePath();

    // Lapisan atap marun-emas & lis emas sepanjang tepi melengkung
    g.lineStyle(3, GOLD_BRIGHT, 1);
    g.beginPath();
    g.moveTo(6, 12);
    g.lineTo(40, 32);
    g.lineTo(108, 28);
    g.lineTo(132, 7);
    g.lineTo(156, 28);
    g.lineTo(224, 32);
    g.lineTo(258, 12);
    g.strokePath();

    // Hiasan segitiga singok (motif songket marun-emas) di tengah atap
    g.fillStyle(MAROON, 1).fillTriangle(110, 38, 154, 38, 132, 13);
    g.lineStyle(2, GOLD_BRIGHT, 1).strokeTriangle(110, 38, 154, 38, 132, 13);
    g.fillStyle(GOLD_PALE, 1).fillCircle(132, 28, 3);
    // Puncak kemuncak emas di 3 ujung gonjong
    for (const [gx, gy] of [
      [5, 8],
      [132, 3],
      [259, 8],
    ] as const) {
      g.fillStyle(GOLD_BRIGHT, 1).fillCircle(gx, gy, 3);
    }
  }

  // --- Kerangka Kayu Etalase ---
  const frameWood = level === 1 ? WOOD_MID : level === 2 ? TEAK_MID : TEAK_DARK;
  const topWood = level === 1 ? WOOD_LIGHT : level === 2 ? TEAK_HI : MAROON_DARK;

  // Kanopi atas lemari
  outlinedRect(g, bodyX, bodyY, bodyW, 28, topWood);
  if (level >= 2) {
    // Lis emas di kanopi
    g.fillStyle(GOLD_BRIGHT, 1).fillRect(bodyX + 4, bodyY + 4, bodyW - 8, 3);
    g.fillStyle(GOLD, 1).fillRect(bodyX + 4, bodyY + 22, bodyW - 8, 3);
  }
  if (level === 3) {
    // Ukiran Minang berpola ketupat di kanopi
    for (let ux = bodyX + 14; ux < bodyX + bodyW - 14; ux += 18) {
      g.fillStyle(GOLD_BRIGHT, 1).fillRect(ux, bodyY + 11, 6, 6);
      g.fillStyle(MAROON_LIGHT, 1).fillRect(ux + 2, bodyY + 13, 2, 2);
    }
  }

  // Bingkai samping & bagian kaca transparan agar dapur kaca di belakang tetap terlihat (y: bodyY+28 .. bodyY+bodyH-42)
  const glassY = bodyY + 28;
  const glassH = bodyH - 70;
  const gx = bodyX + 10;
  const gw = bodyW - 20;

  // Tiang bingkai kayu kiri-kanan & rel atas-bawah kaca
  outlinedRect(g, bodyX, glassY, 10, glassH, frameWood);
  outlinedRect(g, bodyX + bodyW - 10, glassY, 10, glassH, frameWood);
  g.fillStyle(frameWood, 1).fillRect(gx, glassY, gw, 4).fillRect(gx, glassY + glassH - 4, gw, 4);

  // Kaca bening semi-transparan bagian dalam
  const glassFill = level === 1 ? 0xd8f3fa : level === 2 ? 0xf3ead3 : 0xf7ebd0;
  g.fillStyle(glassFill, 0.22).fillRect(gx, glassY + 4, gw, glassH - 8);

  // Lampu hangat di dalam rak (Lv2 & Lv3)
  if (level >= 2) {
    g.fillStyle(GOLD_PALE, 0.85).fillRect(gx + 6, glassY + 5, gw - 12, 4);
    g.fillStyle(0xffdf8e, level === 3 ? 0.35 : 0.25).fillRect(gx + 2, glassY + 9, gw - 4, 24);
    g.fillStyle(0xffdf8e, level === 3 ? 0.22 : 0.14).fillRect(gx + 2, glassY + 33, gw - 4, 24);
  }

  // 2 rak kaca dalam etalase
  const shelf1Y = glassY + Math.round(glassH * 0.38);
  const shelf2Y = glassY + Math.round(glassH * 0.7);
  for (const sy of [shelf1Y, shelf2Y]) {
    g.fillStyle(0x9bd3e6, 0.9).fillRect(gx, sy, gw, 4);
    g.fillStyle(0xffffff, 0.85).fillRect(gx, sy, gw, 1);
    if (level >= 2) {
      g.fillStyle(GOLD_PALE, 0.7).fillRect(gx + 8, sy + 4, gw - 16, 2);
    }
  }

  // Garis kilau diagonal statis lembut di kaca
  g.fillStyle(0xffffff, 0.35);
  g.fillTriangle(gx + 16, glassY + 6, gx + 44, glassY + 6, gx + 6, glassY + glassH - 8);
  g.fillTriangle(gx + gw - 52, glassY + 6, gx + gw - 36, glassY + 6, gx + gw - 74, glassY + glassH - 8);

  // Tiang pemisah tengah kaca
  outlinedRect(g, Math.round(w / 2) - 4, glassY, 8, glassH, frameWood, INK, 1);
  if (level >= 2) {
    g.fillStyle(GOLD_BRIGHT, 1).fillRect(Math.round(w / 2) - 1, glassY + 2, 2, glassH - 4);
    // Bingkai bergaris emas mengelilingi kaca
    g.lineStyle(2, GOLD_BRIGHT, 1).strokeRect(gx - 2, glassY + 2, gw + 4, glassH - 4);
  }

  // Kabinet bawah (y: glassY + glassH .. bodyY + bodyH)
  const cabY = glassY + glassH;
  const cabH = bodyH - (cabY - bodyY);
  outlinedRect(g, bodyX, cabY, bodyW, cabH, frameWood);
  // 4 panel kabinet (warna agak gelap agar angka porsi putih di y=242 tetap sangat terbaca)
  const panelCount = 4;
  const pad = 8;
  const gap = 6;
  const pw = Math.floor((bodyW - pad * 2 - gap * (panelCount - 1)) / panelCount);
  for (let i = 0; i < panelCount; i += 1) {
    const px = bodyX + pad + i * (pw + gap);
    const fill = level === 3 ? MAROON_DARK : level === 2 ? TEAK_DARK : WOOD_DARK;
    outlinedRect(g, px, cabY + 6, pw, cabH - 12, fill, level >= 2 ? GOLD : INK, 1);
    if (level === 3) {
      g.fillStyle(GOLD_BRIGHT, 1).fillRect(px + Math.floor(pw / 2) - 3, cabY + Math.floor(cabH / 2) - 2, 6, 4);
    }
  }
  if (level >= 2) {
    g.fillStyle(GOLD_BRIGHT, 1).fillRect(bodyX + 2, cabY + 1, bodyW - 4, 2);
  }
}

// ===========================================================================
// 4. LAMPU GANTUNG (Lv1 64x70, Lv2 176x76, Lv3 192x86)
// ===========================================================================
function drawLampu(g: Phaser.GameObjects.Graphics, level: UpgradeLevel): void {
  if (level === 1) {
    // Satu lampu gantung bohlam hangat
    const cx = 32;
    // Dudukan atap + kabel
    outlinedRect(g, cx - 8, 2, 16, 6, TEAK_DARK, INK, 1);
    g.lineStyle(3, INK, 1).lineBetween(cx, 8, cx, 32);
    // Halo cahaya lembut
    g.fillStyle(GOLD_PALE, 0.35).fillCircle(cx, 48, 22);
    g.fillStyle(GOLD_BRIGHT, 0.25).fillCircle(cx, 48, 14);
    // Kap lampu corong logam cokelat tua + lis kuning
    g.fillStyle(TEAK_DARK, 1).fillTriangle(cx - 18, 44, cx + 18, 44, cx, 28);
    g.lineStyle(2, INK, 1).strokeTriangle(cx - 18, 44, cx + 18, 44, cx, 28);
    g.fillStyle(GOLD, 1).fillRect(cx - 16, 42, 32, 3);
    // Bohlam menyala
    g.fillStyle(GOLD_PALE, 1).fillCircle(cx, 50, 8);
    g.lineStyle(2, GOLD, 1).strokeCircle(cx, 50, 8);
    g.fillStyle(0xffffff, 1).fillCircle(cx - 2, 48, 3);
    return;
  }

  if (level === 2) {
    // Tiga lampu anyaman rotan menggantung dari balok kayu
    outlinedRect(g, 14, 2, 148, 8, TEAK_DARK, INK, 2);
    g.fillStyle(GOLD, 1).fillRect(18, 5, 140, 2);

    const pendants = [
      { cx: 34, cordEnd: 30 },
      { cx: 88, cordEnd: 38 },
      { cx: 142, cordEnd: 30 },
    ];
    for (const { cx, cordEnd } of pendants) {
      g.lineStyle(2, INK, 1).lineBetween(cx, 10, cx, cordEnd);
      // Cahaya hangat di bawah kap rotan
      g.fillStyle(GOLD_PALE, 0.32).fillCircle(cx, cordEnd + 22, 20);
      // Kubah anyaman rotan
      g.fillStyle(0xc88d4b, 1).fillRoundedRect(cx - 19, cordEnd, 38, 24, { tl: 16, tr: 16, bl: 4, br: 4 });
      g.lineStyle(2, INK, 1).strokeRoundedRect(cx - 19, cordEnd, 38, 24, { tl: 16, tr: 16, bl: 4, br: 4 });
      // Pola silang anyaman rotan
      g.lineStyle(1, WOOD_DARK, 0.9);
      for (let rx = cx - 14; rx <= cx + 14; rx += 7) {
        g.lineBetween(rx, cordEnd + 3, rx, cordEnd + 22);
      }
      g.lineBetween(cx - 17, cordEnd + 9, cx + 17, cordEnd + 9);
      g.lineBetween(cx - 18, cordEnd + 16, cx + 18, cordEnd + 16);
      // Cahaya bohlam mengintip di dasar kap
      g.fillStyle(GOLD_PALE, 1).fillEllipse(cx, cordEnd + 24, 24, 7);
      g.fillStyle(0xffffff, 0.95).fillEllipse(cx, cordEnd + 24, 12, 4);
    }
    return;
  }

  // Lv3: Lampu gantung besar bergaya chandelier Minang (emas & marun)
  const cx = 96;
  // Halo besar hangat
  g.fillStyle(GOLD_PALE, 0.25).fillEllipse(cx, 54, 178, 56);
  // Medali atap & rantai emas
  outlinedRect(g, cx - 22, 2, 44, 8, MAROON_DARK, GOLD_BRIGHT, 2);
  g.lineStyle(4, GOLD, 1).lineBetween(cx, 10, cx, 32);
  g.lineStyle(2, GOLD_PALE, 1).lineBetween(cx, 12, cx, 30);

  // Lengan melengkung chandelier kiri & kanan
  g.lineStyle(4, GOLD, 1);
  g.lineBetween(cx, 32, cx - 64, 44);
  g.lineBetween(cx, 32, cx + 64, 44);
  g.lineBetween(cx, 36, cx - 34, 52);
  g.lineBetween(cx, 36, cx + 34, 52);
  g.lineStyle(2, INK, 0.7).lineBetween(cx - 66, 46, cx + 66, 46);

  // Badan tengah chandelier bermotif marun-emas + rumbai
  outlinedRect(g, cx - 16, 26, 32, 28, MAROON, GOLD_BRIGHT, 2);
  g.fillStyle(GOLD_BRIGHT, 1).fillTriangle(cx - 10, 54, cx + 10, 54, cx, 72);
  g.lineStyle(1, INK, 1).strokeTriangle(cx - 10, 54, cx + 10, 54, cx, 72);
  // Rumbai emas kecil
  for (const tx of [cx - 64, cx - 34, cx + 34, cx + 64]) {
    g.fillStyle(MAROON, 1).fillRect(tx - 2, 58, 4, 10);
    g.fillStyle(GOLD_BRIGHT, 1).fillRect(tx - 2, 66, 4, 4);
  }

  // 5 lentera kaca menyala hangat
  const globes = [
    { x: cx - 64, y: 42 },
    { x: cx - 34, y: 50 },
    { x: cx, y: 40 },
    { x: cx + 34, y: 50 },
    { x: cx + 64, y: 42 },
  ];
  for (const b of globes) {
    g.fillStyle(GOLD_PALE, 0.45).fillCircle(b.x, b.y, 16);
    g.fillStyle(GOLD_PALE, 1).fillCircle(b.x, b.y, 9);
    g.lineStyle(2, GOLD, 1).strokeCircle(b.x, b.y, 9);
    g.fillStyle(0xffffff, 1).fillCircle(b.x - 2, b.y - 2, 3);
  }
}

// ===========================================================================
// 5. KIPAS ANGIN (housing + rotor berputar + tirai jendela Lv3)
// ===========================================================================
function drawKipasHousing(g: Phaser.GameObjects.Graphics, level: UpgradeLevel): void {
  if (level === 1) {
    // Kipas dinding kecil: dudukan dinding + sangkar kawat pelindung
    const cx = 30;
    const cy = 30;
    outlinedRect(g, cx - 6, cy + 12, 12, 14, TEAK_DARK, INK, 1);
    g.fillStyle(0x27272a, 0.2).fillCircle(cx, cy, 24);
    g.lineStyle(3, 0x4b5563, 1).strokeCircle(cx, cy, 24);
    g.lineStyle(1, STEEL_HI, 0.8).strokeCircle(cx, cy, 17);
    g.lineStyle(1, 0x4b5563, 0.65);
    for (let i = 0; i < 8; i += 1) {
      const a = (i * Math.PI) / 4;
      g.lineBetween(cx, cy, cx + Math.cos(a) * 23, cy + Math.sin(a) * 23);
    }
    return;
  }

  if (level === 2) {
    // Kipas langit-langit: batang kuningan dari atap + rumah motor kayu
    const cx = 58;
    outlinedRect(g, cx - 12, 4, 24, 8, TEAK_DARK, GOLD, 2);
    outlinedRect(g, cx - 3, 12, 6, 42, GOLD, INK, 1);
    g.fillStyle(TEAK_DARK, 1).fillCircle(cx, 58, 12);
    g.lineStyle(2, GOLD_BRIGHT, 1).strokeCircle(cx, 58, 12);
    return;
  }

  // Lv3: Dua kipas langit-langit (dudukan & rumah motor emas di x=44 dan x=124 dalam tekstur 166x104)
  const fans = [
    { cx: 44, motorY: 56 },
    { cx: 124, motorY: 68 },
  ];
  // Balok penghubung langit-langit
  outlinedRect(g, 24, 2, 120, 8, TEAK_DARK, GOLD, 2);
  for (const f of fans) {
    outlinedRect(g, f.cx - 10, 4, 20, 8, MAROON_DARK, GOLD_BRIGHT, 1);
    outlinedRect(g, f.cx - 3, 12, 6, f.motorY - 14, GOLD_BRIGHT, INK, 1);
    g.fillStyle(MAROON_DARK, 1).fillCircle(f.cx, f.motorY, 11);
    g.lineStyle(2, GOLD_BRIGHT, 1).strokeCircle(f.cx, f.motorY, 11);
  }
}

function drawFanBlades(
  g: Phaser.GameObjects.Graphics,
  size: number,
  bladeCount: number,
  bladeLen: number,
  bladeW: number,
  bladeColor: number,
  trimColor: number,
): void {
  const cx = size / 2;
  const cy = size / 2;
  for (let i = 0; i < bladeCount; i += 1) {
    const a = (i * Math.PI * 2) / bladeCount;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    const px = -sin;
    const py = cos;
    const x0 = cx + cos * 6;
    const y0 = cy + sin * 6;
    const x1 = cx + cos * bladeLen;
    const y1 = cy + sin * bladeLen;

    g.fillStyle(bladeColor, 1);
    g.beginPath();
    g.moveTo(x0 + px * (bladeW * 0.35), y0 + py * (bladeW * 0.35));
    g.lineTo(x1 + px * (bladeW * 0.5), y1 + py * (bladeW * 0.5));
    g.lineTo(x1 - px * (bladeW * 0.5), y1 - py * (bladeW * 0.5));
    g.lineTo(x0 - px * (bladeW * 0.35), y0 - py * (bladeW * 0.35));
    g.closePath();
    g.fillPath();
    g.lineStyle(2, INK, 1).strokePath();

    // Ujung bilah dekoratif
    const tx = cx + cos * (bladeLen - 5);
    const ty = cy + sin * (bladeLen - 5);
    g.fillStyle(trimColor, 1).fillCircle(tx, ty, Math.max(2, bladeW * 0.25));
  }
  // Hub tengah
  g.fillStyle(trimColor, 1).fillCircle(cx, cy, 6);
  g.lineStyle(2, INK, 1).strokeCircle(cx, cy, 6);
}

function drawCurtainRod(g: Phaser.GameObjects.Graphics): void {
  outlinedRect(g, 8, 4, 232, 6, GOLD, INK, 1);
  g.fillStyle(GOLD_PALE, 0.85).fillRect(10, 5, 228, 2);
  // Ujung finial kayu emas
  g.fillStyle(GOLD_BRIGHT, 1).fillCircle(7, 7, 5).fillCircle(241, 7, 5);
  g.lineStyle(1, INK, 1).strokeCircle(7, 7, 5).strokeCircle(241, 7, 5);
}

function drawCurtain(g: Phaser.GameObjects.Graphics, isLeft: boolean): void {
  const w = 46;
  const h = 106;
  // Tirai marun bergelombang dengan pita pengikat emas
  g.fillStyle(MAROON, 1);
  g.beginPath();
  if (isLeft) {
    g.moveTo(2, 2);
    g.lineTo(w - 4, 2);
    g.lineTo(w - 14, 52);
    g.lineTo(w - 6, h - 4);
    g.lineTo(2, h - 4);
  } else {
    g.moveTo(4, 2);
    g.lineTo(w - 2, 2);
    g.lineTo(w - 2, h - 4);
    g.lineTo(6, h - 4);
    g.lineTo(14, 52);
  }
  g.closePath();
  g.fillPath();
  g.lineStyle(2, INK, 1).strokePath();

  // Lipatan kain gelap & sorotan
  g.lineStyle(2, MAROON_DARK, 0.85);
  for (const fx of [12, 22, 32]) {
    g.lineBetween(fx, 4, fx + (isLeft ? -3 : 3), h - 6);
  }
  // Lis songket emas di tepi dalam & bawah
  const innerX = isLeft ? w - 13 : 9;
  g.fillStyle(GOLD_BRIGHT, 1).fillRect(innerX, 4, 3, h - 10);
  g.fillStyle(GOLD_BRIGHT, 1).fillRect(4, h - 9, w - 8, 4);
  // Pita pengikat emas di pinggang tirai
  outlinedRect(g, isLeft ? 2 : 12, 50, 32, 6, GOLD_BRIGHT, INK, 1);
}

// ===========================================================================
// 6. LANTAI KAYU JATI (904 x 286) — hanya area lantai trapesium, perabot asli di-cutout!
// ===========================================================================
interface Span {
  x0: number;
  x1: number;
}

/** Memotong rentang horizontal `[x0, x1]` terhadap siluet perabot asli agar tidak mewarnai benda Lv0. */
function subtractRectsFromSpan(span: Span, y0: number, y1: number, exclusions: readonly Rect[]): Span[] {
  let spans: Span[] = [span];
  for (const r of exclusions) {
    if (r.y + r.h <= y0 || r.y >= y1) continue;
    const next: Span[] = [];
    for (const s of spans) {
      if (r.x + r.w <= s.x0 || r.x >= s.x1) {
        next.push(s);
        continue;
      }
      if (s.x0 < r.x) next.push({ x0: s.x0, x1: r.x });
      if (s.x1 > r.x + r.w) next.push({ x0: r.x + r.w, x1: s.x1 });
    }
    spans = next;
    if (spans.length === 0) break;
  }
  return spans;
}

function floorEdgeX(worldY: number): { left: number; right: number } {
  const t = Phaser.Math.Clamp(
    (worldY - FLOOR_TRAPEZOID.topY) / (FLOOR_TRAPEZOID.bottomY - FLOOR_TRAPEZOID.topY),
    0,
    1,
  );
  const left = Math.round(Phaser.Math.Linear(FLOOR_TRAPEZOID.topLeftX, FLOOR_TRAPEZOID.bottomLeftX, t));
  const right = Math.round(Phaser.Math.Linear(FLOOR_TRAPEZOID.topRightX, FLOOR_TRAPEZOID.bottomRightX, t));
  return { left, right };
}

function drawLantai(g: Phaser.GameObjects.Graphics, level: UpgradeLevel): void {
  const ox = FLOOR_TRAPEZOID.originX;
  const oy = FLOOR_TRAPEZOID.originY;

  // Palet papan per level
  const palette =
    level === 1
      ? {
          planks: [0xe3ba84, 0xd9ad74, 0xe8c491, 0xd4a56b],
          seam: 0xa47644,
          hi: 0xf4dbb4,
          gloss: 0xfff5e0,
          glossAlpha: 0.14,
        }
      : {
          // Lv2 & Lv3: kayu jati gelap mengilap
          planks: [0x6e3d21, 0x5f331a, 0x7a4627, 0x562d16],
          seam: 0x33180b,
          hi: 0x9b5f38,
          gloss: 0xfbe5b0,
          glossAlpha: 0.24,
        };

  const plankHeight = 16;
  const stripStep = 2; // Resolusi 2px mengikuti tepi miring dinding & siluet perabot secara halus

  for (let worldY = FLOOR_TRAPEZOID.topY; worldY < FLOOR_TRAPEZOID.bottomY; worldY += stripStep) {
    const stripH = Math.min(stripStep, FLOOR_TRAPEZOID.bottomY - worldY);
    const plankIdx = Math.floor((worldY - FLOOR_TRAPEZOID.topY) / plankHeight);
    const withinPlank = (worldY - FLOOR_TRAPEZOID.topY) % plankHeight;
    const { left, right } = floorEdgeX(worldY + stripH / 2);

    const spans = subtractRectsFromSpan(
      { x0: left, x1: right },
      worldY,
      worldY + stripH,
      FLOOR_EXCLUSION_RECTS,
    );

    const baseColor = palette.planks[plankIdx % palette.planks.length];
    const isSeam = withinPlank >= plankHeight - stripStep;
    const isTopHighlight = withinPlank < stripStep;

    for (const s of spans) {
      const lx = s.x0 - ox;
      const ly = worldY - oy;
      const lw = s.x1 - s.x0;
      if (lw <= 0) continue;

      g.fillStyle(isSeam ? palette.seam : baseColor, 1).fillRect(lx, ly, lw, stripH);

      if (isTopHighlight) {
        g.fillStyle(palette.hi, level === 1 ? 0.65 : 0.45).fillRect(lx, ly, lw, 1);
      }

      // Sambungan vertikal antar-papan (staggered)
      const jointOffset = (plankIdx * 73) % 130;
      for (let jx = Math.ceil((s.x0 - jointOffset) / 130) * 130 + jointOffset; jx < s.x1; jx += 130) {
        g.fillStyle(palette.seam, 0.85).fillRect(jx - ox, ly, 2, stripH);
      }

      // Kilau pernis / cahaya jendela (khususnya sangat menonjol di kayu jati mengilap Lv2 & Lv3)
      if (!isSeam && withinPlank >= 4 && withinPlank <= 8) {
        const glossX = 165 + ((plankIdx * 47) % 580);
        const gx0 = Math.max(s.x0, glossX);
        const gx1 = Math.min(s.x1, glossX + (level === 1 ? 70 : 120));
        if (gx1 > gx0) {
          g.fillStyle(palette.gloss, palette.glossAlpha).fillRect(gx0 - ox, ly, gx1 - gx0, stripH);
        }
      }
    }
  }

  // Permadani motif songket Minangkabau di area kosong tengah-bawah khusus Lv3
  if (level === 3) {
    const rx = SONGKET_RUG_RECT.x - ox;
    const ry = SONGKET_RUG_RECT.y - oy;
    const rw = SONGKET_RUG_RECT.w;
    const rh = SONGKET_RUG_RECT.h;

    // Bayangan tipis permadani
    g.fillStyle(0x1a0b05, 0.35).fillRect(rx + 4, ry + 5, rw - 4, rh);

    // Rumbai emas kiri & kanan
    for (let fy = ry + 3; fy < ry + rh - 2; fy += 4) {
      g.fillStyle(GOLD_BRIGHT, 1).fillRect(rx, fy, 7, 2);
      g.fillStyle(GOLD_BRIGHT, 1).fillRect(rx + rw - 7, fy, 7, 2);
    }

    // Badan permadani merah marun + bingkai ganda emas songket
    outlinedRect(g, rx + 7, ry, rw - 14, rh, MAROON_DARK, INK, 2);
    g.fillStyle(MAROON, 1).fillRect(rx + 12, ry + 5, rw - 24, rh - 10);
    g.lineStyle(2, GOLD_BRIGHT, 1).strokeRect(rx + 12, ry + 5, rw - 24, rh - 10);
    g.lineStyle(1, GOLD, 0.9).strokeRect(rx + 18, ry + 11, rw - 36, rh - 22);

    // Barisan segitiga pucuk rebung emas di tepi atas & bawah
    for (let px = rx + 24; px <= rx + rw - 32; px += 14) {
      g.fillStyle(GOLD_BRIGHT, 1).fillTriangle(px, ry + 11, px + 10, ry + 11, px + 5, ry + 18);
      g.fillStyle(GOLD_BRIGHT, 1).fillTriangle(px, ry + rh - 11, px + 10, ry + rh - 11, px + 5, ry + rh - 18);
    }

    // Tiga medali ketupat songket emas di tengah permadani
    const cy = ry + Math.floor(rh / 2);
    for (const cx of [rx + Math.floor(rw * 0.28), rx + Math.floor(rw * 0.5), rx + Math.floor(rw * 0.72)]) {
      g.fillStyle(GOLD_BRIGHT, 1).fillTriangle(cx, cy - 16, cx + 20, cy, cx, cy + 16);
      g.fillStyle(GOLD_BRIGHT, 1).fillTriangle(cx, cy - 16, cx - 20, cy, cx, cy + 16);
      g.fillStyle(MAROON_DARK, 1).fillTriangle(cx, cy - 10, cx + 12, cy, cx, cy + 10);
      g.fillStyle(MAROON_DARK, 1).fillTriangle(cx, cy - 10, cx - 12, cy, cx, cy + 10);
      g.fillStyle(GOLD_PALE, 1).fillRect(cx - 3, cy - 3, 6, 6);
    }
  }
}

// ===========================================================================
// API publik: generate seluruh tekstur sekali per instance game (idempoten)
// ===========================================================================
export function generateUpgradeTextures(scene: Phaser.Scene): void {
  const levels: UpgradeLevel[] = [1, 2, 3];

  for (const lv of levels) {
    const meja = UPGRADE_VISUAL_SPECS.meja_kursi[lv];
    makeTexture(scene, meja.textureKey, meja.width, meja.height, (g) => drawMejaKursi(g, lv));

    const dapur = UPGRADE_VISUAL_SPECS.dapur[lv];
    makeTexture(scene, dapur.textureKey, dapur.width, dapur.height, (g) => drawDapur(g, lv));

    const etalase = UPGRADE_VISUAL_SPECS.etalase[lv];
    makeTexture(scene, etalase.textureKey, etalase.width, etalase.height, (g) => drawEtalase(g, lv));

    const lampu = UPGRADE_VISUAL_SPECS.lampu[lv];
    makeTexture(scene, lampu.textureKey, lampu.width, lampu.height, (g) => drawLampu(g, lv));

    const kipas = UPGRADE_VISUAL_SPECS.kipas[lv];
    makeTexture(scene, kipas.textureKey, kipas.width, kipas.height, (g) => drawKipasHousing(g, lv));

    const lantai = UPGRADE_VISUAL_SPECS.lantai[lv];
    makeTexture(scene, lantai.textureKey, lantai.width, lantai.height, (g) => drawLantai(g, lv));
  }

  // Tekstur sub-bagian beranimasi (bilah kipas berputar + batang & tirai jendela)
  makeTexture(scene, AUX_UPGRADE_TEXTURES.kipasLv1Blades, 44, 44, (g) =>
    drawFanBlades(g, 44, 4, 18, 9, 0x4f7942, GOLD_BRIGHT),
  );
  makeTexture(scene, AUX_UPGRADE_TEXTURES.kipasLv2Blades, 104, 104, (g) =>
    drawFanBlades(g, 104, 4, 46, 13, TEAK_HI, GOLD_BRIGHT),
  );
  makeTexture(scene, AUX_UPGRADE_TEXTURES.kipasLv3Blades, 84, 84, (g) =>
    drawFanBlades(g, 84, 4, 37, 11, TEAK_DARK, GOLD_BRIGHT),
  );
  makeTexture(scene, AUX_UPGRADE_TEXTURES.kipasLv3Rod, 248, 14, drawCurtainRod);
  makeTexture(scene, AUX_UPGRADE_TEXTURES.kipasLv3CurtainLeft, 46, 106, (g) => drawCurtain(g, true));
  makeTexture(scene, AUX_UPGRADE_TEXTURES.kipasLv3CurtainRight, 46, 106, (g) => drawCurtain(g, false));
}
