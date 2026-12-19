/**
 * Mesin ekonomi Rolling Daily — Rantau Tycoon (100% deterministik).
 *
 * Seluruh fungsi murni (tanpa efek samping). Keacakan hanya masuk lewat
 * parameter `rng`, sehingga hasil selalu bisa direproduksi di test.
 * Semua angka uang berupa integer Rupiah.
 */
import {
  DAILY_FIXED_OPS,
  DEFAULT_OWNER_SHARE_PCT,
  DIALOGUE_BOUNDS,
  DISHES,
  DISH_IDS,
  INGREDIENTS,
  INGREDIENT_IDS,
  INITIAL_EMPLOYEES,
  MAX_PORTIONS_PER_DISH,
  MODE_CONFIG,
  MORALE_HIGH_DEMAND_BONUS,
  MORALE_HIGH_THRESHOLD,
  MORALE_LOW_DEMAND_PENALTY,
  MORALE_LOW_THRESHOLD,
  REPUTATION_HIGH_THRESHOLD,
  REPUTATION_LOW_THRESHOLD,
  REPUTATION_TRAFFIC_BOUNDS,
  STARTING_CASH,
  STARTING_MORALE,
  STARTING_REPUTATION,
  STAT_MAX,
  STAT_MIN,
} from './constants';
import { clampEventEffects, clampNumber } from './schemas';
import { NO_UPGRADE_EFFECTS, type UpgradeEffects } from './upgrades';
import type {
  DialogueResponse,
  DishId,
  EventChoiceEffects,
  GameMode,
  GameOverReason,
  GameState,
  IngredientId,
  IngredientPriceMap,
  LoreId,
  ReputationTrafficLevel,
  RoundSummary,
} from './types';

// ---------------------------------------------------------------------------
// Utilitas
// ---------------------------------------------------------------------------
export type Rng = () => number;

/** PRNG mulberry32 — deterministik untuk seed yang sama. */
export function createSeededRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clampStat = (value: number): number => Math.min(STAT_MAX, Math.max(STAT_MIN, value));

export function createEmptyDishRecord(): Record<DishId, number> {
  return { rendang: 0, dendeng: 0, tunjang: 0, ayam_pop: 0, kakap: 0 };
}

/** Rencana porsi awal yang aman (= permintaan dasar per hari). */
export function createDefaultDailyPlan(): Record<DishId, number> {
  const plan = createEmptyDishRecord();
  for (const id of DISH_IDS) plan[id] = DISHES[id].baseDemandPerDay;
  return plan;
}

export function getDaysInRound(mode: GameMode, round: number): number {
  const cfg = MODE_CONFIG[mode];
  const index = Math.min(cfg.totalRounds, Math.max(1, Math.floor(round))) - 1;
  return cfg.daysPerRound[index];
}

// ---------------------------------------------------------------------------
// Pasar, Keramaian & HPP
// ---------------------------------------------------------------------------
const PRICE_STEP = 500;

/** Harga bahan babak ini di dalam rentang SPEC, dibulatkan ke Rp 500. */
export function generateMarketPrices(round: number, rng: Rng = createSeededRng(round)): IngredientPriceMap {
  const prices = {} as IngredientPriceMap;
  for (const id of INGREDIENT_IDS) {
    const { minPrice, maxPrice } = INGREDIENTS[id];
    const raw = minPrice + rng() * (maxPrice - minPrice);
    const stepped = Math.round(raw / PRICE_STEP) * PRICE_STEP;
    prices[id] = Math.min(maxPrice, Math.max(minPrice, stepped));
  }
  return prices;
}

export const CROWD_MIN = 0.85;
export const CROWD_MAX = 1.2;

/** Ramalan keramaian babak (0.85 sepi .. 1.2 ramai), 2 desimal. */
export function generateCrowdMultiplier(rng: Rng = Math.random): number {
  const raw = CROWD_MIN + rng() * (CROWD_MAX - CROWD_MIN);
  return Math.min(CROWD_MAX, Math.max(CROWD_MIN, Math.round(raw * 100) / 100));
}

