/**
 * Skema Zod v4 bersama — validasi & clamping keluaran AI serta input Route Handler.
 *
 * Prinsip (Anti-Goal #1): AI tidak pernah menentukan uang secara bebas.
 * - Angka dari AI DIBATASI (clamped) ke rentang aman, bukan ditolak, agar demo tidak putus.
 * - Enum / struktur yang salah DITOLAK → Route Handler memakai fallback `isFallback: true`.
 *
 * Untuk Gemini `responseJsonSchema`, gunakan `z.toJSONSchema(schema, { io: 'input' })`
 * (skema berisi transform clamping sehingga hanya sisi input yang bisa direpresentasikan).
 */
import { z } from 'zod';
import {
  CUSTOMER_ARCHETYPES,
  DIALOGUE_BOUNDS,
  DISH_IDS,
  EMPLOYEE_IDS,
  EVENT_CATEGORIES,
  EVENT_EFFECT_BOUNDS,
  GAME_MODES,
  GAME_OVER_REASONS,
  GAME_PHASES,
  INGREDIENT_IDS,
  KATO_GRADES,
  KATO_STYLES,
  LORE_IDS,
  MODE_CONFIG,
  MOOD_TYPES,
  REPUTATION_TRAFFIC_BOUNDS,
  REPUTATION_TRAFFIC_LEVELS,
  STAT_MAX,
  STAT_MIN,
  TOTAL_DAYS,
  TOTAL_LORE_CARDS,
  type NumericBounds,
} from './constants';
import type { EmployeeId, EventChoiceEffects, LoreId } from './types';

// ---------------------------------------------------------------------------
// Helper clamping
// ---------------------------------------------------------------------------
const LORE_ID_SET: ReadonlySet<string> = new Set(LORE_IDS);
const EMPLOYEE_ID_SET: ReadonlySet<string> = new Set(EMPLOYEE_IDS);

export const isLoreId = (value: unknown): value is LoreId =>
  typeof value === 'string' && LORE_ID_SET.has(value);

export const isEmployeeId = (value: unknown): value is EmployeeId =>
  typeof value === 'string' && EMPLOYEE_ID_SET.has(value);

/**
 * Membulatkan ke bilangan bulat lalu membatasi ke `[min, max]`.
 * Nilai bukan angka / NaN / Infinity menjadi `0` (lalu di-clamp). Tidak pernah mengembalikan `-0`.
 */
export function clampNumber(value: unknown, { min, max }: NumericBounds): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : 0;
  const clamped = Math.min(max, Math.max(min, n));
  return clamped === 0 ? 0 : clamped;
}

/** Angka wajib (finite) dari AI yang di-clamp ke rentang aman. */
const clampedInt = (bounds: NumericBounds) =>
  z
    .number()
    .describe(`Bilangan bulat ${bounds.min}..${bounds.max}`)
    .transform((v) => clampNumber(v, bounds));

const nonEmptyText = z.string().trim().min(1);

const loreIdSchema = z.enum(LORE_IDS);

// ---------------------------------------------------------------------------
// clampEventEffects — invarian panjar (docs/API_CONTRACT.md §3.2)
// ---------------------------------------------------------------------------
/** Efek mentah dari AI sebelum dinormalkan. */
export interface RawEventChoiceEffects {
  cashDelta?: number | null;
  reputationDelta?: number | null;
  moraleDelta?: number | null;
  panjarEmployeeId?: string | null;
  panjarAmount?: number | null;
  panjarReason?: string | null;
  unlockLoreId?: string | null;
}

/**
 * Membatasi seluruh delta event dan menormalkan panjar:
 * - `cashDelta` ∈ [-2jt, 2jt] (HANYA non-panjar), `reputationDelta` & `moraleDelta` ∈ [-15, 15].
 * - `panjarAmount` ∈ [0, 1jt]; bila `panjarEmployeeId` kosong/tidak valid atau `panjarAmount <= 0`,
 *   maka `panjarAmount = 0`, `panjarEmployeeId = null`, `panjarReason = null`.
 * - `unlockLoreId` hanya dipertahankan bila termasuk 12 ID kartu Tambo yang valid.
 */
export function clampEventEffects(raw: RawEventChoiceEffects): EventChoiceEffects {
  const amount = clampNumber(raw.panjarAmount, EVENT_EFFECT_BOUNDS.panjarAmount);
  const employeeId = isEmployeeId(raw.panjarEmployeeId) ? raw.panjarEmployeeId : null;
  const hasPanjar = amount > 0 && employeeId !== null;
  const reason = typeof raw.panjarReason === 'string' ? raw.panjarReason.trim() : '';

  return {
    cashDelta: clampNumber(raw.cashDelta, EVENT_EFFECT_BOUNDS.cashDelta),
    reputationDelta: clampNumber(raw.reputationDelta, EVENT_EFFECT_BOUNDS.reputationDelta),
    moraleDelta: clampNumber(raw.moraleDelta, EVENT_EFFECT_BOUNDS.moraleDelta),
    panjarEmployeeId: hasPanjar ? employeeId : null,
    panjarAmount: hasPanjar ? amount : 0,
    panjarReason: hasPanjar && reason.length > 0 ? reason : null,
    unlockLoreId: isLoreId(raw.unlockLoreId) ? raw.unlockLoreId : null,
  };
}

