/**
 * Guard deterministik pasca-AI: menegakkan aturan permainan yang tidak boleh
 * diserahkan ke model, lalu memvalidasi ulang dengan skema Zod (idempoten).
 */
import { z } from 'zod';
import {
  DIALOGUE_BOUNDS,
  KATO_GRADES,
  LORE_IDS,
  MOOD_TYPES,
  REPUTATION_TIER_BOUNDS,
} from '@/lib/constants';
import {
  clampNumber,
  dialogueOpeningResponseSchema,
  dialogueResponseSchema,
  eventResponseSchema,
  evaluateResponseSchema,
  generatedDialogueOpeningSchema,
  reputationAssessmentSchema,
} from '@/lib/schemas';
import { getReputationTrafficLevel } from '@/lib/game-engine';
import {
  buildReputationAssessmentFallback,
  buildSingleOpeningFallback,
  isDisrespectfulMessage,
  UPSET_NPC_REPLY,
} from '@/lib/ai/fallbacks';
import type {
  DialogueOpeningRequest,
  DialogueOpeningResponse,
  DialogueRequest,
  DialogueResponse,
  EvaluateResponse,
  EventResponse,
  LoreId,
  ReputationAssessment,
} from '@/lib/types';

/**
 * Skema keluaran model `/api/ai/dialogue` — urutan field SENGAJA menempatkan
 * penilaian `playerTone`, `toneReason`, `katoGrade`, dan `mood` SEBELUM `npcReply`
 * agar model (`thinkingBudget: 0`) menilai kesopanan teks pemain terlebih dulu
 * sebelum menulis balasan NPC (mencegah bias balasan netral/terlalu ramah).
 * `playerTone` dan `toneReason` dibuang oleh `finalizeDialogue` sebelum dikirim ke klien.
 */
export const dialogueAiSchema = z.object({
  playerTone: z
    .enum(['sopan', 'datar', 'kasar_atau_tidak_sopan'])
    .describe(
      'Nilai murni dari teks playerMessage saja (ABAIKAN tombol Kato): sopan, datar, atau kasar_atau_tidak_sopan.',
    ),
  toneReason: z
    .string()
    .trim()
    .min(1)
    .describe('Alasan singkat 1 kalimat kenapa isi teks pemain masuk kategori playerTone tersebut.'),
  katoGrade: z.enum(KATO_GRADES),
  mood: z.enum(MOOD_TYPES),
  culturalScore: z
    .number()
    .transform((v) => clampNumber(v, DIALOGUE_BOUNDS.culturalScore)),
  reputationDelta: z
    .number()
    .transform((v) => clampNumber(v, DIALOGUE_BOUNDS.reputationDelta)),
  bonusTipRp: z
    .number()
    .transform((v) => clampNumber(v, DIALOGUE_BOUNDS.bonusTipRp)),
  npcReply: z
    .string()
    .trim()
    .min(1)
    .describe(
      'Balasan pelanggan WAJIB memakai Bahasa Minangkabau yang alami sesuai karakter & mood (jika mood=upset WAJIB tegas marah/tersinggung dalam Bahasa Minangkabau!).',
    ),
  learningNote: z.string().trim().min(1),
  unlockLoreId: z.enum(LORE_IDS).nullable().catch(null),
});

/**
 * Skema keluaran model `/api/ai/dialogue-opening` — menempatkan `reputationAssessment`
 * SEBELUM `openings` agar penilaian AI terhadap reputasi ikut mewarnai sapaan NPC.
 */
export const dialogueOpeningAiSchema = z.object({
  reputationAssessment: reputationAssessmentSchema,
  openings: z.array(generatedDialogueOpeningSchema).min(1),
});
export const eventAiSchema = eventResponseSchema.omit({ isFallback: true });
export const evaluateAiSchema = evaluateResponseSchema.omit({ isFallback: true });

/**
 * - Validasi + clamp ulang keluaran AI dan buang field internal (`playerTone`, `toneReason`).
 * - Isi pesan kasar/tidak sopan (`isDisrespectfulMessage` ATAU `playerTone === 'kasar_atau_tidak_sopan'`)
 *   ATAU `katoGrade === 'keliru'` ATAU `mood === 'upset'` → konsisten
 *   `katoGrade: 'keliru'`, `mood: 'upset'`, tanpa kartu, tanpa tip, penalti reputasi tegas.
 * - `kurang_tepat` → tidak boleh `mood: 'happy'`.
 * - Selain `keliru`, `unlockLoreId` kosong → default ke `targetLoreId` bila belum terbuka.
 */
