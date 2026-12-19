/**
 * [Eksperimen Bagian B] Spesifikasi visual perabot untuk level 1..3.
 *
 * Data MURNI tanpa import `phaser` agar dapat diuji di Vitest dan aman SSR.
 * Koordinat mengikuti kanvas 960x540 (`public/assets/bg/lapau-interior.png`).
 * Level 0 = tanpa overlay (menampilkan gambar latar asli).
 */
import type { OwnedUpgrades, UpgradeId, UpgradeLevel } from '@/lib/types';
import { UPGRADE_IDS } from '@/lib/upgrades';
import type { Rect } from '@/game/renovation-logic';

export type UpgradeDepthMode = 'background' | 'ysort' | 'ceiling';
export type UpgradeAnimationKind = 'steam' | 'spin' | 'sway' | 'shine';

export interface UpgradePlacement {
  x: number;
  y: number;
  originX: number;
  originY: number;
  depthMode: UpgradeDepthMode;
  /** Offset kecil di dalam kategori depthMode (mis. lantai=1, etalase=8). */
  depthOffset?: number;
}

export interface UpgradeVisualLayer {
  layerId: string;
  upgradeId: UpgradeId;
  level: UpgradeLevel;
  textureKey: string;
  placement: UpgradePlacement;
  width: number;
  height: number;
  animation?: UpgradeAnimationKind;
  animationVariant?: 'left' | 'right' | 'low' | 'high';
  /** Jika true, layer ini merupakan bagian procedural tambahan yang hanya dipasang saat bukan PNG override. */
  skipWhenOverridden?: boolean;
}

export interface UpgradeLevelSpec {
  upgradeId: UpgradeId;
  level: UpgradeLevel;
  textureKey: string;
  overrideFile: string;
  width: number;
  height: number;
  placements: readonly UpgradePlacement[];
  coverRects: readonly Rect[];
  coverRect: Rect;
  /** Area klik & glow saat Mode Renovasi untuk level ini (menyesuaikan ukuran benda baru). */
  highlightRects: readonly Rect[];
  animations: readonly UpgradeAnimationKind[];
  /** Tint pencahayaan ruangan hangat opsional (khusus Lampu Lv3). */
  roomTint?: { color: number; alpha: number };
  layers: readonly UpgradeVisualLayer[];
}

/** Geometri lantai trapesium interior pada `lapau-interior.png` (960x540). */
export const FLOOR_TRAPEZOID = {
  topY: 225,
  bottomY: 507,
  topLeftX: 99,
  topRightX: 861,
  bottomLeftX: 31,
  bottomRightX: 929,
  originX: 28,
  originY: 224,
  width: 904,
  height: 286,
} as const;

/**
 * Siluet perabot bawaan di `lapau-interior.png` yang TIDAK boleh ditimpa warna lantai,
 * sehingga saat hanya `lantai` yang di-upgrade (perabot lain Lv0), benda asli tetap utuh.
 */
export const FLOOR_EXCLUSION_RECTS: readonly Rect[] = [
  // Meja dapur/kasir kiri (tepat mengikuti badan & kaki meja asli)
  { x: 77, y: 232, w: 165, h: 90 },
  // Bagian bawah etalase kaca
  { x: 468, y: 224, w: 230, h: 37 },
  // Meja kiri (daun meja + 2 kaki + 2 bangku samping + bangku depan)
  { x: 353, y: 291, w: 86, h: 52 },
  { x: 357, y: 343, w: 10, h: 42 },
  { x: 424, y: 343, w: 10, h: 42 },
  { x: 322, y: 317, w: 28, h: 53 },
  { x: 441, y: 317, w: 27, h: 53 },
  { x: 376, y: 358, w: 36, h: 40 },
  // Meja tengah (daun meja + 2 kaki + 2 bangku samping + bangku depan)
  { x: 550, y: 365, w: 87, h: 52 },
  { x: 554, y: 417, w: 10, h: 42 },
  { x: 622, y: 417, w: 10, h: 42 },
  { x: 520, y: 390, w: 27, h: 54 },
  { x: 638, y: 390, w: 27, h: 54 },
  { x: 575, y: 428, w: 38, h: 43 },
  // Meja kanan (daun meja + 2 kaki + 2 bangku samping + bangku depan)
  { x: 721, y: 291, w: 87, h: 52 },
  { x: 726, y: 343, w: 10, h: 42 },
  { x: 793, y: 343, w: 10, h: 42 },
  { x: 691, y: 317, w: 28, h: 53 },
  { x: 809, y: 317, w: 27, h: 53 },
  { x: 747, y: 358, w: 38, h: 40 },
];

