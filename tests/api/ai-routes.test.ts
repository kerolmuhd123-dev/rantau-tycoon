// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('@/lib/ai/gemini', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/ai/gemini')>()),
  generateStructuredJson: vi.fn(),
}));

import { generateStructuredJson, AiTimeoutError, toGeminiJsonSchema } from '@/lib/ai/gemini';
import { POST as dialoguePOST } from '@/app/api/ai/dialogue/route';
import { POST as dialogueOpeningPOST } from '@/app/api/ai/dialogue-opening/route';
import { POST as eventPOST } from '@/app/api/ai/event/route';
import { POST as evaluatePOST } from '@/app/api/ai/evaluate/route';
import {
  dialogueOpeningResponseSchema,
  dialogueResponseSchema,
  eventResponseSchema,
  evaluateResponseSchema,
} from '@/lib/schemas';
import {
  dialogueAiSchema,
  dialogueOpeningAiSchema,
} from '@/lib/ai/guards';
import {
  buildDialogueFallback,
  buildDialogueOpeningFallback,
  buildEventFallback,
  buildEvaluateFallback,
  isDisrespectfulMessage,
  UPSET_NPC_REPLY,
} from '@/lib/ai/fallbacks';
import scenariosData from '../../data/scenarios.json';
import type {
  DialogueOpeningRequest,
  DialogueRequest,
  EvaluateRequest,
  EventRequest,
} from '@/lib/types';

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
      playerTone: 'sopan',
      toneReason: 'Pemain menyapa Datuak dengan hormat dan menjawab pertanyaan rendang.',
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
    // Field internal playerTone / toneReason tidak bocor ke respons API publik.
    expect('playerTone' in body).toBe(false);
    expect('toneReason' in body).toBe(false);

    const opts = mockedGemini.mock.calls[0][0];
    expect(opts.timeoutMs).toBe(10_000);
    expect(opts.systemPrompt).toContain('lore-rendang');
    expect(opts.systemPrompt).toContain('Mandaki');
    expect(opts.systemPrompt).toMatch(/npcReply.*Bahasa Minangkabau/i);
    expect(opts.systemPrompt).not.toContain('berbahasa Indonesia dengan sentuhan bahasa Minang');
    expect(opts.userPrompt).toContain(dialogueReq.playerMessage);

    // Pastikan skema AI menilai playerTone & mood SEBELUM menghasilkan npcReply, dan valid untuk Gemini responseJsonSchema.
    const keys = Object.keys(dialogueAiSchema.shape);
    expect(keys.indexOf('playerTone')).toBeLessThan(keys.indexOf('npcReply'));
    expect(keys.indexOf('mood')).toBeLessThan(keys.indexOf('npcReply'));
    expect(toGeminiJsonSchema(dialogueAiSchema).type).toBe('object');
  });

  it('forces upset/keliru when AI sets playerTone=kasar_atau_tidak_sopan even if AI hedged neutral with right Kato', async () => {
    mockedGemini.mockResolvedValue({
      playerTone: 'kasar_atau_tidak_sopan',
      toneReason: 'Nada bicara pemain meremehkan tamu tua.',
      npcReply: 'Hmm baiklah, saya tunggu saja.',
      katoGrade: 'kurang_tepat',
      culturalScore: 55,
      mood: 'neutral',
      reputationDelta: 0,
      bonusTipRp: 0,
      learningNote: 'Gunakan tutur yang lebih halus.',
      unlockLoreId: 'lore-rendang',
    });

    const res = await post(dialoguePOST, {
      ...dialogueReq,
      chosenKatoStyle: 'mandaki',
      playerMessage: 'Nanti saya antar, santai dulu ya pak jangan ngatur.',
    });
    const body = await res.json();
    expect(body).toMatchObject({
      isFallback: false,
      katoGrade: 'keliru',
      mood: 'upset',
      bonusTipRp: 0,
      unlockLoreId: null,
    });
    expect(body.reputationDelta).toBeLessThanOrEqual(-6);
    expect(body.npcReply).not.toBe('Hmm baiklah, saya tunggu saja.');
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

  it('a "keliru" grade unlocks no card, pays no tip, forces upset mood, and applies negative reputation', async () => {
    mockedGemini.mockResolvedValue({
      npcReply: 'Baa kok baitu caro mangecek ka urang tuo?',
      katoGrade: 'keliru',
      culturalScore: 20,
      mood: 'neutral',
      reputationDelta: 5,
      bonusTipRp: 50_000,
      learningNote: 'Gunakan Kato Mandaki kepada Datuak.',
      unlockLoreId: 'lore-rendang',
    });
    const body = await (await post(dialoguePOST, { ...dialogueReq, chosenKatoStyle: 'mandata' })).json();
    expect(body).toMatchObject({ isFallback: false, katoGrade: 'keliru', mood: 'upset', unlockLoreId: null, bonusTipRp: 0 });
    expect(body.reputationDelta).toBeLessThanOrEqual(-4);
  });

  it('forces upset/keliru when playerMessage is rude or impolite even if AI returned neutral or player picked right kato', async () => {
    mockedGemini.mockResolvedValue({
      npcReply: 'Baiklah, mungkin kamu sedang sibuk.',
      katoGrade: 'kurang_tepat',
      culturalScore: 55,
      mood: 'neutral',
      reputationDelta: 0,
      bonusTipRp: 0,
      learningNote: 'Sebaiknya lebih sopan.',
      unlockLoreId: 'lore-rendang',
    });

    const rudeToDatuak = await (
      await post(dialoguePOST, {
        ...dialogueReq,
        chosenKatoStyle: 'mandata',
        playerMessage: 'Ah ribet amat pak, bodo amat sama adat, cepetan makan aja!',
      })
    ).json();
    expect(rudeToDatuak).toMatchObject({
      isFallback: false,
      katoGrade: 'keliru',
      mood: 'upset',
      bonusTipRp: 0,
      unlockLoreId: null,
    });
    expect(rudeToDatuak.reputationDelta).toBeLessThanOrEqual(-5);

    // Bahkan kalau tombol Kato Mandaki benar, teks kasar tetap keliru + upset
    const rudeRightTag = await (
      await post(dialoguePOST, {
        ...dialogueReq,
        chosenKatoStyle: 'mandaki',
        playerMessage: 'Pergi sana, gak peduli dan jangan banyak tanya!',
      })
    ).json();
    expect(rudeRightTag).toMatchObject({
      isFallback: false,
      katoGrade: 'keliru',
      mood: 'upset',
      bonusTipRp: 0,
      unlockLoreId: null,
    });
    expect(rudeRightTag.reputationDelta).toBeLessThanOrEqual(-5);

    // Prompt juga harus menegaskan mood upset & isi pesan sebagai penentu utama
    const opts = mockedGemini.mock.calls[0][0];
    expect(opts.systemPrompt).toContain('upset');
    expect(opts.systemPrompt).toMatch(/isi.*utama/i);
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

const dialogueOpeningReq: DialogueOpeningRequest = {
  round: 1,
  day: 0,
  cash: 15_000_000,
  reputation: 58,
  teamMorale: 80,
  crowdMultiplier: 1.18,
  highestPriceIngredient: 'cabai',
  highestWasteDish: 'kakap',
  unlockedLoreIds: [],
  pastOpeningTopics: ['datuak-rendang-empat-unsur'],
  customers: [
    {
      customerId: 'r1-sp-1-scn-datuak-rendang',
      archetype: 'datuak',
      expectedKatoStyle: 'mandaki',
      dishId: 'rendang',
      targetLoreId: 'lore-rendang',
      fallbackScenarioId: 'scn-datuak-rendang',
    },
    {
      customerId: 'r1-sp-2-scn-mhs-dendeng',
      archetype: 'mahasiswa',
      expectedKatoStyle: 'mandata',
      dishId: 'dendeng',
      targetLoreId: 'lore-dendeng',
      fallbackScenarioId: 'scn-mhs-dendeng',
    },
  ],
};

describe('POST /api/ai/dialogue-opening', () => {
  it('generates batch openings + AI reputationAssessment for multiple archetypes with live lapau context', async () => {
    mockedGemini.mockResolvedValue({
      reputationAssessment: {
        trafficLevel: 'normal',
        demandImpactPct: 3,
        regularCustomerCount: 4,
        wordOfMouth: 'Lapau ko mulai dikenal di pasa, pelanggan tetap mulai baliak makan siang.',
        reason: 'Reputasi stabil cenderung naik menarik pelanggan normal yang cukup sehat.',
      },
      openings: [
        {
          customerId: 'r1-sp-1-scn-datuak-rendang',
          openingLine: 'Salamaik siang, Nak. Rami bana lapau ko hari gajian, padahal harago lado sadang malonjak. Baa caro anak mudo manjago marwah randang?',
          contextHint: 'Datuak menanyakan keteguhan menjaga mutu rendang saat harga cabai melonjak (Kato Mandaki).',
          quickReplies: [
            'Salamaik siang, Datuak. Walau lado maha, kami tatap manjago takaran rempah jo santan supayo raso randang indak barubah.',
            'Siang Pak, kami usahakan bumbunya tetap pas meski cabai mahal.',
            'Ribet amat Pak, yang penting laku aja lah.',
          ],
          topicTag: 'datuak-cabai-mahal-mutu-randang',
        },
        {
          customerId: 'r1-sp-2-scn-mhs-dendeng',
          openingLine: 'Eh kawan, gila rame banget hari ini! Harga cabai lagi naik nih, Dendeng Balado di sini masih pedas nampol kan?',
          contextHint: 'Mahasiswa sebaya mengobrol akrab soal Dendeng Balado saat harga cabai naik (Kato Mandata).',
          quickReplies: [
            'Aman kawan! Walau cabai lagi tinggi, sambal lado Dendeng Balado kami tetap segar biar semangat perantau gak kendor.',
            'Masih pedas kok, silakan dicoba saja.',
            'Kalau takut mahal nggak usah pesan dendeng lah.',
          ],
          topicTag: 'mhs-cabai-dendeng-ramai',
        },
      ],
    });

    const res = await post(dialogueOpeningPOST, {
      ...dialogueOpeningReq,
      recentDecisions: ['Melayani Datuak dengan Kato Mandaki secara santun'],
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(dialogueOpeningResponseSchema.parse(body)).toEqual(body);
    expect(body.isFallback).toBe(false);
    expect(body.reputationAssessment).toMatchObject({
      trafficLevel: 'normal',
      demandImpactPct: 3,
      regularCustomerCount: 4,
    });
    expect(body.openings).toHaveLength(2);
    expect(body.openings[0].customerId).toBe('r1-sp-1-scn-datuak-rendang');
    expect(body.openings[1].customerId).toBe('r1-sp-2-scn-mhs-dendeng');

    const opts = mockedGemini.mock.calls[0][0];
    expect(opts.timeoutMs).toBe(10_000);
    expect(opts.systemPrompt).toMatch(/openingLine.*Bahasa Minangkabau/i);
    expect(opts.systemPrompt).toContain('reputationAssessment');
    expect(opts.userPrompt).toContain('Cabai Merah');
    expect(opts.userPrompt).toContain('datuak-rendang-empat-unsur');
    expect(opts.userPrompt).toContain('Gulai Kepala Kakap');
    expect(opts.userPrompt).toContain('Melayani Datuak dengan Kato Mandaki secara santun');

    // Skema AI menilai reputationAssessment SEBELUM openings agar dialog NPC selaras dengan reputasi
    const keys = Object.keys(dialogueOpeningAiSchema.shape);
    expect(keys.indexOf('reputationAssessment')).toBeLessThan(keys.indexOf('openings'));
    expect(toGeminiJsonSchema(dialogueOpeningAiSchema).type).toBe('object');
  });

  it('enforces tier clamping when AI reputationAssessment contradicts low or high reputation', async () => {
    // Reputasi buruk (18) tetapi AI halu bilang ramai +20% dan 7 pelanggan -> wajib dipaksa sepi
    mockedGemini.mockResolvedValueOnce({
      reputationAssessment: {
        trafficLevel: 'ramai',
        demandImpactPct: 20,
        regularCustomerCount: 7,
        wordOfMouth: 'Rami bana lapau ko!',
        reason: 'Pelanggan membludak.',
      },
      openings: [
        {
          customerId: 'r1-sp-1-scn-datuak-rendang',
          openingLine: 'Salamaik siang, Nak. Baa kok langang bana lapau ko?',
          contextHint: 'Datuak prihatin melihat lapau sepi.',
          quickReplies: ['Santun', 'Netral', 'Kasar'],
          topicTag: 'datuak-lapau-sepi',
        },
      ],
    });

    const lowRes = await post(dialogueOpeningPOST, { ...dialogueOpeningReq, reputation: 18 });
    const lowBody = await lowRes.json();
    expect(lowBody.isFallback).toBe(false);
    expect(lowBody.reputationAssessment.trafficLevel).toBe('sepi');
    expect(lowBody.reputationAssessment.regularCustomerCount).toBeLessThanOrEqual(1);
    expect(lowBody.reputationAssessment.demandImpactPct).toBeLessThanOrEqual(-5);
    expect(lowBody.reputationAssessment.wordOfMouth).not.toBe('Rami bana lapau ko!');

    // Reputasi bagus (88) -> AI ramai dipertahankan & dikunci di tier ramai (5..7, +5..+20%)
    mockedGemini.mockResolvedValueOnce({
      reputationAssessment: {
        trafficLevel: 'ramai',
        demandImpactPct: 16,
        regularCustomerCount: 6,
        wordOfMouth: 'Namo lapau ko harum bana di pasa! Urang rantau babondong-bondong datang.',
        reason: 'Reputasi sangat baik mendatangkan lonjakan pelanggan.',
      },
      openings: [
        {
          customerId: 'r1-sp-1-scn-datuak-rendang',
          openingLine: 'Salamaik siang, Nak. Rami bana lapau ko, namo elok lah taseba!',
          contextHint: 'Datuak memuji ramainya lapau.',
          quickReplies: ['Santun', 'Netral', 'Kasar'],
          topicTag: 'datuak-lapau-ramai',
        },
      ],
    });

    const highRes = await post(dialogueOpeningPOST, { ...dialogueOpeningReq, reputation: 88 });
    const highBody = await highRes.json();
    expect(highBody.isFallback).toBe(false);
    expect(highBody.reputationAssessment).toMatchObject({
      trafficLevel: 'ramai',
      demandImpactPct: 16,
      regularCustomerCount: 6,
      wordOfMouth: 'Namo lapau ko harum bana di pasa! Urang rantau babondong-bondong datang.',
    });
  });

  it('fills any missing customer from scenarios.json if Gemini omits one customerId', async () => {
    mockedGemini.mockResolvedValue({
      reputationAssessment: {
        trafficLevel: 'normal',
        demandImpactPct: 0,
        regularCustomerCount: 3,
        wordOfMouth: 'Lapau bajalan wajar hari ko.',
        reason: 'Reputasi sedang.',
      },
      openings: [
        {
          customerId: 'r1-sp-1-scn-datuak-rendang',
          openingLine: 'Salamaik siang, Nak. Rami bana lapau ko!',
          contextHint: 'Gunakan Kato Mandaki.',
          quickReplies: ['Santun', 'Netral', 'Kasar'],
          topicTag: 'datuak-ramai',
        },
      ],
    });

    const res = await post(dialogueOpeningPOST, dialogueOpeningReq);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.openings).toHaveLength(2);
    expect(body.openings[0].openingLine).toContain('Rami bana');
    expect(body.openings[1].customerId).toBe('r1-sp-2-scn-mhs-dendeng');
    expect(body.openings[1].quickReplies).toHaveLength(3);
  });

  it.each(failures)('falls back to curated scenarios.json and deterministic reputationAssessment on %s', async (_label, error) => {
    mockedGemini.mockRejectedValue(error);
    const res = await post(dialogueOpeningPOST, { ...dialogueOpeningReq, reputation: 22 });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(dialogueOpeningResponseSchema.parse(body)).toEqual(body);
    expect(body.isFallback).toBe(true);
    expect(body.reputationAssessment.trafficLevel).toBe('sepi');
    expect(body.reputationAssessment.regularCustomerCount).toBeLessThanOrEqual(1);
    expect(body.reputationAssessment.demandImpactPct).toBeLessThanOrEqual(-5);
    expect(body.openings).toHaveLength(2);
    expect(body.openings[0].topicTag).toBe('scn-datuak-rendang');
    expect(body.openings[1].topicTag).toBe('scn-mhs-dendeng');
  });

  it('returns 400 for invalid request without calling Gemini', async () => {
    expect((await post(dialogueOpeningPOST, { ...dialogueOpeningReq, customers: [] })).status).toBe(400);
    expect(mockedGemini).not.toHaveBeenCalled();
  });

  it('never false-positives polite quickReplies from scenarios.json as disrespectful', () => {
    for (const s of scenariosData) {
      expect(isDisrespectfulMessage(s.quickReplies[0])).toBe(false);
      expect(isDisrespectfulMessage(s.quickReplies[1])).toBe(false);
    }
    const fb = buildDialogueOpeningFallback(dialogueOpeningReq);
    expect(fb.isFallback).toBe(true);
    expect(fb.openings).toHaveLength(2);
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

  it('dialogue fallback returns upset and keliru when playerMessage is rude even with matching Kato tag', () => {
    const rudeWrongTag = buildDialogueFallback({
      ...dialogueReq,
      chosenKatoStyle: 'mandata',
      playerMessage: 'Ribet banget sih, bodo amat gak peduli!',
    });
    expect(rudeWrongTag).toMatchObject({
      isFallback: true,
      katoGrade: 'keliru',
      mood: 'upset',
      bonusTipRp: 0,
      unlockLoreId: null,
    });
    expect(rudeWrongTag.reputationDelta).toBeLessThanOrEqual(-5);

    const rudeRightTag = buildDialogueFallback({
      ...dialogueReq,
      chosenKatoStyle: 'mandaki',
      playerMessage: 'Ah males, pergi sana jangan cerewet!',
    });
    expect(rudeRightTag).toMatchObject({
      isFallback: true,
      katoGrade: 'keliru',
      mood: 'upset',
      bonusTipRp: 0,
      unlockLoreId: null,
    });
    expect(rudeRightTag.reputationDelta).toBeLessThanOrEqual(-5);

    // Variasi kata tidak sopan Indonesia/Minang + sapaan tak pantas ke Datuak meski pilih Kato Mandaki
    for (const msg of [
      'udah pak makan aja, gak usah banyak omong',
      'woy pak, diam aja lah lama banget',
      'halo bos, lu mau makan apa sih',
      'pantek ang, makan se lah',
      'terserah bapak deh, bukan urusan saya',
      'enak gak enak ya beli aja lah pak, gak usah protes',
    ]) {
      const out = buildDialogueFallback({
        ...dialogueReq,
        customerArchetype: 'datuak',
        expectedKatoStyle: 'mandaki',
        chosenKatoStyle: 'mandaki',
        playerMessage: msg,
      });
      expect(out, `Expected upset for: ${msg}`).toMatchObject({
        katoGrade: 'keliru',
        mood: 'upset',
        bonusTipRp: 0,
        unlockLoreId: null,
      });
      expect(out.reputationDelta).toBeLessThanOrEqual(-6);
    }

    // "bro" santun kepada mahasiswa TIDAK dianggap kasar, tetapi kepada Datuak dianggap tidak pantas
    expect(isDisrespectfulMessage('Siap bro, langsung aku siapin ya!', 'mahasiswa')).toBe(false);
    expect(isDisrespectfulMessage('Siap bro, langsung aku siapin ya!', 'datuak')).toBe(true);

    // Seluruh balasan upset pada fallback 4 karakter menggunakan Bahasa Minangkabau
    for (const arch of ['datuak', 'mahasiswa', 'adik_pelajar', 'sumando'] as const) {
      expect(UPSET_NPC_REPLY[arch]).toMatch(/\b(ambo|kasa|baa|indak|elok|raso|kato|siko)\b/i);
      expect(UPSET_NPC_REPLY[arch]).not.toMatch(/\b(dong|aku|ilfeel|begitu|tampaknya)\b/i);
    }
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
