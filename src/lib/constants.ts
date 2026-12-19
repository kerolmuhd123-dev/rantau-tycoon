/**
 * Konstanta master — Rantau Tycoon: Kongsi 100 Hari.
 *
 * Seluruh angka mengikuti `docs/SPEC.md` Bagian 5.4 & `docs/API_CONTRACT.md`.
 * Angka uang dalam Rupiah (integer).
 */
import type {
  CustomerArchetype,
  DishDefinition,
  DishId,
  EmployeeId,
  EmployeeState,
  GameMode,
  IngredientDefinition,
  IngredientId,
  KatoStyle,
  LoreId,
  ModeConfig,
} from './types';

// ---------------------------------------------------------------------------
// Daftar ID (tuple `as const` agar bisa dipakai `z.enum(...)`)
// ---------------------------------------------------------------------------
export const DISH_IDS = ['rendang', 'dendeng', 'tunjang', 'ayam_pop', 'kakap'] as const satisfies
  readonly DishId[];
export const INGREDIENT_IDS = ['cabai', 'daging', 'kelapa', 'ayam_ikan'] as const satisfies
  readonly IngredientId[];
export const CUSTOMER_ARCHETYPES = ['datuak', 'mahasiswa', 'adik_pelajar', 'sumando'] as const satisfies
  readonly CustomerArchetype[];
export const KATO_STYLES = ['mandaki', 'mandata', 'manurun', 'malereang'] as const satisfies
  readonly KatoStyle[];
export const EMPLOYEE_IDS = ['beni', 'sari', 'rian', 'budi'] as const satisfies readonly EmployeeId[];
export const GAME_PHASES = [
  'title',
  'morning',
  'noon',
  'evening',
  'settlement',
  'gameover',
] as const;
export const GAME_MODES = ['full', 'demo'] as const satisfies readonly GameMode[];
export const MOOD_TYPES = ['happy', 'neutral', 'upset'] as const;
export const KATO_GRADES = ['tepat', 'kurang_tepat', 'keliru'] as const;
export const EVENT_CATEGORIES = ['pasar', 'karyawan', 'budaya', 'pelanggan'] as const;
export const GAME_OVER_REASONS = ['cash', 'reputation', 'morale'] as const;
export const REPUTATION_TRAFFIC_LEVELS = ['sepi', 'normal', 'ramai'] as const;

/** 12 kartu Buku Tambo Literasi — sinkron dengan `data/minang-lore.json`. */
export const LORE_IDS = [
  'lore-rendang',
  'lore-dendeng',
  'lore-tunjang',
  'lore-ayam-pop',
  'lore-kakap',
  'lore-mandaki',
  'lore-mandata',
  'lore-manurun',
  'lore-malereang',
  'lore-sistem-mato',
  'lore-zakat-abs',
  'lore-panjar-rantau',
] as const satisfies readonly LoreId[];
export const TOTAL_LORE_CARDS = LORE_IDS.length;

// ---------------------------------------------------------------------------
// Kondisi Awal & Akuntansi
// ---------------------------------------------------------------------------
export const STARTING_CASH = 15_000_000;
export const STARTING_REPUTATION = 50;
export const STARTING_MORALE = 75;
/** Sewa, gas, listrik, uang sabun per hari. */
export const DAILY_FIXED_OPS = 220_000;
export const ZAKAT_RATE = 0.025;
export const TOTAL_DAYS = 100;
export const DEFAULT_OWNER_SHARE_PCT = 50;
/** Toggle simulasi Pemodal:Pengelola di layar Tutup Buku (50:50 vs 55:45). */
export const OWNER_SHARE_OPTIONS = [50, 55] as const;

/** Batas skala reputasi & moral tim. */
export const STAT_MIN = 0;
export const STAT_MAX = 100;

