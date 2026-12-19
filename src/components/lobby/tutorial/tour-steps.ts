/**
 * Data & logika kecil untuk tutorial "Cara Main" interaktif di lobby.
 * Hanya untuk latihan tampilan: tidak memakai atau mengubah state permainan.
 */
import type { KatoStyle } from '@/lib/types';

export interface TourStep {
  emoji: string;
  phase: string;
  title: string;
  line: string;
}

export const TOUR_STEPS: readonly TourStep[] = [
  {
    emoji: '🧺',
    phase: 'Fase Pagi',
    title: 'Belanja & takar porsi',
    line: 'Cek harga di pasar, lalu takar porsi 5 lauk. Terlalu sedikit = pelanggan pulang, terlalu banyak = lauk bersisa.',
  },
  {
    emoji: '💬',
    phase: 'Fase Siang',
    title: 'Sapa dengan Kato Nan Ampek',
    line: 'Klik pelanggan bertanda (!) dan pilih cara bertutur yang sesuai dengan siapa lawan bicaramu.',
  },
  {
    emoji: '🃏',
    phase: 'Fase Sore',
    title: 'Pilih kartu keputusan',
    line: 'Kartu hanya menunjukkan arah efek (▲ naik / ▼ turun). Angka pastinya terbuka setelah kamu memilih.',
  },
  {
    emoji: '⚖️',
    phase: 'Hari ke-100',
    title: 'Tutup Buku & bagi hasil Mato',
    line: 'Laba dipotong Zakat 2,5%, lalu dibagi ke pemodal dan karyawan sesuai bobot Mato masing-masing.',
  },
] as const;

export const TOUR_PORTION_STEP = 5;
export const TOUR_PORTION_MAX = 80;

export type PortionVerdict = 'sedikit' | 'pas' | 'banyak';

export function getPortionVerdict(count: number): PortionVerdict {
  if (count < 16) return 'sedikit';
  if (count <= 40) return 'pas';
  return 'banyak';
}

export const TOUR_QUIZ_ANSWER: KatoStyle = 'mandaki';

export function checkKatoAnswer(style: KatoStyle): boolean {
  return style === TOUR_QUIZ_ANSWER;
}

export const TOUR_MATO_SAMPLE = [
  { name: 'Uda Beni', mato: 6 },
  { name: 'Uni Sari', mato: 5 },
  { name: 'Ajo Rian', mato: 3 },
  { name: 'Budi', mato: 2 },
] as const;
