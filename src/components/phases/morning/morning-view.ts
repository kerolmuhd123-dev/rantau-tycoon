/**
 * Helper TAMPILAN murni untuk Fase Pagi "Pasar" (tanpa React/DOM, tanpa rumus ekonomi baru).
 * Semua angka uang tetap berasal dari game-engine (calculateDishHpp / validateDailyPlan);
 * file ini hanya memetakan angka itu ke ikon, warna, dan level visual.
 */

export type TrendDirection = 'up' | 'down' | 'stable';

export interface PriceTrend {
  direction: TrendDirection;
  /** Persen perubahan dibulatkan (negatif = turun). */
  pct: number;
  /** Naik tajam (≥ +15%) → lapak bergoyang sekali. */
  sharp: boolean;
}

export const SHARP_RISE_PCT = 15;

export function getPriceTrend(price: number, refPrice: number): PriceTrend {
  const diff = price - refPrice;
  const pct = refPrice > 0 ? Math.round((diff / refPrice) * 100) : 0;
  if (diff > 0) return { direction: 'up', pct, sharp: pct >= SHARP_RISE_PCT };
  if (diff < 0) return { direction: 'down', pct, sharp: false };
  return { direction: 'stable', pct: 0, sharp: false };
}

export interface CrowdLevel {
  /** Jumlah ikon orang 1..5. */
  icons: number;
  /** Label 1–2 kata. */
  label: string;
}

export function getCrowdLevel(multiplier: number): CrowdLevel {
  if (multiplier < 0.8) return { icons: 1, label: 'Sepi' };
  if (multiplier < 0.95) return { icons: 2, label: 'Agak Sepi' };
  if (multiplier <= 1.05) return { icons: 3, label: 'Normal' };
  if (multiplier <= 1.2) return { icons: 4, label: 'Ramai!' };
  return { icons: 5, label: 'Ramai Sekali!' };
}

export type MeterTone = 'green' | 'yellow' | 'red';

export interface CapitalMeter {
  /** Persen kas yang dipakai belanja bahan 1 hari, dibatasi 0..100. */
  pct: number;
  tone: MeterTone;
  /** Biaya melebihi kas. */
  over: boolean;
}

export function getCapitalMeter(dailyCost: number, cash: number): CapitalMeter {
  if (cash <= 0) return { pct: 100, tone: 'red', over: dailyCost > 0 };
  const raw = (dailyCost / cash) * 100;
  const over = dailyCost > cash;
  const pct = Math.min(100, Math.max(0, Math.round(raw)));
  const tone: MeterTone = over || raw > 90 ? 'red' : raw >= 60 ? 'yellow' : 'green';
  return { pct, tone, over };
}

/** Jumlah piring maksimum di tumpukan visual. */
export const PLATE_STACK_MAX = 8;

export function getPlateLevel(count: number, cap: number): number {
  if (count <= 0 || cap <= 0) return 0;
  // Skala akar kuadrat: porsi wajar (20–40 dari batas 150) tetap terlihat 3–5 piring.
  const ratio = Math.min(1, count / cap);
  return Math.min(PLATE_STACK_MAX, Math.max(1, Math.ceil(Math.sqrt(ratio) * PLATE_STACK_MAX)));
}

export type MarginTone = 'good' | 'mid' | 'low';

/** Ambang margin sama dengan tampilan lama (≥ 40% hijau, ≥ 25% kuning, sisanya merah). */
export function getMarginBadge(marginPct: number): { tone: MarginTone; label: string } {
  if (marginPct >= 40) return { tone: 'good', label: 'Untung besar' };
  if (marginPct >= 25) return { tone: 'mid', label: 'Untung sedang' };
  return { tone: 'low', label: 'Untung tipis' };
}

/** Rupiah ringkas untuk meteran: "Rp 1,7 jt", "Rp 850 rb". */
export function formatRupiahShort(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  if (abs >= 1_000_000) {
    const v = abs / 1_000_000;
    return `${sign}Rp ${v.toLocaleString('id-ID', { maximumFractionDigits: v >= 10 ? 0 : 1 })} jt`;
  }
  if (abs >= 1_000) return `${sign}Rp ${Math.round(abs / 1_000).toLocaleString('id-ID')} rb`;
  return `${sign}Rp ${Math.round(abs).toLocaleString('id-ID')}`;
}
