/**
 * POST /api/ai/evaluate — AI Mentor Mamak (Hari ke-100 atau Game Over).
 * Kontrak: docs/API_CONTRACT.md §3.3. Gagal AI → HTTP 200 + fallback `isFallback: true`.
 */
import { AI_TIMEOUT_MS } from '@/lib/constants';
import { evaluateRequestSchema } from '@/lib/schemas';
import { generateStructuredJson } from '@/lib/ai/gemini';
import { buildEvaluateFallback } from '@/lib/ai/fallbacks';
import { evaluateAiSchema, finalizeEvaluate } from '@/lib/ai/guards';
import { buildEvaluatePrompts } from '@/lib/ai/prompts';
import { jsonOk, logFallback, parseRequestBody } from '@/lib/ai/http';

export async function POST(request: Request): Promise<Response> {
  const parsed = await parseRequestBody(request, evaluateRequestSchema);
  if (!parsed.ok) return parsed.response;
  const req = parsed.data;

  try {
    const raw = await generateStructuredJson({
      ...buildEvaluatePrompts(req),
      schema: evaluateAiSchema,
      timeoutMs: AI_TIMEOUT_MS,
      temperature: 0.8,
    });
    return jsonOk(finalizeEvaluate(raw));
  } catch (error) {
    logFallback('evaluate', error);
    return jsonOk(buildEvaluateFallback(req));
  }
}
