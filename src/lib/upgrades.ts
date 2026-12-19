/**
 * [Eksperimen] Toko Perabot — katalog, efek, validasi beli, dan aturan buka toko.
 * 100% deterministik: tidak ada angka acak dan tidak ada AI.
 *
 * Belanja perabot dicatat sebagai "Biaya Investasi Usaha" (`totalUpgradeCost`) yang
 * mengurangi grossProfit, sehingga Zakat 2,5% dan Nilai 1 Mato ikut turun.
 */
import type {
  EquippedUpgrades,
  GamePhase,
  GameState,
  OwnedUpgrades,
  UpgradeId,
  UpgradeLevel,
  UpgradeVisualLevel,
} from './types';

export const UPGRADE_IDS = [
  'meja_kursi',
  'dapur',
  'etalase',
  'lampu',
  'kipas',
  'lantai',
] as const satisfies readonly UpgradeId[];

export const MAX_UPGRADE_LEVEL = 3;

/** Kas minimum yang harus tersisa setelah belanja perabot. */
export const CADANGAN_MODAL_TOKO = 2_000_000;

type PerLevel = readonly [number, number, number];

export interface UpgradeDefinition {
  id: UpgradeId;
  name: string;
  prices: PerLevel;
  /** Tambahan permintaan harian (pecahan, 0.06 = +6%). */
  demandBonus: PerLevel;
  /** Tambahan batas porsi per lauk per hari. */
  portionCapBonus: PerLevel;
  /** Pengurangan porsi sisa yang terbuang (pecahan). */
  wasteReduction: PerLevel;
  reputationPerRound: PerLevel;
  moralePerRound: PerLevel;
  /** Teks efek per level untuk kartu toko. */
  effectLabels: readonly [string, string, string];
  /** Warna placeholder kotak di LapauScene. */
  placeholderColor: string;
}

const ZERO: PerLevel = [0, 0, 0];

export const UPGRADE_CATALOG: Record<UpgradeId, UpgradeDefinition> = {
  meja_kursi: {
    id: 'meja_kursi',
    name: 'Meja & Kursi Tambahan',
    prices: [4_000_000, 7_000_000, 11_000_000],
    demandBonus: [0.06, 0.12, 0.18],
    portionCapBonus: ZERO,
    wasteReduction: ZERO,
    reputationPerRound: ZERO,
    moralePerRound: ZERO,
    effectLabels: ['Permintaan harian +6%', 'Permintaan harian +12%', 'Permintaan harian +18%'],
    placeholderColor: '#8B5A2B',
  },
  dapur: {
    id: 'dapur',
    name: 'Dapur & Kompor Besar',
    prices: [5_000_000, 9_000_000, 14_000_000],
    demandBonus: ZERO,
    portionCapBonus: [25, 50, 75],
    wasteReduction: ZERO,
    reputationPerRound: ZERO,
    moralePerRound: ZERO,
    effectLabels: ['Batas porsi per lauk +25', 'Batas porsi per lauk +50', 'Batas porsi per lauk +75'],
    placeholderColor: '#57534E',
  },
  etalase: {
    id: 'etalase',
    name: 'Etalase Kaca Baru',
    prices: [3_000_000, 6_000_000, 10_000_000],
    demandBonus: ZERO,
    portionCapBonus: ZERO,
    wasteReduction: [0.15, 0.3, 0.45],
    reputationPerRound: ZERO,
    moralePerRound: ZERO,
    effectLabels: ['Sisa lauk terbuang −15%', 'Sisa lauk terbuang −30%', 'Sisa lauk terbuang −45%'],
    placeholderColor: '#3B82A0',
  },
  lampu: {
    id: 'lampu',
    name: 'Lampu Gantung',
    prices: [2_000_000, 4_000_000, 7_000_000],
    demandBonus: ZERO,
    portionCapBonus: ZERO,
    wasteReduction: ZERO,
    reputationPerRound: [1, 2, 3],
    moralePerRound: ZERO,
    effectLabels: ['Reputasi +1 per babak', 'Reputasi +2 per babak', 'Reputasi +3 per babak'],
    placeholderColor: '#C89B3C',
  },
  kipas: {
    id: 'kipas',
    name: 'Kipas Angin',
    prices: [1_500_000, 3_000_000, 5_000_000],
    demandBonus: ZERO,
    portionCapBonus: ZERO,
    wasteReduction: ZERO,
    reputationPerRound: ZERO,
    moralePerRound: [2, 4, 6],
    effectLabels: ['Moral tim +2 per babak', 'Moral tim +4 per babak', 'Moral tim +6 per babak'],
    placeholderColor: '#4F7942',
  },
  lantai: {
    id: 'lantai',
    name: 'Lantai Kayu Jati',
    prices: [4_000_000, 8_000_000, 12_000_000],
    demandBonus: [0.02, 0.04, 0.06],
    portionCapBonus: ZERO,
    wasteReduction: ZERO,
    reputationPerRound: [1, 1, 1],
    moralePerRound: ZERO,
    effectLabels: [
      'Permintaan +2% & reputasi +1 per babak',
      'Permintaan +4% & reputasi +1 per babak',
      'Permintaan +6% & reputasi +1 per babak',
    ],
    placeholderColor: '#8B1E1E',
  },
};

