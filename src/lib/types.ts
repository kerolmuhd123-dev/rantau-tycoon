/**
 * Kontrak tipe bersama — Rantau Tycoon: Kongsi 100 Hari.
 *
 * Dikunci di `main` pada Jam 0–2 (Task 4). Nama field mengikuti persis
 * `docs/API_CONTRACT.md` & `docs/SPEC.md`. Perubahan wajib disepakati 4 Role.
 */

// ---------------------------------------------------------------------------
// 1. Shared Domain Identifiers
// ---------------------------------------------------------------------------
export type DishId = 'rendang' | 'dendeng' | 'tunjang' | 'ayam_pop' | 'kakap';
export type IngredientId = 'cabai' | 'daging' | 'kelapa' | 'ayam_ikan';
export type CustomerArchetype = 'datuak' | 'mahasiswa' | 'adik_pelajar' | 'sumando';
export type KatoStyle = 'mandaki' | 'mandata' | 'manurun' | 'malereang';
export type GamePhase = 'title' | 'morning' | 'noon' | 'evening' | 'settlement' | 'gameover';
export type GameMode = 'full' | 'demo';
export type EmployeeId = 'beni' | 'sari' | 'rian' | 'budi';
export type MoodType = 'happy' | 'neutral' | 'upset';

/** 12 ID kartu Buku Tambo Literasi (`data/minang-lore.json`). */
export type LoreId =
  | 'lore-rendang'
  | 'lore-dendeng'
  | 'lore-tunjang'
  | 'lore-ayam-pop'
  | 'lore-kakap'
  | 'lore-mandaki'
  | 'lore-mandata'
  | 'lore-manurun'
  | 'lore-malereang'
  | 'lore-sistem-mato'
  | 'lore-zakat-abs'
  | 'lore-panjar-rantau';

export type KatoGrade = 'tepat' | 'kurang_tepat' | 'keliru';
export type EventCategory = 'pasar' | 'karyawan' | 'budaya' | 'pelanggan';
export type GameOverReason = 'cash' | 'reputation' | 'morale';
export type ReputationTrafficLevel = 'sepi' | 'normal' | 'ramai';

// ---------------------------------------------------------------------------
// 2. Data Master (Bahan, Lauk, Mode)
// ---------------------------------------------------------------------------
export interface IngredientDefinition {
  id: IngredientId;
  name: string;
  /** Satuan harga, mis. `'kg'` atau `'butir'`. */
  unit: string;
  minPrice: number;
  maxPrice: number;
  basePrice: number;
}

/** Harga pasar 1 satuan bahan pada babak berjalan (Rupiah). */
export type IngredientPriceMap = Record<IngredientId, number>;

export interface DishDefinition {
  id: DishId;
  name: string;
  /** Harga jual per porsi (Rupiah). */
  price: number;
  /** Kebutuhan bahan per porsi, dalam satuan `IngredientDefinition.unit`. */
  recipe: Partial<Record<IngredientId, number>>;
  /** Permintaan dasar per hari pada reputasi 50 & keramaian normal. */
  baseDemandPerDay: number;
  /** Kartu Tambo terkait filosofi lauk ini. */
  loreId: LoreId;
  description: string;
}

export interface ModeConfig {
  label: string;
  totalRounds: number;
  /** Jumlah hari per babak; `daysPerRound[round - 1]`. Total selalu 100. */
  daysPerRound: readonly number[];
}

// ---------------------------------------------------------------------------
// 3. Karyawan Kongsi & Panjar
// ---------------------------------------------------------------------------
export interface PanjarEntry {
  round: number;
  day: number;
  amount: number;
  reason: string;
}

export interface EmployeeState {
  id: EmployeeId;
  name: string;
  role: string;
  mato: number;
  panjarHistory: PanjarEntry[];
}

/** Ringkasan karyawan yang dikirim ke `POST /api/ai/event`. */
export interface EmployeeSummary {
  id: EmployeeId;
  name: string;
  role: string;
  mato: number;
}

// ---------------------------------------------------------------------------
// 4. Hasil Simulasi Babak, Log Keputusan & Tutup Buku
// ---------------------------------------------------------------------------
export interface RoundSummary {
  daysInRound: number;
  startingCash: number;
  endingCash: number;
  totalSalesRevenue: number;
  totalIngredientCost: number;
  totalFixedOpsCost: number;
  /** Porsi dimasak, terjual & sisa per lauk (akumulasi seluruh hari babak). */
  cookedPortions: Record<DishId, number>;
  soldPortions: Record<DishId, number>;
  wastedPortions: Record<DishId, number>;
  /** Total porsi sisa (food waste) seluruh lauk pada babak ini. */
  foodWastePortions: number;
  crowdMultiplier: number;
}

