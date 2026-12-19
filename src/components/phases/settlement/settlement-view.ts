/**
 * Helper TAMPILAN murni untuk Rapor Babak & Tutup Buku (tanpa React/DOM).
 * Tidak ada rumus uang baru: semua angka diambil apa adanya dari MatoSettlement / RoundSummary
 * yang sudah dihitung deterministik oleh mato-calc & game-engine.
 */
import { DISH_IDS } from '@/lib/constants';
import type { DishId, MatoSettlement, RoundSummary } from '@/lib/types';

export const STAR_MATO_TARGET = 2_000_000;
export const STAR_KATO_TARGET_PCT = 70;

export interface StarCriterion {
  label: string;
  met: boolean;
}

export interface StarRating {
  stars: number;
  criteria: StarCriterion[];
}

export function getStarRating(input: {
  isGameOver: boolean;
  valuePerMato: number;
  katoCorrect: number;
  katoTotal: number;
}): StarRating {
  const katoPct = input.katoTotal > 0 ? (input.katoCorrect / input.katoTotal) * 100 : 0;
  const criteria: StarCriterion[] = [
    { label: 'Kongsi bertahan 100 hari', met: !input.isGameOver },
    { label: 'Nilai 1 Mato ≥ Rp 2 jt', met: input.valuePerMato >= STAR_MATO_TARGET },
    { label: `Kato Nan Ampek tepat ≥ ${STAR_KATO_TARGET_PCT}%`, met: katoPct >= STAR_KATO_TARGET_PCT },
  ];
  return { stars: criteria.filter((c) => c.met).length, criteria };
}

const RANKS = ['Perantau Pemula', 'Pedagang Kaki Lima', 'Juragan Lapau', 'Saudagar Gadang'] as const;

export function getRankTitle(stars: number): string {
  return RANKS[Math.max(0, Math.min(RANKS.length - 1, Math.round(stars)))];
}

export type ProfitSliceKey = 'zakat' | 'pemodal' | 'pengelola';

export interface ProfitSlice {
  key: ProfitSliceKey;
  label: string;
  amount: number;
  pct: number;
}

/** Potongan "piring" laba kotor: Zakat, bagian Pemodal, dan kolam Mato Pengelola. */
export function getProfitSlices(settlement: MatoSettlement): ProfitSlice[] {
  if (settlement.grossProfit <= 0) return [];
  const parts: Array<Omit<ProfitSlice, 'pct'>> = [
    { key: 'zakat', label: 'Zakat Usaha 2,5%', amount: Math.max(0, settlement.zakatAmount) },
    { key: 'pemodal', label: 'Bagian Pemodal', amount: Math.max(0, settlement.ownerShare) },
    { key: 'pengelola', label: 'Kolam Mato Pengelola', amount: Math.max(0, settlement.employeePool) },
  ];
  const total = parts.reduce((sum, p) => sum + p.amount, 0);
  if (total <= 0) return [];
  return parts.map((p) => ({ ...p, pct: (p.amount / total) * 100 }));
}

export interface RoundDishReport {
  id: DishId;
  cooked: number;
  sold: number;
  wasted: number;
  sellPct: number;
}

export interface RoundReportView {
  profit: number;
  sellThroughPct: number;
  mostWasted: DishId | null;
  dishes: RoundDishReport[];
}

export function getRoundReport(summary: RoundSummary): RoundReportView {
  let cookedTotal = 0;
  let soldTotal = 0;
  let mostWasted: DishId | null = null;
  let mostWastedCount = 0;
  const dishes = DISH_IDS.map((id) => {
    const cooked = summary.cookedPortions[id] ?? 0;
    const sold = summary.soldPortions[id] ?? 0;
    const wasted = summary.wastedPortions[id] ?? 0;
    cookedTotal += cooked;
    soldTotal += sold;
    if (wasted > mostWastedCount) {
      mostWastedCount = wasted;
      mostWasted = id;
    }
    return { id, cooked, sold, wasted, sellPct: cooked > 0 ? Math.round((sold / cooked) * 100) : 0 };
  });
  return {
    profit: summary.endingCash - summary.startingCash,
    sellThroughPct: cookedTotal > 0 ? Math.round((soldTotal / cookedTotal) * 100) : 0,
    mostWasted,
    dishes,
  };
}

export function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

export function formatRupiah(amount: number): string {
  const abs = new Intl.NumberFormat('id-ID').format(Math.abs(Math.round(amount)));
  return amount < 0 ? `-Rp ${abs}` : `Rp ${abs}`;
}