export interface UpgradeEffects {
  /** 1 + jumlah seluruh bonus permintaan. */
  demandMultiplier: number;
  portionCapBonus: number;
  /** 0..1 — proporsi porsi sisa yang tidak jadi terbuang (tetap tidak menghasilkan uang). */
  wasteReductionPct: number;
  reputationPerRound: number;
  moralePerRound: number;
}

export const NO_UPGRADE_EFFECTS: Readonly<UpgradeEffects> = Object.freeze({
  demandMultiplier: 1,
  portionCapBonus: 0,
  wasteReductionPct: 0,
  reputationPerRound: 0,
  moralePerRound: 0,
});

function isValidLevel(level: unknown): level is UpgradeLevel {
  return level === 1 || level === 2 || level === 3;
}

export function getOwnedLevel(id: UpgradeId, owned: OwnedUpgrades): number {
  return owned[id] ?? 0;
}

/** Tata & Dekor Lapau tersedia dari Lobby selama ada permainan aktif (sebelum Tutup Buku/Game Over). */
export function isDecorAvailable(phase: GamePhase): boolean {
  return phase === 'morning' || phase === 'noon' || phase === 'evening';
}

/** Level tampilan yang dipasang (0..owned). Default mengikuti level tertinggi yang dimiliki. */
export function getDisplayedLevel(
  id: UpgradeId,
  owned: OwnedUpgrades,
  equipped?: EquippedUpgrades,
): UpgradeVisualLevel {
  const max = getOwnedLevel(id, owned);
  if (max <= 0) return 0;
  const chosen = equipped?.[id];
  if (chosen === 0 || chosen === 1 || chosen === 2 || chosen === 3) {
    return (chosen <= max ? chosen : max) as UpgradeVisualLevel;
  }
  return max as UpgradeVisualLevel;
}

/** Peta level tampilan aktif seluruh perabot (untuk dikirim ke Phaser `upgrades:update`). */
export function getDisplayedUpgrades(
  owned: OwnedUpgrades,
  equipped?: EquippedUpgrades,
): Partial<Record<UpgradeId, number>> {
  const out: Partial<Record<UpgradeId, number>> = {};
  for (const id of UPGRADE_IDS) {
    const lv = getDisplayedLevel(id, owned, equipped);
    if (lv > 0) out[id] = lv;
  }
  return out;
}

export function getUpgradeEffects(owned: OwnedUpgrades): UpgradeEffects {
  let demandBonus = 0;
  let portionCapBonus = 0;
  let wasteReductionPct = 0;
  let reputationPerRound = 0;
  let moralePerRound = 0;
  for (const id of UPGRADE_IDS) {
    const level = owned[id];
    if (!isValidLevel(level)) continue;
    const def = UPGRADE_CATALOG[id];
    const i = level - 1;
    demandBonus += def.demandBonus[i];
    portionCapBonus += def.portionCapBonus[i];
    wasteReductionPct += def.wasteReduction[i];
    reputationPerRound += def.reputationPerRound[i];
    moralePerRound += def.moralePerRound[i];
  }
  return {
    demandMultiplier: 1 + demandBonus,
    portionCapBonus,
    wasteReductionPct: Math.min(1, wasteReductionPct),
    reputationPerRound,
    moralePerRound,
  };
}

export function getNextLevelPrice(id: UpgradeId, owned: OwnedUpgrades): number | null {
  const level = getOwnedLevel(id, owned);
  if (level >= MAX_UPGRADE_LEVEL) return null;
  return UPGRADE_CATALOG[id].prices[level];
}

export type PurchaseCheck =
  | { ok: true; price: number; level: UpgradeLevel }
  | { ok: false; reason: string };

const formatRp = (n: number) => `Rp ${n.toLocaleString('id-ID')}`;

export function validatePurchase(id: UpgradeId, owned: OwnedUpgrades, cash: number): PurchaseCheck {
  const def = UPGRADE_CATALOG[id];
  const current: number = getOwnedLevel(id, owned);
  if (current >= MAX_UPGRADE_LEVEL) {
    return { ok: false, reason: `${def.name} sudah level maksimal.` };
  }
  if (current !== 0 && !isValidLevel(current)) {
    return { ok: false, reason: `Level ${def.name} tidak valid.` };
  }
  const price = def.prices[current as 0 | 1 | 2];
  if (price > cash) {
    return { ok: false, reason: `Kas tidak cukup: butuh ${formatRp(price)}, kas ${formatRp(cash)}.` };
  }
  if (cash - price < CADANGAN_MODAL_TOKO) {
    return {
      ok: false,
      reason: `Sisakan cadangan modal minimal ${formatRp(CADANGAN_MODAL_TOKO)} untuk belanja bahan.`,
    };
  }
  return { ok: true, price, level: (current + 1) as UpgradeLevel };
}

/**
 * Toko terbuka di jeda babak (fase pagi babak ≥ 2) dan belum dikunjungi di jeda itu.
 * Mode Demo Juri: hanya sekali, tepat setelah babak 1.
 */
export function isShopOpen(
  s: Pick<GameState, 'mode' | 'phase' | 'round' | 'totalRounds' | 'shopVisitsUsed'>,
): boolean {
  if (s.phase !== 'morning' || s.round < 2 || s.round > s.totalRounds) return false;
  if (s.mode === 'demo') return s.round === 2 && s.shopVisitsUsed < 1;
  return s.shopVisitsUsed < s.round - 1;
}