/** Kunci tekstur sub-bagian prosedural (bilah kipas, tirai jendela, dll.). */
export const AUX_UPGRADE_TEXTURES = {
  kipasLv1Blades: 'upgrade-kipas-lv1-blades',
  kipasLv2Blades: 'upgrade-kipas-lv2-blades',
  kipasLv3Blades: 'upgrade-kipas-lv3-blades',
  kipasLv3Rod: 'upgrade-kipas-lv3-rod',
  kipasLv3CurtainLeft: 'upgrade-kipas-lv3-curtain-l',
  kipasLv3CurtainRight: 'upgrade-kipas-lv3-curtain-r',
} as const;

function unionRects(rects: readonly Rect[]): Rect {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const r of rects) {
    if (r.x < minX) minX = r.x;
    if (r.y < minY) minY = r.y;
    if (r.x + r.w > maxX) maxX = r.x + r.w;
    if (r.y + r.h > maxY) maxY = r.y + r.h;
  }
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

function rectFromPlacement(p: UpgradePlacement, width: number, height: number): Rect {
  return {
    x: Math.round(p.x - p.originX * width),
    y: Math.round(p.y - p.originY * height),
    w: width,
    h: height,
  };
}

// ---------------------------------------------------------------------------
// Penempatan 3 kelompok meja makan (selaras dengan SEAT_LAYOUT di LapauScene)
// ---------------------------------------------------------------------------
const MEJA_W = 164;
const MEJA_H = 126;
const MEJA_ORIGIN_Y = 34 / MEJA_H;

const MEJA_PLACEMENTS: readonly UpgradePlacement[] = [
  { x: 395, y: 318, originX: 0.5, originY: MEJA_ORIGIN_Y, depthMode: 'ysort' },
  { x: 592, y: 392, originX: 0.5, originY: MEJA_ORIGIN_Y, depthMode: 'ysort' },
  { x: 765, y: 318, originX: 0.5, originY: MEJA_ORIGIN_Y, depthMode: 'ysort' },
];
const MEJA_COVER_RECTS: readonly Rect[] = MEJA_PLACEMENTS.map((p) =>
  rectFromPlacement(p, MEJA_W, MEJA_H),
);

function buildMejaSpec(level: UpgradeLevel): UpgradeLevelSpec {
  const textureKey = `upgrade-meja_kursi-lv${level}`;
  return {
    upgradeId: 'meja_kursi',
    level,
    textureKey,
    overrideFile: `meja_kursi-lv${level}.png`,
    width: MEJA_W,
    height: MEJA_H,
    placements: MEJA_PLACEMENTS,
    coverRects: MEJA_COVER_RECTS,
    coverRect: unionRects(MEJA_COVER_RECTS),
    highlightRects: MEJA_COVER_RECTS,
    animations: [],
    layers: MEJA_PLACEMENTS.map((placement, idx) => ({
      layerId: `meja_kursi-lv${level}-${idx}`,
      upgradeId: 'meja_kursi',
      level,
      textureKey,
      placement,
      width: MEJA_W,
      height: MEJA_H,
    })),
  };
}

// ---------------------------------------------------------------------------
// Dapur & Kompor (meja dapur kiri + rak bumbu/piring di dinding)
// ---------------------------------------------------------------------------
function buildDapurSpec(level: UpgradeLevel): UpgradeLevelSpec {
  const dims =
    level === 1
      ? { w: 188, h: 146, originY: 62 / 146 }
      : level === 2
        ? { w: 188, h: 178, originY: 94 / 178 }
        : { w: 192, h: 188, originY: 104 / 188 };
  const placement: UpgradePlacement = {
    x: 162,
    y: 260,
    originX: 0.5,
    originY: dims.originY,
    depthMode: 'ysort',
  };
  const cover = rectFromPlacement(placement, dims.w, dims.h);
  const textureKey = `upgrade-dapur-lv${level}`;
  const animations: UpgradeAnimationKind[] = level >= 2 ? ['steam'] : [];
  return {
    upgradeId: 'dapur',
    level,
    textureKey,
    overrideFile: `dapur-lv${level}.png`,
    width: dims.w,
    height: dims.h,
    placements: [placement],
    coverRects: [cover],
    coverRect: cover,
    highlightRects: [cover],
    animations,
    layers: [
      {
        layerId: `dapur-lv${level}-main`,
        upgradeId: 'dapur',
        level,
        textureKey,
        placement,
        width: dims.w,
        height: dims.h,
        animation: level >= 2 ? 'steam' : undefined,
        animationVariant: level === 3 ? 'high' : level === 2 ? 'low' : undefined,
      },
    ],
  };
}