export function getCrowdForecastLabel(multiplier: number): string {
  if (multiplier >= 1.1) return 'Ramai (musim pulang basamo)';
  if (multiplier <= 0.95) return 'Sepi (musim hujan)';
  return 'Normal';
}

/** Bahan yang harganya paling tinggi relatif terhadap rentang normalnya. */
export function findHighestPriceIngredient(prices: IngredientPriceMap): IngredientId {
  let best: IngredientId = INGREDIENT_IDS[0];
  let bestRatio = -Infinity;
  for (const id of INGREDIENT_IDS) {
    const { minPrice, maxPrice } = INGREDIENTS[id];
    const ratio = (prices[id] - minPrice) / (maxPrice - minPrice);
    if (ratio > bestRatio) {
      best = id;
      bestRatio = ratio;
    }
  }
  return best;
}

export function calculateDishHpp(
  dishId: DishId,
  prices: IngredientPriceMap,
): { hpp: number; marginRp: number; marginPct: number } {
  const dish = DISHES[dishId];
  let raw = 0;
  for (const id of INGREDIENT_IDS) {
    raw += (dish.recipe[id] ?? 0) * prices[id];
  }
  const hpp = Math.round(raw);
  const marginRp = dish.price - hpp;
  const marginPct = Math.round((marginRp / dish.price) * 1000) / 10;
  return { hpp, marginRp, marginPct };
}

export function calculateDailyIngredientCost(
  portions: Record<DishId, number>,
  prices: IngredientPriceMap,
): number {
  return DISH_IDS.reduce(
    (sum, id) => sum + (portions[id] ?? 0) * calculateDishHpp(id, prices).hpp,
    0,
  );
}

const formatRp = (n: number) => `Rp ${n.toLocaleString('id-ID')}`;

/**
 * Validasi modal Fase Pagi — cukup biaya bahan 1 hari (`dailyIngredientCost <= cash`),
 * bukan × jumlah hari babak (Rolling Daily).
 */
export function validateDailyPlan(
  portions: Record<DishId, number>,
  prices: IngredientPriceMap,
  currentCash: number,
  /** [Eksperimen Toko] Bonus batas porsi dari Dapur & Kompor Besar. */
  portionCapBonus = 0,
): { valid: boolean; dailyIngredientCost: number; error?: string } {
  const portionCap = MAX_PORTIONS_PER_DISH + Math.max(0, Math.floor(portionCapBonus));
  for (const id of DISH_IDS) {
    const n = portions[id];
    if (!Number.isInteger(n) || n < 0) {
      return {
        valid: false,
        dailyIngredientCost: 0,
        error: `Porsi ${DISHES[id].name} harus bilangan bulat ≥ 0.`,
      };
    }
  }

  const dailyIngredientCost = calculateDailyIngredientCost(portions, prices);
  const totalPortions = DISH_IDS.reduce((sum, id) => sum + portions[id], 0);

  if (totalPortions === 0) {
    return { valid: false, dailyIngredientCost, error: 'Masak minimal 1 porsi untuk membuka lapau.' };
  }
  if (dailyIngredientCost > currentCash) {
    return {
      valid: false,
      dailyIngredientCost,
      error: `Modal tidak cukup: belanja bahan 1 hari ${formatRp(dailyIngredientCost)} melebihi kas ${formatRp(currentCash)}.`,
    };
  }
  const overCap = DISH_IDS.find((id) => portions[id] > portionCap);
  if (overCap) {
    return {
      valid: false,
      dailyIngredientCost,
      error: `Porsi ${DISHES[overCap].name} maksimal ${portionCap} per hari.`,
    };
  }
  return { valid: true, dailyIngredientCost };
}

