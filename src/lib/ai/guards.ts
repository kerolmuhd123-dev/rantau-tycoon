/**
 * Guard deterministik pasca-AI: menegakkan aturan permainan yang tidak boleh
 * diserahkan ke model, lalu memvalidasi ulang dengan skema Zod (idempoten).
 */
import { dialogueResponseSchema, eventResponseSchema, evaluateResponseSchema } from '@/lib/schemas';
import type {
  DialogueRequest,
  DialogueResponse,
  EvaluateResponse,
  EventResponse,
  LoreId,
} from '@/lib/types';

/** Skema keluaran model (tanpa `isFallback`, yang diisi server). */
export const dialogueAiSchema = dialogueResponseSchema.omit({ isFallback: true });
export const eventAiSchema = eventResponseSchema.omit({ isFallback: true });
export const evaluateAiSchema = evaluateResponseSchema.omit({ isFallback: true });

/**
 * - Validasi + clamp ulang keluaran AI.
 * - `keliru` → tanpa kartu, tanpa tip, reputasi tidak boleh naik.
 * - Selain `keliru`, `unlockLoreId` kosong → default ke `targetLoreId` bila belum terbuka.
 */
export function finalizeDialogue(raw: unknown, req: DialogueRequest): DialogueResponse {
  const ai = dialogueResponseSchema.parse({ ...(raw as object), isFallback: false });
  if (ai.katoGrade === 'keliru') {
    return { ...ai, unlockLoreId: null, bonusTipRp: 0, reputationDelta: Math.min(0, ai.reputationDelta) };
  }
  const unlocked = new Set<LoreId>(req.unlockedLoreIds);
  const unlockLoreId = ai.unlockLoreId ?? (unlocked.has(req.targetLoreId) ? null : req.targetLoreId);
  return { ...ai, unlockLoreId };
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