// ---------------------------------------------------------------------------
// Etalase Kaca (tampil di belakang tumpukan piring lauk; shine di atas piring)
// ---------------------------------------------------------------------------
function buildEtalaseSpec(level: UpgradeLevel): UpgradeLevelSpec {
  const dims =
    level === 1
      ? { w: 244, h: 178, y: 177 }
      : level === 2
        ? { w: 248, h: 182, y: 177 }
        : { w: 264, h: 216, y: 162 };
  const placement: UpgradePlacement = {
    x: 584,
    y: dims.y,
    originX: 0.5,
    originY: 0.5,
    depthMode: 'background',
    depthOffset: 8,
  };
  const cover = rectFromPlacement(placement, dims.w, dims.h);
  const textureKey = `upgrade-etalase-lv${level}`;
  return {
    upgradeId: 'etalase',
    level,
    textureKey,
    overrideFile: `etalase-lv${level}.png`,
    width: dims.w,
    height: dims.h,
    placements: [placement],
    coverRects: [cover],
    coverRect: cover,
    highlightRects: [cover],
    animations: ['shine'],
    layers: [
      {
        layerId: `etalase-lv${level}-main`,
        upgradeId: 'etalase',
        level,
        textureKey,
        placement,
        width: dims.w,
        height: dims.h,
        animation: 'shine',
      },
    ],
  };
}

// ---------------------------------------------------------------------------
// Lampu Gantung (balok atap; Lv3 menambah tint pencahayaan ruangan hangat)
// ---------------------------------------------------------------------------
function buildLampuSpec(level: UpgradeLevel): UpgradeLevelSpec {
  const dims =
    level === 1
      ? { w: 64, h: 70 }
      : level === 2
        ? { w: 176, h: 76 }
        : { w: 192, h: 86 };
  const placement: UpgradePlacement = {
    x: 300,
    y: 50,
    originX: 0.5,
    originY: 0,
    depthMode: 'ceiling',
  };
  const cover = rectFromPlacement(placement, dims.w, dims.h);
  const textureKey = `upgrade-lampu-lv${level}`;
  return {
    upgradeId: 'lampu',
    level,
    textureKey,
    overrideFile: `lampu-lv${level}.png`,
    width: dims.w,
    height: dims.h,
    placements: [placement],
    coverRects: [cover],
    coverRect: cover,
    highlightRects: [cover],
    animations: [],
    roomTint: level === 3 ? { color: 0xffcf70, alpha: 0.08 } : undefined,
    layers: [
      {
        layerId: `lampu-lv${level}-main`,
        upgradeId: 'lampu',
        level,
        textureKey,
        placement,
        width: dims.w,
        height: dims.h,
      },
    ],
  };
}