/** Pengubah permintaan berdasarkan `teamMorale` (SPEC 5.4). */
export const MORALE_HIGH_THRESHOLD = 70;
export const MORALE_HIGH_DEMAND_BONUS = 0.05;
export const MORALE_LOW_THRESHOLD = 40;
export const MORALE_LOW_DEMAND_PENALTY = 0.15;

/** Ambang tingkat arus pelanggan berdasarkan reputasi lapau (per babak). */
export const REPUTATION_LOW_THRESHOLD = 35;
export const REPUTATION_HIGH_THRESHOLD = 70;

/** Batas slider porsi masak harian per lauk di Fase Pagi. */
export const MAX_PORTIONS_PER_DISH = 150;

// ---------------------------------------------------------------------------
// Mode Permainan (total selalu 100 hari)
// ---------------------------------------------------------------------------
export const MODE_CONFIG: Record<GameMode, ModeConfig> = {
  full: {
    label: 'Mode Penuh',
    totalRounds: 10,
    daysPerRound: [10, 10, 10, 10, 10, 10, 10, 10, 10, 10],
  },
  demo: {
    label: 'Mode Demo Juri',
    totalRounds: 3,
    daysPerRound: [33, 33, 34],
  },
};

// ---------------------------------------------------------------------------
// 4 Bahan Utama
// ---------------------------------------------------------------------------
export const INGREDIENTS: Record<IngredientId, IngredientDefinition> = {
  cabai: { id: 'cabai', name: 'Cabai Merah', unit: 'kg', minPrice: 40_000, maxPrice: 85_000, basePrice: 60_000 },
  daging: { id: 'daging', name: 'Daging Sapi', unit: 'kg', minPrice: 125_000, maxPrice: 160_000, basePrice: 140_000 },
  kelapa: { id: 'kelapa', name: 'Kelapa (Karambia)', unit: 'butir', minPrice: 8_000, maxPrice: 16_000, basePrice: 12_000 },
  ayam_ikan: { id: 'ayam_ikan', name: 'Ayam & Ikan', unit: 'kg', minPrice: 32_000, maxPrice: 55_000, basePrice: 42_000 },
};

// ---------------------------------------------------------------------------
// 5 Lauk Andalan (resep per porsi dalam satuan bahan)
// ---------------------------------------------------------------------------
export const DISHES: Record<DishId, DishDefinition> = {
  rendang: {
    id: 'rendang',
    name: 'Rendang Daging',
    price: 24_000,
    recipe: { daging: 0.06, kelapa: 0.25, cabai: 0.03 },
    baseDemandPerDay: 30,
    loreId: 'lore-rendang',
    description: 'Lauk adat paling dicari; stabil dan tahan lama.',
  },
  dendeng: {
    id: 'dendeng',
    name: 'Dendeng Balado',
    price: 22_000,
    recipe: { daging: 0.04, cabai: 0.1 },
    baseDemandPerDay: 20,
    loreId: 'lore-dendeng',
    description: 'Sangat sensitif harga cabai.',
  },
  tunjang: {
    id: 'tunjang',
    name: 'Gulai Tunjang',
    price: 23_000,
    recipe: { daging: 0.05, kelapa: 0.3, cabai: 0.02 },
    baseDemandPerDay: 18,
    loreId: 'lore-tunjang',
    description: 'Gulai santan kaki sapi; hemat dan mengenyangkan.',
  },
  ayam_pop: {
    id: 'ayam_pop',
    name: 'Ayam Pop',
    price: 20_000,
    recipe: { ayam_ikan: 0.2, kelapa: 0.15 },
    baseDemandPerDay: 25,
    loreId: 'lore-ayam-pop',
    description: 'Tanpa cabai; aman saat harga cabai melonjak.',
  },
  kakap: {
    id: 'kakap',
    name: 'Gulai Kepala Kakap',
    price: 28_000,
    recipe: { ayam_ikan: 0.25, kelapa: 0.25, cabai: 0.03 },
    baseDemandPerDay: 15,
    loreId: 'lore-kakap',
    description: 'Margin terbesar, tetapi rawan sisa.',
  },
};

