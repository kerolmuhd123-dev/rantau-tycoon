/**
 * Logika murni Intro "Pulang ka Lapau" (tanpa React/DOM) — mudah dites di Vitest.
 * Menentukan varian intro, linimasa fasenya, dan daftar pepatah yang ditampilkan.
 */

export type IntroSetting = 'penuh' | 'singkat' | 'mati';
export type IntroVariant = 'penuh' | 'singkat' | 'fade' | 'mati';
export type IntroPhaseName = 'draw' | 'motif' | 'open' | 'fade';
export type IntroAnimationSpeed = 'normal' | 'cepat';

/** Key sessionStorage: intro versi penuh sudah ditonton di sesi browser ini. */
export const INTRO_SEEN_SESSION_KEY = 'rantau-intro-seen';

export interface IntroPhase {
  name: IntroPhaseName;
  startMs: number;
  endMs: number;
}

export interface IntroTimeline {
  totalMs: number;
  phases: IntroPhase[];
}

export interface ResolveIntroInput {
  setting: IntroSetting;
  seenThisSession: boolean;
  reducedMotion: boolean;
}

export function resolveIntroVariant({
  setting,
  seenThisSession,
  reducedMotion,
}: ResolveIntroInput): IntroVariant {
  if (setting === 'mati') return 'mati';
  if (reducedMotion) return 'fade';
  if (setting === 'singkat') return 'singkat';
  return seenThisSession ? 'singkat' : 'penuh';
}

const BASE_PHASES: Record<IntroVariant, Array<[IntroPhaseName, number]>> = {
  // [nama fase, durasi ms]
  penuh: [
    ['draw', 900],
    ['motif', 700],
    ['open', 900],
  ],
  singkat: [
    ['draw', 250],
    ['open', 750],
  ],
  fade: [['fade', 300]],
  mati: [],
};

/** Pengali durasi intro: "cepat" = separuh durasi. */
export const INTRO_SPEED_FACTOR: Record<IntroAnimationSpeed, number> = {
  normal: 1,
  cepat: 0.5,
};

export function getIntroTimeline(
  variant: IntroVariant,
  animationSpeed: IntroAnimationSpeed = 'normal',
): IntroTimeline {
  const factor = INTRO_SPEED_FACTOR[animationSpeed];
  const phases: IntroPhase[] = [];
  let cursor = 0;
  for (const [name, duration] of BASE_PHASES[variant]) {
    const scaled = duration * factor;
    phases.push({ name, startMs: cursor, endMs: cursor + scaled });
    cursor += scaled;
  }
  return { totalMs: cursor, phases };
}

export interface PepatahIntro {
  /** Teks bahasa Minang (ejaan bervariasi antarsumber; perlu dicek penutur asli). */
  minang: string;
  /** Terjemahan/maksud singkat dalam bahasa Indonesia. */
  arti: string;
}

/**
 * Pepatah-petitih bertema rantau. Sumber: kumpulan pepatah Minang (Detik/GNFI), lihat laporan
 * riset "Riset tantangan dan budaya Rantau Tycoon". Ejaan bisa berbeda (karatau/karantau).
 */
export const PEPATAH_INTRO: readonly PepatahIntro[] = Object.freeze([
  {
    minang:
      'Karatau madang di hulu, babuah babungo balun; marantau bujang dahulu, di rumah baguno balun.',
    arti: 'Merantaulah dulu, karena di kampung belum berguna.',
  },
  {
    minang: 'Dima bumi dipijak, di sinan langik dijunjuang.',
    arti: 'Di mana bumi dipijak, di situ langit dijunjung — hormati adat tempat merantau.',
  },
  {
    minang: 'Alam takambang jadi guru.',
    arti: 'Alam yang terbentang menjadi guru.',
  },
]);

export function pickPepatah(index: number): PepatahIntro {
  const n = PEPATAH_INTRO.length;
  const i = ((Math.trunc(index) % n) + n) % n;
  return PEPATAH_INTRO[i];
}