// ---------------------------------------------------------------------------
// Kipas Angin (dinding/langit-langit kanan + tirai jendela bergoyang di Lv3)
// ---------------------------------------------------------------------------
function buildKipasSpec(level: UpgradeLevel): UpgradeLevelSpec {
  const textureKey = `upgrade-kipas-lv${level}`;
  if (level === 1) {
    const placement: UpgradePlacement = {
      x: 846,
      y: 142,
      originX: 0.5,
      originY: 0.5,
      depthMode: 'ceiling',
    };
    const cover = rectFromPlacement(placement, 60, 60);
    return {
      upgradeId: 'kipas',
      level: 1,
      textureKey,
      overrideFile: 'kipas-lv1.png',
      width: 60,
      height: 60,
      placements: [placement],
      coverRects: [cover],
      coverRect: cover,
      highlightRects: [cover],
      animations: ['spin'],
      layers: [
        {
          layerId: 'kipas-lv1-housing',
          upgradeId: 'kipas',
          level: 1,
          textureKey,
          placement,
          width: 60,
          height: 60,
        },
        {
          layerId: 'kipas-lv1-blades',
          upgradeId: 'kipas',
          level: 1,
          textureKey: AUX_UPGRADE_TEXTURES.kipasLv1Blades,
          placement: { ...placement, depthOffset: 1 },
          width: 44,
          height: 44,
          animation: 'spin',
          skipWhenOverridden: true,
        },
      ],
    };
  }

  if (level === 2) {
    const placement: UpgradePlacement = {
      x: 820,
      y: 120,
      originX: 0.5,
      originY: 0.5,
      depthMode: 'ceiling',
    };
    const cover = rectFromPlacement(placement, 116, 100);
    return {
      upgradeId: 'kipas',
      level: 2,
      textureKey,
      overrideFile: 'kipas-lv2.png',
      width: 116,
      height: 100,
      placements: [placement],
      coverRects: [cover],
      coverRect: cover,
      highlightRects: [cover],
      animations: ['spin'],
      layers: [
        {
          layerId: 'kipas-lv2-housing',
          upgradeId: 'kipas',
          level: 2,
          textureKey,
          placement,
          width: 116,
          height: 100,
        },
        {
          layerId: 'kipas-lv2-blades',
          upgradeId: 'kipas',
          level: 2,
          textureKey: AUX_UPGRADE_TEXTURES.kipasLv2Blades,
          placement: { x: 820, y: 128, originX: 0.5, originY: 0.5, depthMode: 'ceiling', depthOffset: 1 },
          width: 104,
          height: 104,
          animation: 'spin',
          skipWhenOverridden: true,
        },
      ],
    };
  }

  // Level 3: dua kipas langit-langit + tirai jendela bergoyang pelan
  const placement: UpgradePlacement = {
    x: 803,
    y: 120,
    originX: 0.5,
    originY: 0.5,
    depthMode: 'ceiling',
  };
  const cover = rectFromPlacement(placement, 166, 104);
  return {
    upgradeId: 'kipas',
    level: 3,
    textureKey,
    overrideFile: 'kipas-lv3.png',
    width: 166,
    height: 104,
    placements: [placement],
    coverRects: [cover],
    coverRect: cover,
    highlightRects: [cover],
    animations: ['spin', 'sway'],
    layers: [
      {
        layerId: 'kipas-lv3-housing',
        upgradeId: 'kipas',
        level: 3,
        textureKey,
        placement,
        width: 166,
        height: 104,
      },
      {
        layerId: 'kipas-lv3-blades-1',
        upgradeId: 'kipas',
        level: 3,
        textureKey: AUX_UPGRADE_TEXTURES.kipasLv3Blades,
        placement: { x: 764, y: 124, originX: 0.5, originY: 0.5, depthMode: 'ceiling', depthOffset: 1 },
        width: 84,
        height: 84,
        animation: 'spin',
        skipWhenOverridden: true,
      },
      {
        layerId: 'kipas-lv3-blades-2',
        upgradeId: 'kipas',
        level: 3,
        textureKey: AUX_UPGRADE_TEXTURES.kipasLv3Blades,
        placement: { x: 844, y: 136, originX: 0.5, originY: 0.5, depthMode: 'ceiling', depthOffset: 1 },
        width: 84,
        height: 84,
        animation: 'spin',
        skipWhenOverridden: true,
      },
      {
        layerId: 'kipas-lv3-curtain-rod',
        upgradeId: 'kipas',
        level: 3,
        textureKey: AUX_UPGRADE_TEXTURES.kipasLv3Rod,
        placement: { x: 261, y: 82, originX: 0.5, originY: 0.5, depthMode: 'background', depthOffset: 6 },
        width: 248,
        height: 14,
      },
      {
        layerId: 'kipas-lv3-curtain-left',
        upgradeId: 'kipas',
        level: 3,
        textureKey: AUX_UPGRADE_TEXTURES.kipasLv3CurtainLeft,
        placement: { x: 146, y: 84, originX: 0.15, originY: 0, depthMode: 'background', depthOffset: 7 },
        width: 46,
        height: 106,
        animation: 'sway',
        animationVariant: 'left',
      },
      {
        layerId: 'kipas-lv3-curtain-right',
        upgradeId: 'kipas',
        level: 3,
        textureKey: AUX_UPGRADE_TEXTURES.kipasLv3CurtainRight,
        placement: { x: 376, y: 84, originX: 0.85, originY: 0, depthMode: 'background', depthOffset: 7 },
        width: 46,
        height: 106,
        animation: 'sway',
        animationVariant: 'right',
      },
    ],
  };
}

// ---------------------------------------------------------------------------
// Lantai Kayu Jati (+ Permadani motif songket di area kosong tengah-bawah Lv3)
// ---------------------------------------------------------------------------
const LANTAI_BASE_HIGHLIGHT: Rect = { x: 238, y: 440, w: 104, h: 56 };
const LANTAI_LV3_RUG_RECT: Rect = { x: 232, y: 418, w: 266, h: 78 };