// ---------------------------------------------------------------------------
// Permintaan & Simulasi Rolling Daily
// ---------------------------------------------------------------------------
/** `teamMorale >= 70` → +5%, `< 40` → -15% (SPEC §5.4). */
export function getMoraleDemandModifier(teamMorale: number): number {
  if (teamMorale >= MORALE_HIGH_THRESHOLD) return 1 + MORALE_HIGH_DEMAND_BONUS;
  if (teamMorale < MORALE_LOW_THRESHOLD) return 1 - MORALE_LOW_DEMAND_PENALTY;
  return 1;
}

/** Reputasi 0 → ×0.5, 50 → ×1.0, 100 → ×1.5. */
export function getReputationDemandModifier(reputation: number): number {
  return 0.5 + clampStat(reputation) / 100;
}

/** Klasifikasi arus tamu berdasarkan reputasi lapau: `< 35` sepi, `35..69` normal, `>= 70` ramai. */
export function getReputationTrafficLevel(reputation: number): ReputationTrafficLevel {
  const rep = clampStat(reputation);
  if (rep < REPUTATION_LOW_THRESHOLD) return 'sepi';
  if (rep >= REPUTATION_HIGH_THRESHOLD) return 'ramai';
  return 'normal';
}

/** Jumlah pelanggan biasa baseline per babak (0..7) yang naik monoton mengikuti reputasi. */
export function getBaselineRegularCustomerCount(reputation: number): number {
  const rep = clampStat(reputation);
  if (rep < 20) return 0;
  if (rep < REPUTATION_LOW_THRESHOLD) return 1;
  if (rep < 45) return 2;
  if (rep < 60) return 3;
  if (rep < REPUTATION_HIGH_THRESHOLD) return 4;
  if (rep < 82) return 5;
  if (rep < 92) return 6;
  return 7;
}

/** Persentase dampak reputasi baseline (-20..20%) saat fallback deterministik. */
export function getBaselineReputationDemandImpactPct(reputation: number): number {
  const rep = clampStat(reputation);
  if (rep < 20) return -20;
  if (rep < REPUTATION_LOW_THRESHOLD) return -12;
  if (rep < 45) return -4;
  if (rep < 60) return 0;
  if (rep < REPUTATION_HIGH_THRESHOLD) return 4;
  if (rep < 82) return 10;
  if (rep < 92) return 15;
  return 20;
}

/** Pola mingguan deterministik: 5 hari kerja ×0.94, 2 hari akhir pekan ×1.15 (rata-rata ≈ 1). */
export function getDayOfWeekModifier(dayIndex: number): number {
  return dayIndex % 7 >= 5 ? 1.15 : 0.94;
}

export function calculateDailyDemand(
  dishId: DishId,
  ctx: {
    reputation: number;
    teamMorale: number;
    crowdMultiplier: number;
    dayIndex: number;
    /** [Eksperimen Toko] 1 + total bonus permintaan perabot. */
    demandMultiplier?: number;
    /** Penyesuaian permintaan dari penilaian reputasi AI babak ini (-20..20%). */
    aiDemandImpactPct?: number;
  },
): number {
  const clampedAiImpact = clampNumber(
    ctx.aiDemandImpactPct ?? 0,
    REPUTATION_TRAFFIC_BOUNDS.demandImpactPct,
  );
  const aiDemandMultiplier = 1 + clampedAiImpact / 100;
  const demand =
    DISHES[dishId].baseDemandPerDay *
    (ctx.demandMultiplier ?? 1) *
    getReputationDemandModifier(ctx.reputation) *
    aiDemandMultiplier *
    ctx.crowdMultiplier *
    getMoraleDemandModifier(ctx.teamMorale) *
    getDayOfWeekModifier(ctx.dayIndex);
  return Math.max(0, Math.round(demand));
}

export interface SimulateRoundInput {
  portions: Record<DishId, number>;
  prices: IngredientPriceMap;
  daysInRound: number;
  reputation: number;
  teamMorale: number;
  crowdMultiplier: number;
  startingCash: number;
  /** [Eksperimen Toko] Efek perabot; default tanpa perabot. */
  upgradeEffects?: UpgradeEffects;
  /** Dampak permintaan dari penilaian reputasi AI babak ini (-20..20%, di-clamp ketat). */
  aiDemandImpactPct?: number;
}

