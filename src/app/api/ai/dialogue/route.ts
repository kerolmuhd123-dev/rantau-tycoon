/**
 * POST /api/ai/dialogue — NPC pelanggan + evaluator Kato Nan Ampek (single-turn).
 * Kontrak: docs/API_CONTRACT.md §3.1. Gagal AI → HTTP 200 + fallback `isFallback: true`.
 */
import { AI_TIMEOUT_MS } from '@/lib/constants';
import { dialogueRequestSchema } from '@/lib/schemas';
import { generateStructuredJson } from '@/lib/ai/gemini';
import { buildDialogueFallback } from '@/lib/ai/fallbacks';
import { dialogueAiSchema, finalizeDialogue } from '@/lib/ai/guards';
import { buildDialoguePrompts } from '@/lib/ai/prompts';
import { jsonOk, logFallback, parseRequestBody } from '@/lib/ai/http';

export async function POST(request: Request): Promise<Response> {
  const parsed = await parseRequestBody(request, dialogueRequestSchema);
  if (!parsed.ok) return parsed.response;
  const req = parsed.data;

  try {
    const raw = await generateStructuredJson({
      ...buildDialoguePrompts(req),
      schema: dialogueAiSchema,
      timeoutMs: AI_TIMEOUT_MS,
      temperature: 0.7,
    });
    return jsonOk(finalizeDialogue(raw, req));
  } catch (error) {
    logFallback('dialogue', error);
    return jsonOk(buildDialogueFallback(req));
  }
}
