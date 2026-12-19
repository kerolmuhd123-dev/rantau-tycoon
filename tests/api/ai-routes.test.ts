// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('@/lib/ai/gemini', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/ai/gemini')>()),
  generateStructuredJson: vi.fn(),
}));

import { generateStructuredJson, AiTimeoutError } from '@/lib/ai/gemini';
import { POST as dialoguePOST } from '@/app/api/ai/dialogue/route';
import { POST as eventPOST } from '@/app/api/ai/event/route';
import { POST as evaluatePOST } from '@/app/api/ai/evaluate/route';
import {
  dialogueResponseSchema,
  eventResponseSchema,
  evaluateResponseSchema,
} from '@/lib/schemas';
import { buildDialogueFallback, buildEventFallback, buildEvaluateFallback } from '@/lib/ai/fallbacks';
import type { DialogueRequest, EvaluateRequest, EventRequest } from '@/lib/types';

const mockedGemini = vi.mocked(generateStructuredJson);

const dialogueReq: DialogueRequest = {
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

const eventReq: EventRequest = {
  round: 1,
  day: 33,
  cash: 18_500_000,
  reputation: 60,
  teamMorale: 75,
  highestPriceIngredient: 'cabai',
  highestWasteDish: 'kakap',
  pastEventThemes: [],
  employees: [
    { id: 'beni', name: 'Uda Beni', role: 'Koki Kepala', mato: 6 },
    { id: 'sari', name: 'Uni Sari', role: 'Kasir Kepala', mato: 5 },
    { id: 'rian', name: 'Ajo Rian', role: 'Palung', mato: 3 },
    { id: 'budi', name: 'Budi', role: 'Pencuci Piring', mato: 2 },
  ],
};

const evaluateReq: EvaluateRequest = {
  mode: 'demo',
  isGameOver: false,
  gameOverReason: null,
  finalDay: 100,
  settlementSummary: {
    grossProfit: 61_538_462,
    zakatAmount: 1_538_462,
    netProfit: 60_000_000,
    valuePerMato: 1_875_000,
  },
  teamMorale: 82,
  totalFoodWastePortions: 45,
  katoCorrectCount: 4,
  katoTotalCount: 5,
  unlockedLoreCount: 8,
  decisionLog: [
    { round: 1, day: 33, phase: 'evening', summary: 'Memberi panjar Ajo Rian Rp 500.000 secara transparan' },
  ],
};

const post = (handler: (req: Request) => Promise<Response>, body: unknown, raw = false) =>
  handler(
    new Request('http://localhost/api/ai/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: raw ? (body as string) : JSON.stringify(body),
    }),
  );

const aiChoice = (id: string, effects: Record<string, unknown> = {}) => ({
  id,
  label: `Opsi ${id}`,
  katoHint: 'Kato Mandata',
  effects: { cashDelta: 0, reputationDelta: 0, moraleDelta: 0, ...effects },
  outcomeText: 'Hasilnya baik.',
});

const failures = [
  ['timeout', new AiTimeoutError('Gemini melewati batas 10000 ms')],
  ['429', Object.assign(new Error('Resource exhausted'), { status: 429 })],
  ['broken JSON', new SyntaxError('Unexpected token b in JSON')],
] as const;

