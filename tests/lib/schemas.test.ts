import { describe, it, expect, expectTypeOf } from 'vitest';
import { z } from 'zod';
import lore from '../../data/minang-lore.json';
import scenarios from '../../data/scenarios.json';
import {
  STARTING_CASH,
  STARTING_REPUTATION,
  STARTING_MORALE,
  DAILY_FIXED_OPS,
  ZAKAT_RATE,
  TOTAL_DAYS,
  DEFAULT_OWNER_SHARE_PCT,
  INGREDIENTS,
  INGREDIENT_IDS,
  DISHES,
  DISH_IDS,
  INITIAL_EMPLOYEES,
  MODE_CONFIG,
  KATO_BY_ARCHETYPE,
  LORE_IDS,
  EVENT_EFFECT_BOUNDS,
  DIALOGUE_BOUNDS,
  REPUTATION_TRAFFIC_BOUNDS,
  REPUTATION_TIER_BOUNDS,
  REPUTATION_TRAFFIC_LEVELS,
} from '@/lib/constants';
import {
  clampEventEffects,
  dialogueOpeningRequestSchema,
  dialogueOpeningResponseSchema,
  reputationAssessmentSchema,
  dialogueResponseSchema,
  eventResponseSchema,
  evaluateResponseSchema,
  dialogueRequestSchema,
  eventRequestSchema,
  evaluateRequestSchema,
} from '@/lib/schemas';
import type {
  DialogueOpeningRequest,
  DialogueOpeningResponse,
  DialogueRequest,
  DialogueResponse,
  EventRequest,
  EventResponse,
  EvaluateRequest,
  EvaluateResponse,
  EventChoiceEffects,
  IngredientId,
} from '@/lib/types';

// ---------------------------------------------------------------------------
// Fixtures persis dari docs/API_CONTRACT.md
// ---------------------------------------------------------------------------
const dialogueRequestExample = {
  round: 1,
  day: 33,
  customerArchetype: 'datuak',
  dishId: 'rendang',
  scenarioId: 'scn-datuak-rendang',
  openingLine:
    'Salamaik siang, Nak. Harum bana randang di lapau ko. Kalau anak mudo tahu, apo makna ampek unsur bahan randang dalam adat kito?',
  expectedKatoStyle: 'mandaki',
  targetLoreId: 'lore-rendang',
  playerMessage:
    'Salamaik siang Datuak, rendang dimasak lamo jo santan karambia sampai kariang jadi awet untuak bekal marantau.',
  chosenKatoStyle: 'mandaki',
  unlockedLoreIds: [],
};

const dialogueResponseExample = {
  isFallback: false,
  npcReply: 'Elok bana tutur anak mudo ko, santan jo rempah memang jadi kuncinyo...',
  katoGrade: 'tepat',
  culturalScore: 92,
  mood: 'happy',
  reputationDelta: 10,
  bonusTipRp: 100000,
  learningNote:
    'Kato Mandaki digunakan saat berbicara kepada orang yang lebih tua/dituakan seperti Datuak.',
  unlockLoreId: 'lore-rendang',
};

const employeesExample = [
  { id: 'beni', name: 'Uda Beni', role: 'Koki Kepala', mato: 6 },
  { id: 'sari', name: 'Uni Sari', role: 'Kasir Kepala', mato: 5 },
  { id: 'rian', name: 'Ajo Rian', role: 'Palung', mato: 3 },
  { id: 'budi', name: 'Budi', role: 'Pencuci Piring', mato: 2 },
];

const eventRequestExample = {
  round: 1,
  day: 33,
  cash: 18500000,
  reputation: 60,
  teamMorale: 75,
  highestPriceIngredient: 'cabai',
  highestWasteDish: 'kakap',
  pastEventThemes: [],
  employees: employeesExample,
};

const makeChoice = (id: string, effects: Record<string, unknown> = {}) => ({
  id,
  label: `Pilihan ${id}`,
  katoHint: 'Kato Manurun — lembut & mendukung',
  effects: { cashDelta: 0, reputationDelta: 0, moraleDelta: 0, ...effects },
  outcomeText: 'Suasana lapau kembali tenang.',
});