export interface DecisionLogEntry {
  round: number;
  day: number;
  phase: GamePhase;
  summary: string;
}

export interface MatoEmployeeShare {
  id: EmployeeId;
  name: string;
  role: string;
  mato: number;
  panjarHistory: PanjarEntry[];
  totalPanjar: number;
  grossEntitlement: number;
  /** Boleh negatif bila panjar melebihi hak bagi hasil. */
  netTakeHome: number;
  hasRemainingPanjarDebt: boolean;
}

export interface MatoSettlement {
  totalSalesRevenue: number;
  totalIngredientCost: number;
  totalFixedOpsCost: number;
  totalOtherNetRp: number;
  /** Biaya Investasi Usaha (0 bila tidak ada belanja perabot). */
  totalUpgradeCost?: number;
  grossProfit: number;
  zakatAmount: number;
  netProfit: number;
  ownerSharePct: number;
  ownerShare: number;
  employeePool: number;
  totalMatoPoints: number;
  valuePerMato: number;
  employees: MatoEmployeeShare[];
}

export type SettlementSummary = Pick<
  MatoSettlement,
  'grossProfit' | 'zakatAmount' | 'netProfit' | 'valuePerMato'
>;

// ---------------------------------------------------------------------------
// 5. Kontrak AI — POST /api/ai/dialogue
// ---------------------------------------------------------------------------
export interface DialogueRequest {
  round: number;
  day: number;
  customerArchetype: CustomerArchetype;
  dishId: DishId;
  scenarioId: string;
  openingLine: string;
  expectedKatoStyle: KatoStyle;
  targetLoreId: LoreId;
  playerMessage: string;
  chosenKatoStyle: KatoStyle;
  unlockedLoreIds: LoreId[];
}

export interface DialogueResponse {
  isFallback: boolean;
  npcReply: string;
  katoGrade: KatoGrade;
  /** 0..100 */
  culturalScore: number;
  mood: MoodType;
  /** -10..15 */
  reputationDelta: number;
  /** 0..150_000 */
  bonusTipRp: number;
  learningNote: string;
  unlockLoreId: LoreId | null;
}

// ---------------------------------------------------------------------------
// 5b. Kontrak AI — POST /api/ai/dialogue-opening (Batch Prefetch Fase Siang)
// ---------------------------------------------------------------------------
export interface DialogueOpeningCustomerInput {
  customerId: string;
  archetype: CustomerArchetype;
  expectedKatoStyle: KatoStyle;
  dishId: DishId;
  targetLoreId: LoreId;
  fallbackScenarioId: string;
}

export interface DialogueOpeningRequest {
  round: number;
  day: number;
  cash: number;
  reputation: number;
  teamMorale: number;
  crowdMultiplier: number;
  highestPriceIngredient: IngredientId;
  /** `null` bila belum ada / tanpa sisa lauk. */
  highestWasteDish: DishId | null;
  unlockedLoreIds: LoreId[];
  pastOpeningTopics: string[];
  /** Ringkasan 1–6 keputusan terbaru pemain untuk bahan penilaian reputasi AI. */
  recentDecisions?: string[];
  customers: DialogueOpeningCustomerInput[];
}

export interface ReputationAssessment {
  trafficLevel: ReputationTrafficLevel;
  /** Dampak tambahan AI terhadap permintaan harian (-20..20%). */
  demandImpactPct: number;
  /** Jumlah pelanggan biasa visual yang masuk kanvas Phaser babak ini (0..7). */
  regularCustomerCount: number;
  /** Kutipan singkat "buah bibir pasar" dalam Bahasa Minangkabau. */
  wordOfMouth: string;
  /** Penjelasan singkat (Bahasa Indonesia) pengaruh reputasi terhadap arus pelanggan. */
  reason: string;
}

export interface GeneratedDialogueOpening {
  customerId: string;
  openingLine: string;
  contextHint: string;
  /** Tepat 3 saran cepat: indeks 0 santun/tepat, 1 netral, 2 kurang sopan/keliru. */
  quickReplies: [string, string, string];
  topicTag: string;
}

export interface DialogueOpeningResponse {
  isFallback: boolean;
  reputationAssessment: ReputationAssessment;
  openings: GeneratedDialogueOpening[];
}

// ---------------------------------------------------------------------------
// 6. Kontrak AI — POST /api/ai/event
// ---------------------------------------------------------------------------
export interface EventRequest {
  round: number;
  day: number;
  cash: number;
  reputation: number;
  teamMorale: number;
  highestPriceIngredient: IngredientId;
  /** `null` bila babak ini tanpa sisa lauk. */
  highestWasteDish: DishId | null;
  pastEventThemes: string[];
  employees: EmployeeSummary[];
}

