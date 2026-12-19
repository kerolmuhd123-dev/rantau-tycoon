/**
 * POST /api/ai/event — AI Dynamic Event Director (Fase Sore).
 * Kontrak: docs/API_CONTRACT.md §3.2. Delta di-clamp Zod; gagal AI → HTTP 200 + fallback.
 */
import { AI_TIMEOUT_MS } from '@/lib/constants';
import { eventRequestSchema } from '@/lib/schemas';
import { generateStructuredJson } from '@/lib/ai/gemini';
import { buildEventFallback } from '@/lib/ai/fallbacks';
import { eventAiSchema, finalizeEvent } from '@/lib/ai/guards';
import { buildEventPrompts } from '@/lib/ai/prompts';
import { jsonOk, logFallback, parseRequestBody } from '@/lib/ai/http';

export async function POST(request: Request): Promise<Response> {
  const parsed = await parseRequestBody(request, eventRequestSchema);
  if (!parsed.ok) return parsed.response;
  const req = parsed.data;

  try {
    const raw = await generateStructuredJson({
      ...buildEventPrompts(req),
      schema: eventAiSchema,
      timeoutMs: AI_TIMEOUT_MS,
      temperature: 0.9,
    });
    return jsonOk(finalizeEvent(raw));
  } catch (error) {
    logFallback('event', error);
    return jsonOk(buildEventFallback(req));
  }
}
