/**
 * POST /api/ai/dialogue-opening — Batch prefetch dialog pembuka dinamis AI (Fase Siang).
 * Menghasilkan sapaan segar untuk 4 karakter pelanggan yang menyatu dengan kondisi lapau terkini.
 * Gagal AI / timeout 10s → HTTP 200 + fallback terkurasi dari `data/scenarios.json` (`isFallback: true`).
 */
import { AI_TIMEOUT_MS } from '@/lib/constants';
import { dialogueOpeningRequestSchema } from '@/lib/schemas';
import { generateStructuredJson } from '@/lib/ai/gemini';
import { buildDialogueOpeningFallback } from '@/lib/ai/fallbacks';
import { dialogueOpeningAiSchema, finalizeDialogueOpening } from '@/lib/ai/guards';
import { buildDialogueOpeningPrompts } from '@/lib/ai/prompts';
import { jsonOk, logFallback, parseRequestBody } from '@/lib/ai/http';

export async function POST(request: Request): Promise<Response> {
  const parsed = await parseRequestBody(request, dialogueOpeningRequestSchema);
  if (!parsed.ok) return parsed.response;
  const req = parsed.data;

  try {
    const raw = await generateStructuredJson({
      ...buildDialogueOpeningPrompts(req),
      schema: dialogueOpeningAiSchema,
      timeoutMs: AI_TIMEOUT_MS,
      temperature: 0.95,
    });
    return jsonOk(finalizeDialogueOpening(raw, req));
  } catch (error) {
    logFallback('dialogue-opening', error);
    return jsonOk(buildDialogueOpeningFallback(req));
  }
}
