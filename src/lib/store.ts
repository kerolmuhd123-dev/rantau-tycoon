/**
 * Client Game Store (Zustand) + auto-save `localStorage` berversi.
 *
 * - Seluruh hitungan uang didelegasikan ke `game-engine.ts` & `mato-calc.ts`.
 * - Aman dari SSR: `localStorage` hanya disentuh bila `typeof window !== 'undefined'`.
 * - Save rusak / versi lama / field hilang → dipulihkan ke state awal tanpa crash
 *   (Review Focus #5). Panggil `hydrateFromStorage()` di `useEffect` sisi klien.
 */
import { create } from 'zustand';
import { z } from 'zod';
import {
  DISHES,
  DISH_IDS,
  EMPLOYEE_IDS,
  GAME_MODES,
  GAME_OVER_REASONS,
  GAME_PHASES,
  INGREDIENT_IDS,
  LORE_IDS,
  MODE_CONFIG,
} from './constants';
import {
  applyDialogueResult,
  applyEventChoice,
  checkGameOver,
  createInitialGameState,
  findHighestPriceIngredient,
  findHighestWasteDish,
  generateCrowdMultiplier,
  generateMarketPrices,
  getDaysInRound,
  simulateRollingRound,
  validateDailyPlan,
} from './game-engine';
import { calculateMatoSettlement } from './mato-calc';
import { evaluateResponseSchema, eventResponseSchema } from './schemas';
import type {
  DecisionLogEntry,
  DialogueResponse,
  DishId,
  EvaluateRequest,
  EvaluateResponse,
  EventChoice,
  EventRequest,
  EventResponse,
  GameMode,
  GamePhase,
  GameState,
  LoreId,
  MatoSettlement,
  RoundSummary,
} from './types';

export const SAVE_VERSION = 1;
export const STORAGE_KEY = 'rantau-tycoon-save-v1';
export const BEST_SCORE_KEY = 'rantau-tycoon-best-v1';

// ---------------------------------------------------------------------------
// Skema validasi save (harus mencakup SELURUH field GameState — dicek di test)
// ---------------------------------------------------------------------------
const int = z.number().int();
const dishRecord = z.record(z.enum(DISH_IDS), z.number());
const panjarEntrySchema = z.object({ round: int, day: int, amount: int, reason: z.string() });

const roundSummarySchema = z.object({
  daysInRound: int,
  startingCash: int,
  endingCash: int,
  totalSalesRevenue: int,
  totalIngredientCost: int,
  totalFixedOpsCost: int,
  cookedPortions: dishRecord,
  soldPortions: dishRecord,
  wastedPortions: dishRecord,
  foodWastePortions: int,
  crowdMultiplier: z.number(),
});

const settlementSchema = z.object({
  totalSalesRevenue: int,
  totalIngredientCost: int,
  totalFixedOpsCost: int,
  totalOtherNetRp: int,
  grossProfit: int,
  zakatAmount: int,
  netProfit: int,
  ownerSharePct: z.number(),
  ownerShare: int,
  employeePool: int,
  totalMatoPoints: z.number(),
  valuePerMato: int,
  employees: z.array(
    z.object({
      id: z.enum(EMPLOYEE_IDS),
      name: z.string(),
      role: z.string(),
      mato: z.number(),
      panjarHistory: z.array(panjarEntrySchema),
      totalPanjar: int,
      grossEntitlement: int,
      netTakeHome: int,
      hasRemainingPanjarDebt: z.boolean(),
    }),
  ),
});