/**
 * Menyimulasikan perputaran kas harian selama `daysInRound` hari.
 * Setiap hari: belanja bahan (diperkecil proporsional bila kas kurang) → jual
 * sesuai permintaan → bayar operasional tetap. Sisa porsi = food waste.
 */
export function simulateRollingRound(input: SimulateRoundInput): RoundSummary {
  const {
    portions,
    prices,
    daysInRound,
    reputation,
    teamMorale,
    crowdMultiplier,
    startingCash,
    aiDemandImpactPct = 0,
  } = input;
  const { demandMultiplier, wasteReductionPct } = input.upgradeEffects ?? NO_UPGRADE_EFFECTS;
  const hpp = createEmptyDishRecord();
  for (const id of DISH_IDS) hpp[id] = calculateDishHpp(id, prices).hpp;

  const cookedPortions = createEmptyDishRecord();
  const soldPortions = createEmptyDishRecord();
  const wastedPortions = createEmptyDishRecord();
  const plannedCost = calculateDailyIngredientCost(portions, prices);

  let cash = startingCash;
  let totalSalesRevenue = 0;
  let totalIngredientCost = 0;
  let totalFixedOpsCost = 0;

  for (let dayIndex = 0; dayIndex < daysInRound; dayIndex++) {
    const affordable = plannedCost <= cash ? 1 : plannedCost > 0 ? Math.max(0, cash) / plannedCost : 0;

    let dayCost = 0;
    let dayRevenue = 0;
    for (const id of DISH_IDS) {
      const cooked = affordable >= 1 ? portions[id] : Math.floor(portions[id] * affordable);
      const demand = calculateDailyDemand(id, {
        reputation,
        teamMorale,
        crowdMultiplier,
        dayIndex,
        demandMultiplier,
        aiDemandImpactPct,
      });
      const sold = Math.min(cooked, demand);
      const leftover = cooked - sold;
      // Etalase baru menjaga sebagian sisa tetap layak (tidak terbuang), tapi tidak menambah uang.
      const savedFromWaste = Math.floor(leftover * wasteReductionPct);
      cookedPortions[id] += cooked;
      soldPortions[id] += sold;
      wastedPortions[id] += leftover - savedFromWaste;
      dayCost += cooked * hpp[id];
      dayRevenue += sold * DISHES[id].price;
    }

    cash = cash - dayCost + dayRevenue - DAILY_FIXED_OPS;
    totalIngredientCost += dayCost;
    totalSalesRevenue += dayRevenue;
    totalFixedOpsCost += DAILY_FIXED_OPS;
  }

  return {
    daysInRound,
    startingCash,
    endingCash: cash,
    totalSalesRevenue,
    totalIngredientCost,
    totalFixedOpsCost,
    cookedPortions,
    soldPortions,
    wastedPortions,
    foodWastePortions: DISH_IDS.reduce((sum, id) => sum + wastedPortions[id], 0),
    crowdMultiplier,
  };
}

export function findHighestWasteDish(summary: RoundSummary | null | undefined): DishId | null {
  if (!summary) return null;
  let best: DishId | null = null;
  let bestWaste = 0;
  for (const id of DISH_IDS) {
    if (summary.wastedPortions[id] > bestWaste) {
      best = id;
      bestWaste = summary.wastedPortions[id];
    }
  }
  return best;
}

// ---------------------------------------------------------------------------
// Penerapan hasil Dialog & Event ke State
// ---------------------------------------------------------------------------
const withLore = (ids: LoreId[], loreId: LoreId | null | undefined): LoreId[] =>
  loreId && !ids.includes(loreId) ? [...ids, loreId] : ids;

/**
 * Menerapkan efek opsi Event Sore. `cashDelta` masuk ke kas & `totalOtherNetRp`;
 * panjar memotong kas secara terpisah, dicatat di `panjarHistory`, dan TIDAK
 * menyentuh `totalOtherNetRp` (sehingga tidak mengurangi grossProfit / zakat).
 */