export function finalizeDialogue(raw: unknown, req: DialogueRequest): DialogueResponse {
  const rawObj = (raw ?? {}) as Record<string, unknown>;
  const aiTone = rawObj.playerTone === 'kasar_atau_tidak_sopan';
  const ai = dialogueResponseSchema.parse({ ...rawObj, isFallback: false });
  const rude = isDisrespectfulMessage(req.playerMessage, req.customerArchetype);
  const disrespectful = rude || aiTone;

  if (disrespectful || ai.katoGrade === 'keliru' || ai.mood === 'upset') {
    return dialogueResponseSchema.parse({
      ...ai,
      npcReply:
        disrespectful && ai.mood !== 'upset'
          ? UPSET_NPC_REPLY[req.customerArchetype]
          : ai.npcReply,
      katoGrade: 'keliru',
      mood: 'upset',
      culturalScore: disrespectful ? Math.min(25, ai.culturalScore) : Math.min(45, ai.culturalScore),
      unlockLoreId: null,
      bonusTipRp: 0,
      reputationDelta: Math.min(disrespectful ? -6 : -4, ai.reputationDelta),
    });
  }

  const mood = ai.katoGrade === 'kurang_tepat' && ai.mood === 'happy' ? 'neutral' : ai.mood;
  const unlocked = new Set<LoreId>(req.unlockedLoreIds);
  const unlockLoreId = ai.unlockLoreId ?? (unlocked.has(req.targetLoreId) ? null : req.targetLoreId);
  return dialogueResponseSchema.parse({ ...ai, mood, unlockLoreId });
}

/**
 * Menyelaraskan penilaian reputasi AI terhadap tier reputasi sebenarnya:
 * - Jika AI menilai selaras dengan tier reputasi (`sepi`/`normal`/`ramai`), pertahankan
 *   teks Bahasa Minang `wordOfMouth` & `reason` dari AI serta clamp angka ke batas tier.
 * - Jika AI bertolak belakang dengan reputasi (mis. reputasi buruk tapi bilang ramai),
 *   kunci ke tier yang benar dan pakai narasi fallback yang konsisten.
 */
function alignReputationAssessment(
  rawAssessment: unknown,
  req: DialogueOpeningRequest,
): ReputationAssessment {
  const expectedTier = getReputationTrafficLevel(req.reputation);
  const tierBounds = REPUTATION_TIER_BOUNDS[expectedTier];
  const fallback = buildReputationAssessmentFallback(req);
  const parsed = reputationAssessmentSchema.safeParse(rawAssessment);
  if (!parsed.success) return fallback;

  const matchedTier = parsed.data.trafficLevel === expectedTier;
  return reputationAssessmentSchema.parse({
    trafficLevel: expectedTier,
    demandImpactPct: matchedTier
      ? clampNumber(parsed.data.demandImpactPct, tierBounds.demandImpactPct)
      : fallback.demandImpactPct,
    regularCustomerCount: matchedTier
      ? clampNumber(parsed.data.regularCustomerCount, tierBounds.regularCustomerCount)
      : fallback.regularCustomerCount,
    wordOfMouth: matchedTier ? parsed.data.wordOfMouth : fallback.wordOfMouth,
    reason: matchedTier ? parsed.data.reason : fallback.reason,
  });
}

/**
 * Validasi batch pembuka dialog + penilaian reputasi dari AI:
 * - Menyelaraskan `reputationAssessment` agar selalu konsisten dengan skor reputasi.
 * - Menyelaraskan urutan `openings` dengan `req.customers`.
 * - Jika AI melewatkan sebagian `customerId`, melengkapi slot yang hilang dari `data/scenarios.json`.
 * - Jika tak satu pun `customerId` cocok, melempar error agar Route Handler jatuh ke fallback penuh (`isFallback: true`).
 */
export function finalizeDialogueOpening(
  raw: unknown,
  req: DialogueOpeningRequest,
): DialogueOpeningResponse {
  const rawObj = (raw ?? {}) as Record<string, unknown>;
  const reputationAssessment = alignReputationAssessment(rawObj.reputationAssessment, req);
  const rawOpenings = z.array(generatedDialogueOpeningSchema).min(1).parse(rawObj.openings);
  const byId = new Map(rawOpenings.map((item) => [item.customerId, item]));
  let matchedCount = 0;

  const openings = req.customers.map((customer) => {
    const found = byId.get(customer.customerId);
    if (found) {
      matchedCount += 1;
      return found;
    }
    return buildSingleOpeningFallback(customer);
  });

  if (matchedCount === 0) {
    throw new Error('Tidak ada customerId yang cocok dari output AI dialogue-opening.');
  }

  return dialogueOpeningResponseSchema.parse({
    isFallback: false,
    reputationAssessment,
    openings,
  });
}

/** Validasi + clamp ulang, dan pastikan 3 id opsi unik (dipakai sebagai React key). */
export function finalizeEvent(raw: unknown): EventResponse {
  const ai = eventResponseSchema.parse({ ...(raw as object), isFallback: false });
  const ids = new Set(ai.choices.map((c) => c.id));
  if (ids.size === ai.choices.length) return ai;
  return { ...ai, choices: ai.choices.map((c, i) => ({ ...c, id: `opt-${i + 1}` })) };
}

export function finalizeEvaluate(raw: unknown): EvaluateResponse {
  return evaluateResponseSchema.parse({ ...(raw as object), isFallback: false });
}