// ---------------------------------------------------------------------------
// 4 Karyawan Kongsi Sistem Mato (total 16,0 mato)
// Jangan dimutasi langsung — salin dengan `structuredClone(INITIAL_EMPLOYEES)`.
// ---------------------------------------------------------------------------
export const INITIAL_EMPLOYEES: EmployeeState[] = [
  { id: 'beni', name: 'Uda Beni', role: 'Koki Kepala', mato: 6, panjarHistory: [] },
  { id: 'sari', name: 'Uni Sari', role: 'Kasir Kepala', mato: 5, panjarHistory: [] },
  { id: 'rian', name: 'Ajo Rian', role: 'Palung', mato: 3, panjarHistory: [] },
  { id: 'budi', name: 'Budi', role: 'Pencuci Piring', mato: 2, panjarHistory: [] },
];

// ---------------------------------------------------------------------------
// Kato Nan Ampek — pemetaan 1-to-1 arketipe pelanggan
// ---------------------------------------------------------------------------
export const KATO_BY_ARCHETYPE: Record<CustomerArchetype, KatoStyle> = {
  datuak: 'mandaki',
  mahasiswa: 'mandata',
  adik_pelajar: 'manurun',
  sumando: 'malereang',
};

export const ARCHETYPE_LABELS: Record<CustomerArchetype, string> = {
  datuak: 'Datuak / Niniak Mamak',
  mahasiswa: 'Mahasiswa / Kawan Perantau',
  adik_pelajar: 'Adik Pelajar',
  sumando: 'Urang Sumando / Tamu Besan',
};

export const KATO_LABELS: Record<KatoStyle, string> = {
  mandaki: 'Kato Mandaki',
  mandata: 'Kato Mandata',
  manurun: 'Kato Manurun',
  malereang: 'Kato Malereang',
};

// ---------------------------------------------------------------------------
// Batas clamping keluaran AI (dipakai `src/lib/schemas.ts`)
// ---------------------------------------------------------------------------
export interface NumericBounds {
  min: number;
  max: number;
}

export const DIALOGUE_BOUNDS = {
  culturalScore: { min: 0, max: 100 },
  reputationDelta: { min: -10, max: 15 },
  bonusTipRp: { min: 0, max: 150_000 },
} as const satisfies Record<string, NumericBounds>;

export const EVENT_EFFECT_BOUNDS = {
  cashDelta: { min: -2_000_000, max: 2_000_000 },
  reputationDelta: { min: -15, max: 15 },
  moraleDelta: { min: -15, max: 15 },
  panjarAmount: { min: 0, max: 1_000_000 },
} as const satisfies Record<string, NumericBounds>;

export const REPUTATION_TRAFFIC_BOUNDS = {
  demandImpactPct: { min: -20, max: 20 },
  regularCustomerCount: { min: 0, max: 7 },
} as const satisfies Record<string, NumericBounds>;

/** Rentang aman per tingkat reputasi agar penilaian AI tidak pernah bertolak belakang dengan skor reputasi. */
export const REPUTATION_TIER_BOUNDS = {
  sepi: {
    demandImpactPct: { min: -20, max: -5 },
    regularCustomerCount: { min: 0, max: 1 },
  },
  normal: {
    demandImpactPct: { min: -5, max: 5 },
    regularCustomerCount: { min: 2, max: 4 },
  },
  ramai: {
    demandImpactPct: { min: 5, max: 20 },
    regularCustomerCount: { min: 5, max: 7 },
  },
} as const satisfies Record<
  (typeof REPUTATION_TRAFFIC_LEVELS)[number],
  Record<'demandImpactPct' | 'regularCustomerCount', NumericBounds>
>;

// ---------------------------------------------------------------------------
// AI
// ---------------------------------------------------------------------------
export const AI_TIMEOUT_MS = 10_000;
export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';