export const persistedGameStateSchema = z
  .object({
    mode: z.enum(GAME_MODES),
    phase: z.enum(GAME_PHASES),
    round: int.min(1),
    totalRounds: int,
    day: int.min(0).max(100),
    cash: int,
    reputation: z.number().min(0).max(100),
    teamMorale: z.number().min(0).max(100),
    employees: z
      .array(
        z.object({
          id: z.enum(EMPLOYEE_IDS),
          name: z.string(),
          role: z.string(),
          mato: z.number(),
          panjarHistory: z.array(panjarEntrySchema),
        }),
      )
      .length(EMPLOYEE_IDS.length),
    marketPrices: z.record(z.enum(INGREDIENT_IDS), int),
    crowdMultiplier: z.number(),
    dailyPlan: dishRecord,
    roundHistory: z.array(roundSummarySchema),
    totalSalesRevenue: int,
    totalIngredientCost: int,
    totalFixedOpsCost: int,
    totalOtherNetRp: int,
    totalFoodWastePortions: int,
    katoCorrectCount: int,
    katoTotalCount: int,
    unlockedLoreIds: z.array(z.enum(LORE_IDS)),
    decisionLog: z.array(
      z.object({ round: int, day: int, phase: z.enum(GAME_PHASES), summary: z.string() }),
    ),
    pastEventThemes: z.array(z.string()),
    currentEvent: eventResponseSchema.nullable(),
    ownerSharePct: z.number().min(0).max(100),
    settlement: settlementSchema.nullable(),
    evaluation: evaluateResponseSchema.nullable(),
    gameOverReason: z.enum(GAME_OVER_REASONS).nullable(),
  })
  .refine(
    (s) => s.totalRounds === MODE_CONFIG[s.mode].totalRounds && s.round <= s.totalRounds,
    { message: 'round/totalRounds tidak cocok dengan mode' },
  );

const GAME_STATE_KEYS = Object.keys(persistedGameStateSchema.shape) as (keyof GameState)[];

// ---------------------------------------------------------------------------
// localStorage (SSR-safe)
// ---------------------------------------------------------------------------
function getStorage(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function pickGameState(source: GameState): GameState {
  const out = {} as Record<string, unknown>;
  for (const key of GAME_STATE_KEYS) out[key] = source[key];
  return out as unknown as GameState;
}

function saveGame(state: GameState): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(
      STORAGE_KEY,
      JSON.stringify({ saveVersion: SAVE_VERSION, savedAt: Date.now(), state: pickGameState(state) }),
    );
  } catch {
    // Kuota penuh / mode privat — permainan tetap jalan tanpa auto-save.
  }
}

function clearSave(): void {
  try {
    getStorage()?.removeItem(STORAGE_KEY);
  } catch {
    // abaikan
  }
}

function readSave(): GameState | null {
  const raw = getStorage()?.getItem(STORAGE_KEY);
  if (!raw) return null;
  const data: unknown = JSON.parse(raw);
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return null;
  const { saveVersion, state } = data as { saveVersion?: unknown; state?: unknown };
  if (saveVersion !== SAVE_VERSION) return null;
  const parsed = persistedGameStateSchema.safeParse(state);
  return parsed.success ? parsed.data : null;
}

/** Untuk tombol "Lanjutkan" di Layar Judul. */
export function hasSavedGame(): boolean {
  try {
    return readSave() !== null;
  } catch {
    return false;
  }
}

