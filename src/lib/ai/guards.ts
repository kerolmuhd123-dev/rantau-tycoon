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
} from '@/lib/constants';
import {
  clampNumber,
  dialogueOpeningResponseSchema,
  dialogueResponseSchema,
  eventResponseSchema,
  evaluateResponseSchema,
} from '@/lib/schemas';
import {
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

export const dialogueOpeningAiSchema = dialogueOpeningResponseSchema.omit({ isFallback: true });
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
 * Validasi batch pembuka dialog dari AI:
 * - Menyelaraskan urutan dengan `req.customers`.
 * - Jika AI melewatkan sebagian `customerId`, melengkapi slot yang hilang dari `data/scenarios.json`.
 * - Jika tak satu pun `customerId` cocok, melempar error agar Route Handler jatuh ke fallback penuh (`isFallback: true`).
 */
export function finalizeDialogueOpening(
  raw: unknown,
  req: DialogueOpeningRequest,
): DialogueOpeningResponse {
  const ai = dialogueOpeningResponseSchema.parse({ ...(raw as object), isFallback: false });
  const byId = new Map(ai.openings.map((item) => [item.customerId, item]));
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

  return dialogueOpeningResponseSchema.parse({ isFallback: false, openings });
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