export function applyEventChoice(state: GameState, effects: EventChoiceEffects): GameState {
  const fx = clampEventEffects(effects);
  const panjarTarget =
    fx.panjarEmployeeId && fx.panjarAmount && fx.panjarAmount > 0
      ? state.employees.find((e) => e.id === fx.panjarEmployeeId)
      : undefined;
  const panjarAmount = panjarTarget ? fx.panjarAmount ?? 0 : 0;

  const employees = state.employees.map((emp) =>
    panjarTarget && emp.id === panjarTarget.id
      ? {
          ...emp,
          panjarHistory: [
            ...emp.panjarHistory,
            {
              round: state.round,
              day: state.day,
              amount: panjarAmount,
              reason: fx.panjarReason ?? 'Panjar karyawan',
            },
          ],
        }
      : emp,
  );

  return {
    ...state,
    cash: state.cash + fx.cashDelta - panjarAmount,
    totalOtherNetRp: state.totalOtherNetRp + fx.cashDelta,
    reputation: clampStat(state.reputation + fx.reputationDelta),
    teamMorale: clampStat(state.teamMorale + fx.moraleDelta),
    employees,
    unlockedLoreIds: withLore(state.unlockedLoreIds, fx.unlockLoreId),
  };
}

/** Menerapkan hasil Dialog AI: tip masuk kas & `totalOtherNetRp`, reputasi di-clamp. */
export function applyDialogueResult(state: GameState, result: DialogueResponse): GameState {
  const tip = clampNumber(result.bonusTipRp, DIALOGUE_BOUNDS.bonusTipRp);
  const repDelta = clampNumber(result.reputationDelta, DIALOGUE_BOUNDS.reputationDelta);
  return {
    ...state,
    cash: state.cash + tip,
    totalOtherNetRp: state.totalOtherNetRp + tip,
    reputation: clampStat(state.reputation + repDelta),
    katoTotalCount: state.katoTotalCount + 1,
    katoCorrectCount: state.katoCorrectCount + (result.katoGrade === 'tepat' ? 1 : 0),
    unlockedLoreIds: withLore(state.unlockedLoreIds, result.unlockLoreId),
  };
}

/** Kalah dini: `cash < 0`, `reputation <= 0`, atau `teamMorale <= 0`. */
export function checkGameOver(state: Pick<GameState, 'cash' | 'reputation' | 'teamMorale'>): GameOverReason | null {
  if (state.cash < 0) return 'cash';
  if (state.reputation <= 0) return 'reputation';
  if (state.teamMorale <= 0) return 'morale';
  return null;
}

// ---------------------------------------------------------------------------
// State awal
// ---------------------------------------------------------------------------
export function createInitialGameState(mode: GameMode, rng: Rng = Math.random): GameState {
  return {
    mode,
    phase: 'morning',
    round: 1,
    totalRounds: MODE_CONFIG[mode].totalRounds,
    day: 0,
    cash: STARTING_CASH,
    reputation: STARTING_REPUTATION,
    teamMorale: STARTING_MORALE,
    employees: structuredClone(INITIAL_EMPLOYEES),
    marketPrices: generateMarketPrices(1, rng),
    crowdMultiplier: generateCrowdMultiplier(rng),
    dailyPlan: createDefaultDailyPlan(),
    roundHistory: [],
    totalSalesRevenue: 0,
    totalIngredientCost: 0,
    totalFixedOpsCost: 0,
    totalOtherNetRp: 0,
    totalFoodWastePortions: 0,
    katoCorrectCount: 0,
    katoTotalCount: 0,
    unlockedLoreIds: [],
    decisionLog: [],
    pastEventThemes: [],
    currentEvent: null,
    ownerSharePct: DEFAULT_OWNER_SHARE_PCT,
    settlement: null,
    evaluation: null,
    gameOverReason: null,
    ownedUpgrades: {},
    equippedUpgrades: {},
    totalUpgradeCost: 0,
    shopVisitsUsed: 0,
  };
}