/**
 * Efek terukur 1 opsi Event Sore (sudah di-clamp oleh `clampEventEffects`).
 * `cashDelta` HANYA dampak kas non-panjar; panjar dipotong terpisah oleh engine.
 */
export interface EventChoiceEffects {
  /** -2_000_000..2_000_000 */
  cashDelta: number;
  /** -15..15 */
  reputationDelta: number;
  /** -15..15 */
  moraleDelta: number;
  panjarEmployeeId?: EmployeeId | null;
  /** 0..1_000_000 */
  panjarAmount?: number;
  panjarReason?: string | null;
  unlockLoreId?: LoreId | null;
}

export interface EventChoice {
  id: string;
  label: string;
  katoHint: string;
  effects: EventChoiceEffects;
  outcomeText: string;
}

export interface EventResponse {
  isFallback: boolean;
  title: string;
  narrative: string;
  culturalContext: string;
  category: EventCategory;
  /** Selalu tepat 3 opsi. */
  choices: EventChoice[];
}

// ---------------------------------------------------------------------------
// 7. Kontrak AI — POST /api/ai/evaluate
// ---------------------------------------------------------------------------
export interface EvaluateRequest {
  mode: GameMode;
  isGameOver: boolean;
  gameOverReason: GameOverReason | null;
  finalDay: number;
  settlementSummary: SettlementSummary;
  teamMorale: number;
  totalFoodWastePortions: number;
  katoCorrectCount: number;
  katoTotalCount: number;
  unlockedLoreCount: number;
  decisionLog: DecisionLogEntry[];
}

export interface PetatahPetitih {
  minang: string;
  arti: string;
}

export interface EvaluateResponse {
  isFallback: boolean;
  titleRank: string;
  mamakSpeech: string;
  /** 2..3 butir */
  strengths: string[];
  /** Tepat 2 butir */
  improvements: string[];
  petatahPetitih: PetatahPetitih;
}

// ---------------------------------------------------------------------------
// 8. State Permainan (Zustand + localStorage)
// ---------------------------------------------------------------------------
export interface GameState {
  mode: GameMode;
  phase: GamePhase;
  /** Babak berjalan, mulai dari 1. */
  round: number;
  totalRounds: number;
  /** Hari kumulatif yang sudah dilalui (0..100). */
  day: number;

  cash: number;
  /** 0..100 */
  reputation: number;
  /** 0..100 */
  teamMorale: number;

  employees: EmployeeState[];
  marketPrices: IngredientPriceMap;
  /** Ramalan keramaian babak berjalan (1 = normal). */
  crowdMultiplier: number;
  /** Rencana porsi masak per hari (Fase Pagi). */
  dailyPlan: Record<DishId, number>;
  roundHistory: RoundSummary[];

  /** Akumulator P&L 100 hari untuk `calculateMatoSettlement`. */
  totalSalesRevenue: number;
  totalIngredientCost: number;
  totalFixedOpsCost: number;
  /** `bonusTipRp` dialog + `event.cashDelta` (tanpa panjar). */
  totalOtherNetRp: number;
  totalFoodWastePortions: number;

  katoCorrectCount: number;
  katoTotalCount: number;
  unlockedLoreIds: LoreId[];
  decisionLog: DecisionLogEntry[];
  pastEventThemes: string[];

  currentEvent: EventResponse | null;
  /** 50 (default) atau 55 untuk simulasi rasio Pemodal:Pengelola. */
  ownerSharePct: number;
  settlement: MatoSettlement | null;
  evaluation: EvaluateResponse | null;
  gameOverReason: GameOverReason | null;

  /** Level perabot tertinggi yang dimiliki (1..3), direset tiap permainan baru. */
  ownedUpgrades: OwnedUpgrades;
  /** Level tampilan perabot yang sedang dipasang (0..owned). */
  equippedUpgrades: EquippedUpgrades;
  /** Total belanja perabot — "Biaya Investasi Usaha", mengurangi grossProfit. */
  totalUpgradeCost: number;
  /** Berapa kali toko jeda babak sudah dibuka/ditutup. */
  shopVisitsUsed: number;
}

export type UpgradeId = 'meja_kursi' | 'dapur' | 'etalase' | 'lampu' | 'kipas' | 'lantai';
export type UpgradeLevel = 1 | 2 | 3;
export type UpgradeVisualLevel = 0 | 1 | 2 | 3;
export type OwnedUpgrades = Partial<Record<UpgradeId, UpgradeLevel>>;
export type EquippedUpgrades = Partial<Record<UpgradeId, UpgradeVisualLevel>>;