// ---------------------------------------------------------------------------
// POST /api/ai/dialogue
// ---------------------------------------------------------------------------
export const dialogueRequestSchema = z.object({
  round: z.number().int().min(1).max(MODE_CONFIG.full.totalRounds),
  day: z.number().int().min(0).max(TOTAL_DAYS),
  customerArchetype: z.enum(CUSTOMER_ARCHETYPES),
  dishId: z.enum(DISH_IDS),
  scenarioId: z.string().trim().min(1).max(100),
  openingLine: z.string().trim().min(1).max(600),
  expectedKatoStyle: z.enum(KATO_STYLES),
  targetLoreId: loreIdSchema,
  playerMessage: z.string().trim().min(1).max(500),
  chosenKatoStyle: z.enum(KATO_STYLES),
  unlockedLoreIds: z.array(loreIdSchema).max(TOTAL_LORE_CARDS),
});

/**
 * Catatan untuk Route Handler: bila `katoGrade === 'keliru'`, set `unlockLoreId = null`;
 * selain itu default ke `targetLoreId` bila kartu tersebut belum terbuka.
 */
export const dialogueResponseSchema = z.object({
  isFallback: z.boolean(),
  npcReply: nonEmptyText,
  katoGrade: z.enum(KATO_GRADES),
  culturalScore: clampedInt(DIALOGUE_BOUNDS.culturalScore),
  mood: z.enum(MOOD_TYPES),
  reputationDelta: clampedInt(DIALOGUE_BOUNDS.reputationDelta),
  bonusTipRp: clampedInt(DIALOGUE_BOUNDS.bonusTipRp),
  learningNote: nonEmptyText,
  unlockLoreId: loreIdSchema.nullable().catch(null),
});

// ---------------------------------------------------------------------------
// POST /api/ai/dialogue-opening (Batch Prefetch Sapaan Dinamis 4 Karakter)
// ---------------------------------------------------------------------------
const dialogueOpeningCustomerInputSchema = z.object({
  customerId: z.string().trim().min(1).max(100),
  archetype: z.enum(CUSTOMER_ARCHETYPES),
  expectedKatoStyle: z.enum(KATO_STYLES),
  dishId: z.enum(DISH_IDS),
  targetLoreId: loreIdSchema,
  fallbackScenarioId: z.string().trim().min(1).max(100),
});

export const dialogueOpeningRequestSchema = z.object({
  round: z.number().int().min(1).max(MODE_CONFIG.full.totalRounds),
  day: z.number().int().min(0).max(TOTAL_DAYS),
  cash: z.number().int(),
  reputation: z.number().min(STAT_MIN).max(STAT_MAX),
  teamMorale: z.number().min(STAT_MIN).max(STAT_MAX),
  crowdMultiplier: z.number().min(0.5).max(2),
  highestPriceIngredient: z.enum(INGREDIENT_IDS),
  highestWasteDish: z.enum(DISH_IDS).nullable(),
  unlockedLoreIds: z.array(loreIdSchema).max(TOTAL_LORE_CARDS),
  pastOpeningTopics: z
    .array(z.string().trim().min(1).max(120))
    .transform((topics) => topics.slice(-12)),
  recentDecisions: z
    .array(z.string().trim().min(1).max(200))
    .transform((items) => items.slice(-6))
    .optional(),
  customers: z.array(dialogueOpeningCustomerInputSchema).min(1).max(4),
});

export const reputationAssessmentSchema = z.object({
  trafficLevel: z.enum(REPUTATION_TRAFFIC_LEVELS),
  demandImpactPct: clampedInt(REPUTATION_TRAFFIC_BOUNDS.demandImpactPct),
  regularCustomerCount: clampedInt(REPUTATION_TRAFFIC_BOUNDS.regularCustomerCount),
  wordOfMouth: nonEmptyText,
  reason: nonEmptyText,
});

export const generatedDialogueOpeningSchema = z.object({
  customerId: nonEmptyText,
  openingLine: nonEmptyText,
  contextHint: nonEmptyText,
  quickReplies: z
    .array(nonEmptyText)
    .min(3)
    .transform((items): [string, string, string] => [items[0], items[1], items[2]]),
  topicTag: nonEmptyText,
});