beforeEach(() => {
  mockedGemini.mockReset();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('POST /api/ai/dialogue', () => {
  it('test_dialogue_live_success_returns_isFallback_false', async () => {
    mockedGemini.mockResolvedValue({
      npcReply: 'Elok bana tutur anak mudo ko.',
      katoGrade: 'tepat',
      culturalScore: 92,
      mood: 'happy',
      reputationDelta: 10,
      bonusTipRp: 100_000,
      learningNote: 'Kato Mandaki untuk yang dituakan.',
      unlockLoreId: 'lore-rendang',
    });

    const res = await post(dialoguePOST, dialogueReq);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(dialogueResponseSchema.parse(body)).toEqual(body);
    expect(body).toMatchObject({ isFallback: false, katoGrade: 'tepat', unlockLoreId: 'lore-rendang' });

    const opts = mockedGemini.mock.calls[0][0];
    expect(opts.timeoutMs).toBe(10_000);
    expect(opts.systemPrompt).toContain('lore-rendang');
    expect(opts.systemPrompt).toContain('Mandaki');
    expect(opts.userPrompt).toContain(dialogueReq.playerMessage);
  });

  it('clamps out-of-range AI numbers even if the client returns raw values', async () => {
    mockedGemini.mockResolvedValue({
      npcReply: 'Mantap.',
      katoGrade: 'tepat',
      culturalScore: 400,
      mood: 'happy',
      reputationDelta: 80,
      bonusTipRp: 9_999_999,
      learningNote: 'Catatan.',
      unlockLoreId: null,
    });
    const body = await (await post(dialoguePOST, dialogueReq)).json();
    expect(body).toMatchObject({ culturalScore: 100, reputationDelta: 15, bonusTipRp: 150_000 });
    // unlockLoreId kosong → default ke targetLoreId yang belum terbuka.
    expect(body.unlockLoreId).toBe('lore-rendang');
  });

  it('a "keliru" grade unlocks no card, pays no tip, and never raises reputation', async () => {
    mockedGemini.mockResolvedValue({
      npcReply: 'Baa kok baitu caro mangecek ka urang tuo?',
      katoGrade: 'keliru',
      culturalScore: 20,
      mood: 'upset',
      reputationDelta: 5,
      bonusTipRp: 50_000,
      learningNote: 'Gunakan Kato Mandaki kepada Datuak.',
      unlockLoreId: 'lore-rendang',
    });
    const body = await (await post(dialoguePOST, { ...dialogueReq, chosenKatoStyle: 'mandata' })).json();
    expect(body).toMatchObject({ isFallback: false, unlockLoreId: null, bonusTipRp: 0 });
    expect(body.reputationDelta).toBeLessThanOrEqual(0);
  });

  it.each(failures)('test_dialogue_429_or_timeout_falls_back_cleanly (%s)', async (_label, error) => {
    mockedGemini.mockRejectedValue(error);
    const res = await post(dialoguePOST, dialogueReq);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(dialogueResponseSchema.parse(body)).toEqual(body);
    expect(body.isFallback).toBe(true);
    expect(body.katoGrade).toBe('tepat');
    expect(body.unlockLoreId).toBe('lore-rendang');
  });

  it('falls back when the AI output fails validation (unknown katoGrade)', async () => {
    mockedGemini.mockResolvedValue({ npcReply: 'x', katoGrade: 'sempurna' });
    const body = await (await post(dialoguePOST, dialogueReq)).json();
    expect(body.isFallback).toBe(true);
  });

  it('returns 400 for malformed JSON or an invalid request without calling Gemini', async () => {
    expect((await post(dialoguePOST, '{oops', true)).status).toBe(400);
    expect((await post(dialoguePOST, { ...dialogueReq, playerMessage: '' })).status).toBe(400);
    expect(mockedGemini).not.toHaveBeenCalled();
  });
});

describe('POST /api/ai/event', () => {
  it('returns a live event with isFallback false', async () => {
    mockedGemini.mockResolvedValue({
      title: 'Ajo Rian Minta Panjar',
      narrative: 'Ajo Rian menghampiri dengan sungkan.',
      culturalContext: 'Panjar dipotong di hari ke-100.',
      category: 'karyawan',
      choices: [
        aiChoice('opt-1', { panjarEmployeeId: 'rian', panjarAmount: 500_000, panjarReason: 'Kuliah adik' }),
        aiChoice('opt-2'),
        aiChoice('opt-3'),
      ],
    });
    const res = await post(eventPOST, eventReq);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(eventResponseSchema.parse(body)).toEqual(body);
    expect(body.isFallback).toBe(false);
    expect(body.choices[0].effects).toMatchObject({ panjarEmployeeId: 'rian', panjarAmount: 500_000 });
  });

  it('test_event_clamps_out_of_bounds_deltas', async () => {
    mockedGemini.mockResolvedValue({
      title: 'Rezeki Nomplok',
      narrative: 'Ada pesanan besar.',
      culturalContext: 'Rezeki harus dibagi.',
      category: 'pelanggan',
      choices: [
        aiChoice('opt-1', { cashDelta: 999_999_999, reputationDelta: 99, moraleDelta: -99 }),
        aiChoice('opt-2', { panjarEmployeeId: 'sari', panjarAmount: 50_000_000 }),
        aiChoice('opt-3', { panjarEmployeeId: 'hantu', panjarAmount: 300_000 }),
      ],
    });
    const body = await (await post(eventPOST, eventReq)).json();
    expect(body.isFallback).toBe(false);
    expect(body.choices[0].effects.cashDelta).toBeLessThanOrEqual(2_000_000);
    expect(body.choices[0].effects.cashDelta).toBe(2_000_000);
    expect(body.choices[0].effects.reputationDelta).toBe(15);
    expect(body.choices[0].effects.moraleDelta).toBe(-15);
    expect(body.choices[1].effects.panjarAmount).toBe(1_000_000);
    expect(body.choices[2].effects).toMatchObject({ panjarAmount: 0, panjarEmployeeId: null });
  });

  it('makes duplicate AI choice ids unique', async () => {
    mockedGemini.mockResolvedValue({
      title: 'Hujan Lebat',
      narrative: 'Lapau sepi.',
      culturalContext: 'Alam takambang jadi guru.',
      category: 'pasar',
      choices: [aiChoice('a'), aiChoice('a'), aiChoice('a')],
    });
    const body = await (await post(eventPOST, eventReq)).json();
    expect(new Set(body.choices.map((c: { id: string }) => c.id)).size).toBe(3);
  });

  it.each(failures)('falls back cleanly on %s', async (_label, error) => {
    mockedGemini.mockRejectedValue(error);
    const res = await post(eventPOST, eventReq);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(eventResponseSchema.parse(body)).toEqual(body);
    expect(body.isFallback).toBe(true);
    expect(body.choices).toHaveLength(3);
  });

  it('falls back when the AI returns fewer than 3 choices', async () => {
    mockedGemini.mockResolvedValue({
      title: 'X',
      narrative: 'Y',
      culturalContext: 'Z',
      category: 'pasar',
      choices: [aiChoice('opt-1')],
    });
    const body = await (await post(eventPOST, eventReq)).json();
    expect(body.isFallback).toBe(true);
    expect(body.choices).toHaveLength(3);
  });

  it('returns 400 for an invalid request', async () => {
    expect((await post(eventPOST, { ...eventReq, highestPriceIngredient: 'emas' })).status).toBe(400);
  });
});

describe('POST /api/ai/evaluate', () => {
  it('returns a live Mamak report with isFallback false', async () => {
    mockedGemini.mockResolvedValue({
      titleRank: 'Saudagar Tangguh',
      mamakSpeech: 'Alhamdulillah, kongsi berjalan rukun.',
      strengths: ['Tutur baik', 'Panjar transparan'],
      improvements: ['Kurangi sisa kakap', 'Kumpulkan kartu Tambo'],
      petatahPetitih: { minang: 'Dima bumi dipijak, di sinan langik dijunjuang.', arti: 'Junjung adat setempat.' },
    });
    const res = await post(evaluatePOST, evaluateReq);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(evaluateResponseSchema.parse(body)).toEqual(body);
    expect(body.isFallback).toBe(false);
  });

  it.each(failures)('test_evaluate_fallback_returns_valid_mamak_report (%s)', async (_label, error) => {
    mockedGemini.mockRejectedValue(error);
    const res = await post(evaluatePOST, evaluateReq);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(evaluateResponseSchema.parse(body)).toEqual(body);
    expect(body.isFallback).toBe(true);
    expect(body.petatahPetitih.minang.length).toBeGreaterThan(5);
    expect(body.petatahPetitih.arti.length).toBeGreaterThan(5);
  });

  it('returns 400 for an invalid request', async () => {
    expect((await post(evaluatePOST, { ...evaluateReq, mode: 'santai' })).status).toBe(400);
  });
});

describe('contextual fallbacks', () => {
  it('dialogue fallback grades by comparing chosenKatoStyle with expectedKatoStyle', () => {
    const right = buildDialogueFallback(dialogueReq);
    expect(right).toMatchObject({ isFallback: true, katoGrade: 'tepat', mood: 'happy', unlockLoreId: 'lore-rendang' });

    const wrong = buildDialogueFallback({ ...dialogueReq, chosenKatoStyle: 'mandata' });
    expect(wrong.katoGrade).not.toBe('tepat');
    expect(wrong.bonusTipRp).toBe(0);
    expect(wrong.learningNote).toMatch(/Mandaki/);
    expect(dialogueResponseSchema.parse(wrong)).toEqual(wrong);

    const alreadyUnlocked = buildDialogueFallback({ ...dialogueReq, unlockedLoreIds: ['lore-rendang'] });
    expect(alreadyUnlocked.unlockLoreId).toBeNull();
  });

  it('dialogue fallback is valid for every archetype and kato combination', () => {
    const archetypes = [
      ['datuak', 'mandaki'],
      ['mahasiswa', 'mandata'],
      ['adik_pelajar', 'manurun'],
      ['sumando', 'malereang'],
    ] as const;
    for (const [customerArchetype, expectedKatoStyle] of archetypes) {
      for (const chosenKatoStyle of ['mandaki', 'mandata', 'manurun', 'malereang'] as const) {
        const out = buildDialogueFallback({ ...dialogueReq, customerArchetype, expectedKatoStyle, chosenKatoStyle });
        expect(dialogueResponseSchema.parse(out)).toEqual(out);
      }
    }
  });

  it('event fallback picks a theme different from pastEventThemes and adapts to low morale', () => {
    const first = buildEventFallback(eventReq);
    const second = buildEventFallback({ ...eventReq, pastEventThemes: [first.title] });
    expect(second.title).not.toBe(first.title);
    expect(eventResponseSchema.parse(second)).toEqual(second);

    const tired = buildEventFallback({ ...eventReq, teamMorale: 30 });
    expect(tired.category).toBe('karyawan');

    // Semua tema sudah dipakai → tetap mengembalikan event valid.
    const titles: string[] = [];
    for (let i = 0; i < 10; i++) {
      const e = buildEventFallback({ ...eventReq, pastEventThemes: titles });
      expect(eventResponseSchema.parse(e)).toEqual(e);
      titles.push(e.title);
    }
  });

  it('evaluate fallback reflects game over and stays schema-valid', () => {
    const lost = buildEvaluateFallback({ ...evaluateReq, isGameOver: true, gameOverReason: 'cash', finalDay: 33 });
    expect(evaluateResponseSchema.parse(lost)).toEqual(lost);
    expect(lost.mamakSpeech).toMatch(/33/);

    const won = buildEvaluateFallback(evaluateReq);
    expect(won.titleRank).not.toBe(lost.titleRank);
  });
});