function buildLantaiSpec(level: UpgradeLevel): UpgradeLevelSpec {
  const placement: UpgradePlacement = {
    x: FLOOR_TRAPEZOID.originX,
    y: FLOOR_TRAPEZOID.originY,
    originX: 0,
    originY: 0,
    depthMode: 'background',
    depthOffset: 1,
  };
  const cover: Rect = {
    x: FLOOR_TRAPEZOID.originX,
    y: FLOOR_TRAPEZOID.originY,
    w: FLOOR_TRAPEZOID.width,
    h: FLOOR_TRAPEZOID.height,
  };
  const textureKey = `upgrade-lantai-lv${level}`;
  return {
    upgradeId: 'lantai',
    level,
    textureKey,
    overrideFile: `lantai-lv${level}.png`,
    width: FLOOR_TRAPEZOID.width,
    height: FLOOR_TRAPEZOID.height,
    placements: [placement],
    coverRects: [cover],
    coverRect: cover,
    highlightRects: [level === 3 ? LANTAI_LV3_RUG_RECT : LANTAI_BASE_HIGHLIGHT],
    animations: [],
    layers: [
      {
        layerId: `lantai-lv${level}-main`,
        upgradeId: 'lantai',
        level,
        textureKey,
        placement,
        width: FLOOR_TRAPEZOID.width,
        height: FLOOR_TRAPEZOID.height,
      },
    ],
  };
}

export const UPGRADE_VISUAL_SPECS: Record<UpgradeId, Record<UpgradeLevel, UpgradeLevelSpec>> = {
  meja_kursi: { 1: buildMejaSpec(1), 2: buildMejaSpec(2), 3: buildMejaSpec(3) },
  dapur: { 1: buildDapurSpec(1), 2: buildDapurSpec(2), 3: buildDapurSpec(3) },
  etalase: { 1: buildEtalaseSpec(1), 2: buildEtalaseSpec(2), 3: buildEtalaseSpec(3) },
  lampu: { 1: buildLampuSpec(1), 2: buildLampuSpec(2), 3: buildLampuSpec(3) },
  kipas: { 1: buildKipasSpec(1), 2: buildKipasSpec(2), 3: buildKipasSpec(3) },
  lantai: { 1: buildLantaiSpec(1), 2: buildLantaiSpec(2), 3: buildLantaiSpec(3) },
};

/** Daftar datar seluruh 18 spesifikasi (6 perabot × 3 level) untuk loader & generator tekstur. */
export const ALL_UPGRADE_SPECS: readonly UpgradeLevelSpec[] = UPGRADE_IDS.flatMap((id) => [
  UPGRADE_VISUAL_SPECS[id][1],
  UPGRADE_VISUAL_SPECS[id][2],
  UPGRADE_VISUAL_SPECS[id][3],
]);

function isUpgradeLevel(level: unknown): level is UpgradeLevel {
  return level === 1 || level === 2 || level === 3;
}

/** Mengembalikan spesifikasi level 1..3, atau `null` untuk level 0 / tidak valid. */
export function getUpgradeLevelSpec(id: UpgradeId, level: number): UpgradeLevelSpec | null {
  if (!isUpgradeLevel(level)) return null;
  return UPGRADE_VISUAL_SPECS[id][level];
}

/** Mengembalikan seluruh layer visual yang harus digambar sesuai `owned` saat ini. */
export function getVisualLayers(owned: OwnedUpgrades | Partial<Record<UpgradeId, number>>): UpgradeVisualLayer[] {
  const result: UpgradeVisualLayer[] = [];
  for (const id of UPGRADE_IDS) {
    const level = owned[id];
    const spec = typeof level === 'number' ? getUpgradeLevelSpec(id, level) : null;
    if (!spec) continue;
    result.push(...spec.layers);
  }
  return result;
}

/** Area klik & sorotan Mode Renovasi untuk satu perabot pada level tertentu (0 = area asli). */
export function getUpgradeHighlightRects(id: UpgradeId, level: number): readonly Rect[] | null {
  const spec = getUpgradeLevelSpec(id, level);
  return spec ? spec.highlightRects : null;
}

/** Koordinat permadani songket Lv3 pada kanvas 960x540 (dipakai generator tekstur lantai Lv3). */
export const SONGKET_RUG_RECT: Rect = LANTAI_LV3_RUG_RECT;