const eventResponseExample = {
  isFallback: false,
  title: 'Ajo Rian Minta Panjar Kuliah Adik',
  narrative: 'Setelah layanan siang ramai, Ajo Rian menghampiri dengan sungkan...',
  culturalContext:
    'Dalam Sistem Mato, karyawan boleh mengambil panjar yang dipotong di hari ke-100.',
  category: 'karyawan',
  choices: [
    makeChoice('opt-1', {
      cashDelta: 0,
      reputationDelta: 3,
      moraleDelta: 10,
      panjarEmployeeId: 'rian',
      panjarAmount: 500000,
      panjarReason: 'Biaya kuliah adik di kampung',
      unlockLoreId: 'lore-panjar-rantau',
    }),
    makeChoice('opt-2', { moraleDelta: -8 }),
    makeChoice('opt-3', { cashDelta: -150000, moraleDelta: 4 }),
  ],
};

const evaluateRequestExample = {
  mode: 'demo',
  isGameOver: false,
  gameOverReason: null,
  finalDay: 100,
  settlementSummary: {
    grossProfit: 61538462,
    zakatAmount: 1538462,
    netProfit: 60000000,
    valuePerMato: 1875000,
  },
  teamMorale: 82,
  totalFoodWastePortions: 45,
  katoCorrectCount: 4,
  katoTotalCount: 5,
  unlockedLoreCount: 8,
  decisionLog: [
    {
      round: 1,
      day: 33,
      phase: 'evening',
      summary: 'Memberi panjar Ajo Rian Rp 500.000 secara transparan',
    },
  ],
};

const evaluateResponseExample = {
  isFallback: false,
  titleRank: 'Saudagar Tangguh',
  mamakSpeech: 'Alhamdulillah, kongsi 100 hari berjalan rukun dan jujur...',
  strengths: [
    'Tata krama Kato Nan Ampek sangat baik',
    'Transparansi panjar menjaga moral tim',
  ],
  improvements: [
    'Kurangi porsi Gulai Kakap saat hari hujan untuk menekan sisa lauk',
    'Kumpulkan 4 kartu Tambo tersisa',
  ],
  petatahPetitih: {
    minang: 'Dima bumi dipijak, di sinan langik dijunjuang.',
    arti: 'Di mana pun kita merantau, junjung tinggi adat dan kearifan setempat.',
  },
};

