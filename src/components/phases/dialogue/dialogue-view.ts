/**
 * Helper TAMPILAN murni untuk Dialog Kato Nan Ampek (tanpa React/DOM).
 * Tidak menilai jawaban dan tidak menghitung uang: nilai (katoGrade) dan tip tetap dari server/AI
 * yang sudah divalidasi; file ini hanya memetakan ke arah tutur, emoji, dan jumlah koin.
 */
import type { KatoGrade, KatoStyle } from '@/lib/types';

export type KatoDirection = 'naik' | 'datar' | 'turun' | 'miring';

export interface KatoVisual {
  direction: KatoDirection;
  /** Arah tutur dalam satu kata (makna harfiah nama kato). */
  meaning: string;
  /** Kepada siapa kato ini dipakai. */
  target: string;
  emoji: string;
}

const KATO_VISUAL: Record<KatoStyle, KatoVisual> = {
  mandaki: { direction: 'naik', meaning: 'Mendaki', target: 'Datuak / yang lebih tua', emoji: '👴' },
  mandata: { direction: 'datar', meaning: 'Mendatar', target: 'Kawan sebaya', emoji: '🧑‍🤝‍🧑' },
  manurun: { direction: 'turun', meaning: 'Menurun', target: 'Adik / yang lebih muda', emoji: '🧒' },
  malereang: { direction: 'miring', meaning: 'Melereng', target: 'Sumando / yang disegani', emoji: '🤝' },
};

export function getKatoVisual(style: KatoStyle): KatoVisual {
  return KATO_VISUAL[style];
}

export type ReactionTone = 'good' | 'mid' | 'bad';

export interface Reaction {
  tone: ReactionTone;
  emoji: string;
  label: string;
  /** Jumlah koin beterbangan (0..5), sebanding tip. */
  coins: number;
}

export const COIN_STEP_RP = 30_000;

export function getReaction(grade: KatoGrade, tipRp: number): Reaction {
  const coins = grade === 'keliru' || tipRp <= 0 ? 0 : Math.min(5, Math.max(1, Math.round(tipRp / COIN_STEP_RP)));
  if (grade === 'tepat') return { tone: 'good', emoji: '😊', label: 'Pelanggan senang!', coins };
  if (grade === 'kurang_tepat') return { tone: 'mid', emoji: '😐', label: 'Hampir tepat…', coins };
  return { tone: 'bad', emoji: '😠', label: 'Pelanggan tersinggung', coins: 0 };
}

/** Jeda per huruf efek mengetik; 0 = langsung tampil (reduced motion). */
export function getTypingDelayMs(speed: 'normal' | 'cepat', reducedMotion: boolean): number {
  if (reducedMotion) return 0;
  return speed === 'cepat' ? 12 : 24;
}