export const dialogueOpeningResponseSchema = z.object({
  isFallback: z.boolean(),
  reputationAssessment: reputationAssessmentSchema,
  openings: z.array(generatedDialogueOpeningSchema).min(1),
});

// ---------------------------------------------------------------------------
// POST /api/ai/event
// ---------------------------------------------------------------------------
const employeeSummarySchema = z.object({
  id: z.enum(EMPLOYEE_IDS),
  name: nonEmptyText,
  role: nonEmptyText,
  mato: z.number().min(0),
});

export const eventRequestSchema = z.object({
  round: z.number().int().min(1).max(MODE_CONFIG.full.totalRounds),
  day: z.number().int().min(0).max(TOTAL_DAYS),
  cash: z.number().int(),
  reputation: z.number().min(STAT_MIN).max(STAT_MAX),
  teamMorale: z.number().min(STAT_MIN).max(STAT_MAX),
  highestPriceIngredient: z.enum(INGREDIENT_IDS),
  highestWasteDish: z.enum(DISH_IDS).nullable(),
  /** Hanya 10 tema terakhir yang dikirim ke prompt. */
  pastEventThemes: z
    .array(z.string().trim().min(1).max(120))
    .transform((themes) => themes.slice(-10)),
  employees: z.array(employeeSummarySchema).min(1).max(EMPLOYEE_IDS.length),
});

const eventChoiceEffectsSchema = z
  .object({
    cashDelta: z
      .number()
      .describe(
        `Dampak kas NON-panjar, ${EVENT_EFFECT_BOUNDS.cashDelta.min}..${EVENT_EFFECT_BOUNDS.cashDelta.max}`,
      ),
    reputationDelta: z.number().describe('Bilangan bulat -15..15'),
    moraleDelta: z.number().describe('Bilangan bulat -15..15'),
    panjarEmployeeId: z
      .string()
      .nullish()
      .describe(`Salah satu dari ${EMPLOYEE_IDS.join(', ')} atau null`),
    panjarAmount: z.number().nullish().describe('Uang muka panjar 0..1000000'),
    panjarReason: z.string().nullish(),
    unlockLoreId: z.string().nullish().describe('ID kartu Tambo yang dibuka, atau null'),
  })
  .transform(clampEventEffects);

const eventChoiceSchema = z.object({
  id: nonEmptyText,
  label: nonEmptyText,
  katoHint: z.string().trim(),
  effects: eventChoiceEffectsSchema,
  outcomeText: nonEmptyText,
});

export const eventResponseSchema = z.object({
  isFallback: z.boolean(),
  title: nonEmptyText,
  narrative: nonEmptyText,
  culturalContext: nonEmptyText,
  category: z.enum(EVENT_CATEGORIES),
  /** Minimal 3 opsi dari AI; selalu dipotong menjadi tepat 3. */
  choices: z
    .array(eventChoiceSchema)
    .min(3)
    .transform((choices) => choices.slice(0, 3)),
});

// ---------------------------------------------------------------------------
// POST /api/ai/evaluate
// ---------------------------------------------------------------------------
const decisionLogEntrySchema = z.object({
  round: z.number().int().min(1),
  day: z.number().int().min(0).max(TOTAL_DAYS),
  phase: z.enum(GAME_PHASES),
  summary: z.string().trim().min(1).max(200),
});

export const evaluateRequestSchema = z.object({
  mode: z.enum(GAME_MODES),
  isGameOver: z.boolean(),
  gameOverReason: z.enum(GAME_OVER_REASONS).nullable(),
  finalDay: z.number().int().min(0).max(TOTAL_DAYS),
  settlementSummary: z.object({
    grossProfit: z.number().int(),
    zakatAmount: z.number().int().min(0),
    netProfit: z.number().int(),
    valuePerMato: z.number().int().min(0),
  }),
  teamMorale: z.number().min(STAT_MIN).max(STAT_MAX),
  totalFoodWastePortions: z.number().int().min(0),
  katoCorrectCount: z.number().int().min(0),
  katoTotalCount: z.number().int().min(0),
  unlockedLoreCount: z.number().int().min(0).max(TOTAL_LORE_CARDS),
  /** Hanya 30 keputusan terakhir yang dikirim ke prompt. */
  decisionLog: z.array(decisionLogEntrySchema).transform((log) => log.slice(-30)),
});

export const evaluateResponseSchema = z.object({
  isFallback: z.boolean(),
  titleRank: nonEmptyText,
  mamakSpeech: nonEmptyText,
  strengths: z
    .array(nonEmptyText)
    .min(2)
    .transform((items) => items.slice(0, 3)),
  improvements: z
    .array(nonEmptyText)
    .min(2)
    .transform((items) => items.slice(0, 2)),
  petatahPetitih: z.object({
    minang: nonEmptyText,
    arti: nonEmptyText,
  }),
});