// ---------------------------------------------------------------------------
// Plan Task 4 — Assertion #1: clampEventEffects
// ---------------------------------------------------------------------------
describe('clampEventEffects', () => {
  it('clamps cashDelta to [-2_000_000, 2_000_000]', () => {
    expect(clampEventEffects({ cashDelta: 999_999_999 }).cashDelta).toBe(2_000_000);
    expect(clampEventEffects({ cashDelta: -999_999_999 }).cashDelta).toBe(-2_000_000);
    expect(clampEventEffects({ cashDelta: 750_000 }).cashDelta).toBe(750_000);
    expect(EVENT_EFFECT_BOUNDS.cashDelta).toEqual({ min: -2_000_000, max: 2_000_000 });
  });

  it('clamps reputationDelta and moraleDelta to [-15, 15]', () => {
    const high = clampEventEffects({ reputationDelta: 80, moraleDelta: 99 });
    expect(high.reputationDelta).toBe(15);
    expect(high.moraleDelta).toBe(15);

    const low = clampEventEffects({ reputationDelta: -80, moraleDelta: -99 });
    expect(low.reputationDelta).toBe(-15);
    expect(low.moraleDelta).toBe(-15);
  });

  it('clamps panjarAmount to [0, 1_000_000] when a valid employee is named', () => {
    const over = clampEventEffects({ panjarEmployeeId: 'rian', panjarAmount: 5_000_000 });
    expect(over.panjarAmount).toBe(1_000_000);
    expect(over.panjarEmployeeId).toBe('rian');

    const exact = clampEventEffects({ panjarEmployeeId: 'beni', panjarAmount: 500_000 });
    expect(exact.panjarAmount).toBe(500_000);
    expect(exact.panjarEmployeeId).toBe('beni');
  });

  it('normalizes panjar to { amount: 0, employee: null } when employee is missing/invalid or amount <= 0', () => {
    for (const raw of [
      { panjarAmount: 500_000 },
      { panjarEmployeeId: null, panjarAmount: 500_000 },
      { panjarEmployeeId: '', panjarAmount: 500_000 },
      { panjarEmployeeId: 'datuak', panjarAmount: 500_000 },
      { panjarEmployeeId: 'rian', panjarAmount: 0 },
      { panjarEmployeeId: 'rian', panjarAmount: -300_000 },
    ]) {
      const result = clampEventEffects(raw);
      expect(result.panjarAmount).toBe(0);
      expect(result.panjarEmployeeId).toBeNull();
      expect(result.panjarReason).toBeNull();
    }
  });

  it('fills missing deltas with 0, rounds to integers, and never returns -0 or NaN', () => {
    const result = clampEventEffects({});
    expect(result).toEqual({
      cashDelta: 0,
      reputationDelta: 0,
      moraleDelta: 0,
      panjarEmployeeId: null,
      panjarAmount: 0,
      panjarReason: null,
      unlockLoreId: null,
    });

    const rounded = clampEventEffects({ cashDelta: 1234.6, reputationDelta: -0.4, moraleDelta: Number.NaN });
    expect(rounded.cashDelta).toBe(1235);
    expect(Object.is(rounded.reputationDelta, 0)).toBe(true);
    expect(rounded.moraleDelta).toBe(0);
  });

  it('keeps only valid lore IDs for unlockLoreId', () => {
    expect(clampEventEffects({ unlockLoreId: 'lore-panjar-rantau' }).unlockLoreId).toBe(
      'lore-panjar-rantau',
    );
    expect(clampEventEffects({ unlockLoreId: 'lore-ngarang' }).unlockLoreId).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Plan Task 4 — Assertion #2: dialogueResponseSchema
// ---------------------------------------------------------------------------
describe('dialogueResponseSchema', () => {
  it('accepts the API contract example unchanged', () => {
    expect(dialogueResponseSchema.parse(dialogueResponseExample)).toEqual(dialogueResponseExample);
  });

  it('rejects an unknown katoGrade and unknown mood', () => {
    expect(
      dialogueResponseSchema.safeParse({ ...dialogueResponseExample, katoGrade: 'sempurna' }).success,
    ).toBe(false);
    expect(
      dialogueResponseSchema.safeParse({ ...dialogueResponseExample, mood: 'angry' }).success,
    ).toBe(false);
  });

  it('clamps reputationDelta to [-10, 15]', () => {
    expect(
      dialogueResponseSchema.parse({ ...dialogueResponseExample, reputationDelta: 99 }).reputationDelta,
    ).toBe(15);
    expect(
      dialogueResponseSchema.parse({ ...dialogueResponseExample, reputationDelta: -50 }).reputationDelta,
    ).toBe(-10);
    expect(DIALOGUE_BOUNDS.reputationDelta).toEqual({ min: -10, max: 15 });
  });

  it('clamps bonusTipRp to [0, 150_000] and culturalScore to [0, 100]', () => {
    const high = dialogueResponseSchema.parse({
      ...dialogueResponseExample,
      bonusTipRp: 999_999_999,
      culturalScore: 250,
    });
    expect(high.bonusTipRp).toBe(150_000);
    expect(high.culturalScore).toBe(100);

    const low = dialogueResponseSchema.parse({
      ...dialogueResponseExample,
      bonusTipRp: -5_000,
      culturalScore: -3,
    });
    expect(low.bonusTipRp).toBe(0);
    expect(low.culturalScore).toBe(0);
  });

  it('rejects non-numeric / non-finite deltas and empty npcReply', () => {
    expect(
      dialogueResponseSchema.safeParse({ ...dialogueResponseExample, reputationDelta: '10' }).success,
    ).toBe(false);
    expect(
      dialogueResponseSchema.safeParse({ ...dialogueResponseExample, bonusTipRp: Infinity }).success,
    ).toBe(false);
    expect(
      dialogueResponseSchema.safeParse({ ...dialogueResponseExample, npcReply: '   ' }).success,
    ).toBe(false);
  });

  it('turns an unknown or missing unlockLoreId into null', () => {
    expect(
      dialogueResponseSchema.parse({ ...dialogueResponseExample, unlockLoreId: 'lore-palsu' }).unlockLoreId,
    ).toBeNull();
    const withoutLore: Record<string, unknown> = { ...dialogueResponseExample };
    delete withoutLore.unlockLoreId;
    expect(dialogueResponseSchema.parse(withoutLore).unlockLoreId).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// eventResponseSchema & evaluateResponseSchema
// ---------------------------------------------------------------------------
describe('eventResponseSchema', () => {
  it('accepts the API contract example and normalizes optional panjar fields', () => {
    const parsed = eventResponseSchema.parse(eventResponseExample);
    expect(parsed.choices).toHaveLength(3);
    expect(parsed.choices[0].effects).toEqual({
      cashDelta: 0,
      reputationDelta: 3,
      moraleDelta: 10,
      panjarEmployeeId: 'rian',
      panjarAmount: 500000,
      panjarReason: 'Biaya kuliah adik di kampung',
      unlockLoreId: 'lore-panjar-rantau',
    });
    expect(parsed.choices[1].effects.panjarAmount).toBe(0);
    expect(parsed.choices[1].effects.panjarEmployeeId).toBeNull();
  });

  it('clamps out-of-bounds AI deltas (Review Focus #3: cashDelta 999_999_999)', () => {
    const parsed = eventResponseSchema.parse({
      ...eventResponseExample,
      choices: [
        makeChoice('opt-1', { cashDelta: 999_999_999, reputationDelta: 40, moraleDelta: -40 }),
        makeChoice('opt-2', { panjarEmployeeId: 'sari', panjarAmount: 9_000_000 }),
        makeChoice('opt-3', { panjarEmployeeId: 'hantu', panjarAmount: 200_000 }),
      ],
    });
    expect(parsed.choices[0].effects.cashDelta).toBe(2_000_000);
    expect(parsed.choices[0].effects.reputationDelta).toBe(15);
    expect(parsed.choices[0].effects.moraleDelta).toBe(-15);
    expect(parsed.choices[1].effects.panjarAmount).toBe(1_000_000);
    expect(parsed.choices[2].effects.panjarAmount).toBe(0);
    expect(parsed.choices[2].effects.panjarEmployeeId).toBeNull();
  });

  it('requires at least 3 choices and keeps exactly the first 3', () => {
    expect(
      eventResponseSchema.safeParse({
        ...eventResponseExample,
        choices: eventResponseExample.choices.slice(0, 2),
      }).success,
    ).toBe(false);

    const parsed = eventResponseSchema.parse({
      ...eventResponseExample,
      choices: [...eventResponseExample.choices, makeChoice('opt-4')],
    });
    expect(parsed.choices.map((c) => c.id)).toEqual(['opt-1', 'opt-2', 'opt-3']);
  });

  it('rejects an unknown category', () => {
    expect(
      eventResponseSchema.safeParse({ ...eventResponseExample, category: 'politik' }).success,
    ).toBe(false);
  });
});

describe('evaluateResponseSchema', () => {
  it('accepts the API contract example unchanged', () => {
    expect(evaluateResponseSchema.parse(evaluateResponseExample)).toEqual(evaluateResponseExample);
  });

  it('requires >= 2 strengths and >= 2 improvements, trimming to 3 and 2', () => {
    expect(
      evaluateResponseSchema.safeParse({ ...evaluateResponseExample, strengths: ['Satu saja'] }).success,
    ).toBe(false);
    expect(
      evaluateResponseSchema.safeParse({ ...evaluateResponseExample, improvements: ['Satu saja'] })
        .success,
    ).toBe(false);

    const parsed = evaluateResponseSchema.parse({
      ...evaluateResponseExample,
      strengths: ['A1', 'A2', 'A3', 'A4'],
      improvements: ['B1', 'B2', 'B3'],
    });
    expect(parsed.strengths).toEqual(['A1', 'A2', 'A3']);
    expect(parsed.improvements).toEqual(['B1', 'B2']);
  });

  it('requires a petatahPetitih with minang and arti', () => {
    expect(
      evaluateResponseSchema.safeParse({
        ...evaluateResponseExample,
        petatahPetitih: { minang: 'Alam takambang jadi guru.' },
      }).success,
    ).toBe(false);
  });
});

describe('response schemas are usable as Gemini responseJsonSchema', () => {
  it('converts to JSON Schema (io: input) without throwing', () => {
    for (const schema of [
      dialogueResponseSchema,
      dialogueOpeningResponseSchema,
      eventResponseSchema,
      evaluateResponseSchema,
    ]) {
      const json = z.toJSONSchema(schema, { io: 'input' });
      expect(json.type).toBe('object');
    }
  });
});

describe('dialogueOpening schemas', () => {
  const openingReqExample = {
    round: 1,
    day: 0,
    cash: 15_000_000,
    reputation: 50,
    teamMorale: 75,
    crowdMultiplier: 1.15,
    highestPriceIngredient: 'cabai',
    highestWasteDish: null,
    unlockedLoreIds: [],
    pastOpeningTopics: ['datuak-rendang-dasar'],
    customers: [
      {
        customerId: 'r1-sp-1-scn-datuak-rendang',
        archetype: 'datuak',
        expectedKatoStyle: 'mandaki',
        dishId: 'rendang',
        targetLoreId: 'lore-rendang',
        fallbackScenarioId: 'scn-datuak-rendang',
      },
    ],
  };

  it('parses valid dialogue opening request and response, trims quickReplies to 3, and clamps reputationAssessment', () => {
    expect(dialogueOpeningRequestSchema.parse(openingReqExample)).toEqual(openingReqExample);

    const parsedWithDecisions = dialogueOpeningRequestSchema.parse({
      ...openingReqExample,
      recentDecisions: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'],
    });
    expect(parsedWithDecisions.recentDecisions).toEqual(['C', 'D', 'E', 'F', 'G', 'H']);

    const parsed = dialogueOpeningResponseSchema.parse({
      isFallback: false,
      reputationAssessment: {
        trafficLevel: 'ramai',
        demandImpactPct: 99,
        regularCustomerCount: 25,
        wordOfMouth: 'Namo lapau ko harum bana di pasa!',
        reason: 'Reputasi tinggi menarik banyak pelanggan.',
      },
      openings: [
        {
          customerId: 'r1-sp-1-scn-datuak-rendang',
          openingLine: 'Salamaik siang, Nak. Cabai sadang maha kini, baa caronyo manjago raso randang?',
          contextHint: 'Sapa Datuak dengan Kato Mandaki.',
          quickReplies: ['Opsi 1', 'Opsi 2', 'Opsi 3', 'Opsi 4'],
          topicTag: 'datuak-cabai-mahal-rendang',
        },
      ],
    });
    expect(parsed.openings[0].quickReplies).toEqual(['Opsi 1', 'Opsi 2', 'Opsi 3']);
    expect(parsed.reputationAssessment.demandImpactPct).toBe(
      REPUTATION_TRAFFIC_BOUNDS.demandImpactPct.max,
    );
    expect(parsed.reputationAssessment.regularCustomerCount).toBe(
      REPUTATION_TRAFFIC_BOUNDS.regularCustomerCount.max,
    );

    const lowClamped = reputationAssessmentSchema.parse({
      trafficLevel: 'sepi',
      demandImpactPct: -120,
      regularCustomerCount: -5,
      wordOfMouth: 'Lapau langang bana hari ko.',
      reason: 'Reputasi turun membuat pelanggan enggan mampir.',
    });
    expect(lowClamped.demandImpactPct).toBe(REPUTATION_TRAFFIC_BOUNDS.demandImpactPct.min);
    expect(lowClamped.regularCustomerCount).toBe(REPUTATION_TRAFFIC_BOUNDS.regularCustomerCount.min);
    expect(REPUTATION_TRAFFIC_LEVELS).toEqual(['sepi', 'normal', 'ramai']);
    expect(REPUTATION_TIER_BOUNDS.sepi.regularCustomerCount.max).toBeLessThan(
      REPUTATION_TIER_BOUNDS.normal.regularCustomerCount.min,
    );
    expect(REPUTATION_TIER_BOUNDS.normal.regularCustomerCount.max).toBeLessThan(
      REPUTATION_TIER_BOUNDS.ramai.regularCustomerCount.min,
    );
  });

  it('rejects empty customers array, fewer than 3 quickReplies, or invalid reputationAssessment trafficLevel', () => {
    expect(
      dialogueOpeningRequestSchema.safeParse({ ...openingReqExample, customers: [] }).success,
    ).toBe(false);
    expect(
      dialogueOpeningResponseSchema.safeParse({
        isFallback: false,
        reputationAssessment: {
          trafficLevel: 'normal',
          demandImpactPct: 0,
          regularCustomerCount: 3,
          wordOfMouth: 'Wajar',
          reason: 'Normal',
        },
        openings: [
          {
            customerId: 'c1',
            openingLine: 'Halo',
            contextHint: 'Hint',
            quickReplies: ['Satu', 'Dua'],
            topicTag: 'tag',
          },
        ],
      }).success,
    ).toBe(false);
    expect(
      reputationAssessmentSchema.safeParse({
        trafficLevel: 'membludak',
        demandImpactPct: 10,
        regularCustomerCount: 5,
        wordOfMouth: 'Rami',
        reason: 'Bagus',
      }).success,
    ).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Request schemas (validasi input Route Handler)
// ---------------------------------------------------------------------------
describe('request schemas', () => {
  it('accept the API contract request examples', () => {
    expect(dialogueRequestSchema.parse(dialogueRequestExample)).toEqual(dialogueRequestExample);
    expect(eventRequestSchema.parse(eventRequestExample)).toEqual(eventRequestExample);
    expect(evaluateRequestSchema.parse(evaluateRequestExample)).toEqual(evaluateRequestExample);
  });

  it('rejects an empty playerMessage and unknown archetype / kato style', () => {
    expect(
      dialogueRequestSchema.safeParse({ ...dialogueRequestExample, playerMessage: '  ' }).success,
    ).toBe(false);
    expect(
      dialogueRequestSchema.safeParse({ ...dialogueRequestExample, customerArchetype: 'turis' }).success,
    ).toBe(false);
    expect(
      dialogueRequestSchema.safeParse({ ...dialogueRequestExample, chosenKatoStyle: 'mandi' }).success,
    ).toBe(false);
  });

  it('accepts a game-over evaluate request and a round without waste dish', () => {
    expect(
      evaluateRequestSchema.safeParse({
        ...evaluateRequestExample,
        isGameOver: true,
        gameOverReason: 'morale',
        finalDay: 67,
      }).success,
    ).toBe(true);
    expect(
      eventRequestSchema.safeParse({ ...eventRequestExample, highestWasteDish: null }).success,
    ).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Plan Task 4 — Assertion #3 + konstanta master
// ---------------------------------------------------------------------------
describe('master constants', () => {
  it('INITIAL_EMPLOYEES has 4 people totalling exactly 16.0 mato (6 + 5 + 3 + 2)', () => {
    expect(INITIAL_EMPLOYEES).toHaveLength(4);
    expect(INITIAL_EMPLOYEES.map((e) => [e.id, e.mato])).toEqual([
      ['beni', 6],
      ['sari', 5],
      ['rian', 3],
      ['budi', 2],
    ]);
    expect(INITIAL_EMPLOYEES.reduce((sum, e) => sum + e.mato, 0)).toBe(16);
    for (const e of INITIAL_EMPLOYEES) {
      expect(e.panjarHistory).toEqual([]);
    }
  });

  it('locks starting conditions and accounting rates from SPEC 5.4', () => {
    expect(STARTING_CASH).toBe(15_000_000);
    expect(STARTING_REPUTATION).toBe(50);
    expect(STARTING_MORALE).toBe(75);
    expect(DAILY_FIXED_OPS).toBe(220_000);
    expect(ZAKAT_RATE).toBe(0.025);
    expect(TOTAL_DAYS).toBe(100);
    expect(DEFAULT_OWNER_SHARE_PCT).toBe(50);
  });

  it('MODE_CONFIG: full = 10 rounds x 10 days, demo = [33, 33, 34] — both exactly 100 days', () => {
    expect(MODE_CONFIG.full.totalRounds).toBe(10);
    expect(MODE_CONFIG.full.daysPerRound).toEqual(Array(10).fill(10));
    expect(MODE_CONFIG.demo.totalRounds).toBe(3);
    expect(MODE_CONFIG.demo.daysPerRound).toEqual([33, 33, 34]);
    for (const mode of ['full', 'demo'] as const) {
      const cfg = MODE_CONFIG[mode];
      expect(cfg.daysPerRound).toHaveLength(cfg.totalRounds);
      expect(cfg.daysPerRound.reduce((a, b) => a + b, 0)).toBe(TOTAL_DAYS);
    }
  });

  it('maps Kato Nan Ampek 1-to-1 to customer archetypes', () => {
    expect(KATO_BY_ARCHETYPE).toEqual({
      datuak: 'mandaki',
      mahasiswa: 'mandata',
      adik_pelajar: 'manurun',
      sumando: 'malereang',
    });
    expect(new Set(Object.values(KATO_BY_ARCHETYPE)).size).toBe(4);
  });

  it('LORE_IDS matches data/minang-lore.json and covers every scenario targetLoreId', () => {
    expect([...LORE_IDS].sort()).toEqual(lore.map((l) => l.id).sort());
    const loreSet = new Set<string>(LORE_IDS);
    for (const s of scenarios) {
      expect(loreSet.has(s.targetLoreId)).toBe(true);
      expect(KATO_BY_ARCHETYPE[s.archetype as keyof typeof KATO_BY_ARCHETYPE]).toBe(
        s.expectedKatoStyle,
      );
    }
  });

  it('INGREDIENTS price ranges follow SPEC 5.4', () => {
    expect(INGREDIENT_IDS).toEqual(['cabai', 'daging', 'kelapa', 'ayam_ikan']);
    expect([INGREDIENTS.cabai.minPrice, INGREDIENTS.cabai.maxPrice]).toEqual([40_000, 85_000]);
    expect([INGREDIENTS.daging.minPrice, INGREDIENTS.daging.maxPrice]).toEqual([125_000, 160_000]);
    expect([INGREDIENTS.kelapa.minPrice, INGREDIENTS.kelapa.maxPrice]).toEqual([8_000, 16_000]);
    expect([INGREDIENTS.ayam_ikan.minPrice, INGREDIENTS.ayam_ikan.maxPrice]).toEqual([32_000, 55_000]);
    for (const id of INGREDIENT_IDS) {
      const ing = INGREDIENTS[id];
      expect(ing.id).toBe(id);
      expect(ing.basePrice).toBeGreaterThanOrEqual(ing.minPrice);
      expect(ing.basePrice).toBeLessThanOrEqual(ing.maxPrice);
    }
  });

  it('DISHES prices follow SPEC 5.4 and stay profitable even at peak ingredient prices', () => {
    expect(DISH_IDS).toEqual(['rendang', 'dendeng', 'tunjang', 'ayam_pop', 'kakap']);
    expect(DISH_IDS.map((id) => DISHES[id].price)).toEqual([24_000, 22_000, 23_000, 20_000, 28_000]);

    const hppAt = (id: (typeof DISH_IDS)[number], pick: 'minPrice' | 'maxPrice') =>
      (Object.entries(DISHES[id].recipe) as [IngredientId, number][]).reduce(
        (sum, [ing, qty]) => sum + qty * INGREDIENTS[ing][pick],
        0,
      );

    for (const id of DISH_IDS) {
      expect(DISHES[id].id).toBe(id);
      expect(DISHES[id].baseDemandPerDay).toBeGreaterThan(0);
      expect(LORE_IDS).toContain(DISHES[id].loreId);
      expect(hppAt(id, 'maxPrice')).toBeLessThan(DISHES[id].price);
    }

    // Dendeng paling sensitif cabai; Ayam Pop aman saat cabai mahal.
    expect(DISHES.dendeng.recipe.cabai ?? 0).toBeGreaterThan(
      Math.max(...DISH_IDS.filter((d) => d !== 'dendeng').map((d) => DISHES[d].recipe.cabai ?? 0)),
    );
    expect(DISHES.ayam_pop.recipe.cabai ?? 0).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// Sinkronisasi tipe types.ts <-> output skema Zod (dicek oleh `tsc --noEmit`)
// ---------------------------------------------------------------------------
describe('types.ts stays in sync with Zod schema outputs', () => {
  it('matches at the type level', () => {
    expectTypeOf<z.output<typeof dialogueResponseSchema>>().toEqualTypeOf<DialogueResponse>();
    expectTypeOf<z.output<typeof dialogueOpeningResponseSchema>>().toEqualTypeOf<DialogueOpeningResponse>();
    expectTypeOf<z.output<typeof eventResponseSchema>>().toEqualTypeOf<EventResponse>();
    expectTypeOf<z.output<typeof evaluateResponseSchema>>().toEqualTypeOf<EvaluateResponse>();
    expectTypeOf<z.output<typeof dialogueRequestSchema>>().toEqualTypeOf<DialogueRequest>();
    expectTypeOf<z.output<typeof dialogueOpeningRequestSchema>>().toEqualTypeOf<DialogueOpeningRequest>();
    expectTypeOf<z.output<typeof eventRequestSchema>>().toEqualTypeOf<EventRequest>();
    expectTypeOf<z.output<typeof evaluateRequestSchema>>().toEqualTypeOf<EvaluateRequest>();
    expectTypeOf(clampEventEffects).returns.toEqualTypeOf<EventChoiceEffects>();
  });
});