function readBestScore(): number | null {
  try {
    const raw = getStorage()?.getItem(BEST_SCORE_KEY);
    const n = raw === null || raw === undefined ? NaN : Number(raw);
    return Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}

function writeBestScore(value: number): void {
  try {
    getStorage()?.setItem(BEST_SCORE_KEY, String(value));
  } catch {
    // abaikan
  }
}

// ---------------------------------------------------------------------------
// Helper murni
// ---------------------------------------------------------------------------
const createTitleState = (): GameState => ({ ...createInitialGameState('demo'), phase: 'title' });

const truncate = (text: string, max = 200) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

const logEntry = (s: GameState, phase: GamePhase, summary: string): DecisionLogEntry => ({
  round: s.round,
  day: s.day,
  phase,
  summary: truncate(summary),
});

const formatRp = (n: number) => `Rp ${n.toLocaleString('id-ID')}`;

const describePlan = (portions: Record<DishId, number>) =>
  DISH_IDS.filter((id) => portions[id] > 0)
    .map((id) => `${DISHES[id].name} ${portions[id]}`)
    .join(', ');

export function computeSettlement(s: GameState): MatoSettlement {
  return calculateMatoSettlement({
    totalSalesRevenue: s.totalSalesRevenue,
    totalIngredientCost: s.totalIngredientCost,
    totalFixedOpsCost: s.totalFixedOpsCost,
    totalOtherNetRp: s.totalOtherNetRp,
    employees: s.employees,
    ownerSharePct: s.ownerSharePct,
  });
}

/** Payload `POST /api/ai/event` dari state berjalan. */
export function selectEventRequest(s: GameState): EventRequest {
  return {
    round: s.round,
    day: s.day,
    cash: s.cash,
    reputation: s.reputation,
    teamMorale: s.teamMorale,
    highestPriceIngredient: findHighestPriceIngredient(s.marketPrices),
    highestWasteDish: findHighestWasteDish(s.roundHistory[s.roundHistory.length - 1]),
    pastEventThemes: s.pastEventThemes.slice(-10),
    employees: s.employees.map(({ id, name, role, mato }) => ({ id, name, role, mato })),
  };
}

/** Payload `POST /api/ai/evaluate` (Hari ke-100 atau saat Game Over). */
export function selectEvaluateRequest(s: GameState): EvaluateRequest {
  const settlement = s.settlement ?? computeSettlement(s);
  return {
    mode: s.mode,
    isGameOver: s.gameOverReason !== null,
    gameOverReason: s.gameOverReason,
    finalDay: s.day,
    settlementSummary: {
      grossProfit: settlement.grossProfit,
      zakatAmount: settlement.zakatAmount,
      netProfit: settlement.netProfit,
      valuePerMato: settlement.valuePerMato,
    },
    teamMorale: s.teamMorale,
    totalFoodWastePortions: s.totalFoodWastePortions,
    katoCorrectCount: s.katoCorrectCount,
    katoTotalCount: s.katoTotalCount,
    unlockedLoreCount: s.unlockedLoreIds.length,
    decisionLog: s.decisionLog.slice(-30),
  };
}

// ---------------------------------------------------------------------------
// Store
// ---------------------------------------------------------------------------
export type MorningPlanResult =
  | { ok: true; dailyIngredientCost: number }
  | { ok: false; error: string };

export interface GameActions {
  startNewGame: (mode: GameMode) => void;
  submitMorningPlan: (portions: Record<DishId, number>) => MorningPlanResult;
  /** `summary` opsional untuk log keputusan, mis. "Melayani Datuak dengan Kato Mandaki". */
  applyDialogueOutcome: (result: DialogueResponse, summary?: string) => void;
  finishNoonPhase: () => RoundSummary | null;
  setCurrentEvent: (event: EventResponse | null) => void;
  applyEveningChoice: (choice: EventChoice) => void;
  setOwnerSharePct: (pct: number) => void;
  setEvaluation: (evaluation: EvaluateResponse | null) => void;
  unlockLore: (loreId: LoreId) => void;
  /** `true` bila save valid berhasil dipulihkan. Tidak pernah melempar error. */
  hydrateFromStorage: () => boolean;
  resetGame: () => void;
}

export type GameStore = GameState &
  GameActions & {
    /** Laba bersih tertinggi lokal dari permainan yang selesai sampai Hari ke-100. */
    bestNetProfit: number | null;
  };

export const useGameStore = create<GameStore>()((set, get) => {
  /** Menerapkan perubahan state lalu auto-save. */
  const commit = (next: Partial<GameState>) => {
    set(next);
    saveGame(get());
  };

  /** Akhiri permainan (kalah dini) dengan Tutup Buku sementara. */
  const toGameOver = (s: GameState, reason: NonNullable<GameState['gameOverReason']>): Partial<GameState> => ({
    ...s,
    phase: 'gameover',
    gameOverReason: reason,
    currentEvent: null,
    settlement: computeSettlement(s),
  });

  return {
    ...createTitleState(),
    bestNetProfit: null,

    startNewGame: (mode) => {
      commit(createInitialGameState(mode));
    },

    submitMorningPlan: (portions) => {
      const s = get();
      if (s.phase !== 'morning') {
        return { ok: false, error: 'Rencana masak hanya bisa diatur di Fase Pagi.' };
      }
      const check = validateDailyPlan(portions, s.marketPrices, s.cash);
      if (!check.valid) {
        return { ok: false, error: check.error ?? 'Rencana masak tidak valid.' };
      }
      commit({
        dailyPlan: { ...portions },
        phase: 'noon',
        decisionLog: [
          ...s.decisionLog,
          logEntry(
            s,
            'morning',
            `Rencana masak harian: ${describePlan(portions)} (bahan ${formatRp(check.dailyIngredientCost)}/hari)`,
          ),
        ],
      });
      return { ok: true, dailyIngredientCost: check.dailyIngredientCost };
    },

    applyDialogueOutcome: (result, summary) => {
      const s = get();
      if (s.phase !== 'noon') return;
      const next = applyDialogueResult(s, result);
      commit({
        ...next,
        decisionLog: [
          ...s.decisionLog,
          logEntry(s, 'noon', summary ?? `Dialog pelanggan: tutur ${result.katoGrade.replace('_', ' ')}`),
        ],
      });
    },

    finishNoonPhase: () => {
      const s = get();
      if (s.phase !== 'noon') return null;
      const daysInRound = getDaysInRound(s.mode, s.round);
      const summary = simulateRollingRound({
        portions: s.dailyPlan,
        prices: s.marketPrices,
        daysInRound,
        reputation: s.reputation,
        teamMorale: s.teamMorale,
        crowdMultiplier: s.crowdMultiplier,
        startingCash: s.cash,
      });
      const next: GameState = {
        ...s,
        cash: summary.endingCash,
        day: s.day + daysInRound,
        totalSalesRevenue: s.totalSalesRevenue + summary.totalSalesRevenue,
        totalIngredientCost: s.totalIngredientCost + summary.totalIngredientCost,
        totalFixedOpsCost: s.totalFixedOpsCost + summary.totalFixedOpsCost,
        totalFoodWastePortions: s.totalFoodWastePortions + summary.foodWastePortions,
        roundHistory: [...s.roundHistory, summary],
        phase: 'evening',
      };
      const reason = checkGameOver(next);
      commit(reason ? toGameOver(next, reason) : next);
      return summary;
    },

    setCurrentEvent: (event) => {
      if (get().phase !== 'evening') return;
      commit({ currentEvent: event });
    },

    applyEveningChoice: (choice) => {
      const s = get();
      if (s.phase !== 'evening') return;
      const title = s.currentEvent?.title ?? 'Event Sore';
      const applied = applyEventChoice(s, choice.effects);
      const next: GameState = {
        ...applied,
        decisionLog: [...s.decisionLog, logEntry(s, 'evening', `${title}: ${choice.label}`)],
        pastEventThemes: [...s.pastEventThemes, title],
        currentEvent: null,
      };

      const reason = checkGameOver(next);
      if (reason) {
        commit(toGameOver(next, reason));
        return;
      }

      if (next.round >= next.totalRounds) {
        const settlement = computeSettlement(next);
        commit({ ...next, phase: 'settlement', settlement });
        const best = get().bestNetProfit;
        if (best === null || settlement.netProfit > best) {
          writeBestScore(settlement.netProfit);
          set({ bestNetProfit: settlement.netProfit });
        }
        return;
      }

      const round = next.round + 1;
      commit({
        ...next,
        round,
        phase: 'morning',
        marketPrices: generateMarketPrices(round, Math.random),
        crowdMultiplier: generateCrowdMultiplier(Math.random),
      });
    },

    setOwnerSharePct: (pct) => {
      const s = get();
      const ownerSharePct = Number.isFinite(pct) ? Math.min(100, Math.max(0, Math.round(pct))) : s.ownerSharePct;
      const next = { ...s, ownerSharePct };
      commit({ ownerSharePct, settlement: s.settlement ? computeSettlement(next) : null });
    },

    setEvaluation: (evaluation) => {
      commit({ evaluation });
    },

    unlockLore: (loreId) => {
      const s = get();
      if (s.unlockedLoreIds.includes(loreId)) return;
      commit({ unlockedLoreIds: [...s.unlockedLoreIds, loreId] });
    },

    hydrateFromStorage: () => {
      const bestNetProfit = readBestScore();
      try {
        const saved = readSave();
        if (saved) {
          set({ ...saved, bestNetProfit });
          return true;
        }
      } catch {
        // JSON rusak → jatuh ke pemulihan di bawah.
      }
      clearSave();
      set({ ...createTitleState(), bestNetProfit });
      return false;
    },

    resetGame: () => {
      clearSave();
      set({ ...createTitleState(), bestNetProfit: readBestScore() });
    },
  };
});
