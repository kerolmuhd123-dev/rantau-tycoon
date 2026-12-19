/**
 * Guard deterministik pasca-AI: menegakkan aturan permainan yang tidak boleh
 * diserahkan ke model, lalu memvalidasi ulang dengan skema Zod (idempoten).
 */
import {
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

/** Skema keluaran model (tanpa `isFallback`, yang diisi server). */
export const dialogueAiSchema = dialogueResponseSchema.omit({ isFallback: true });
export const dialogueOpeningAiSchema = dialogueOpeningResponseSchema.omit({ isFallback: true });
export const eventAiSchema = eventResponseSchema.omit({ isFallback: true });
export const evaluateAiSchema = evaluateResponseSchema.omit({ isFallback: true });

/**
 * - Validasi + clamp ulang keluaran AI.
 * - Isi pesan kasar/tidak sopan ATAU `keliru` ATAU `mood: 'upset'` → konsisten
 *   `katoGrade: 'keliru'`, `mood: 'upset'`, tanpa kartu, tanpa tip, penalti reputasi tegas.
 * - `kurang_tepat` → tidak boleh `mood: 'happy'`.
 * - Selain `keliru`, `unlockLoreId` kosong → default ke `targetLoreId` bila belum terbuka.
 */
export function finalizeDialogue(raw: unknown, req: DialogueRequest): DialogueResponse {
  const ai = dialogueResponseSchema.parse({ ...(raw as object), isFallback: false });
  const rude = isDisrespectfulMessage(req.playerMessage);

  if (rude || ai.katoGrade === 'keliru' || ai.mood === 'upset') {
    return {
      ...ai,
      npcReply: rude && ai.mood !== 'upset' ? UPSET_NPC_REPLY[req.customerArchetype] : ai.npcReply,
      katoGrade: 'keliru',
      mood: 'upset',
      culturalScore: rude ? Math.min(25, ai.culturalScore) : Math.min(45, ai.culturalScore),
      unlockLoreId: null,
      bonusTipRp: 0,
      reputationDelta: Math.min(rude ? -6 : -4, ai.reputationDelta),
    };
  }

  const mood = ai.katoGrade === 'kurang_tepat' && ai.mood === 'happy' ? 'neutral' : ai.mood;
  const unlocked = new Set<LoreId>(req.unlockedLoreIds);
  const unlockLoreId = ai.unlockLoreId ?? (unlocked.has(req.targetLoreId) ? null : req.targetLoreId);
  return { ...ai, mood, unlockLoreId };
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
