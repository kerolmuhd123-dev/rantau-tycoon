/**
 * Helper HTTP bersama untuk Route Handlers AI.
 * Input tidak valid → 400 (bug klien). Kegagalan AI → selalu 200 + fallback.
 */
import type { z } from 'zod';

const NO_STORE = { 'Cache-Control': 'no-store' } as const;

export function jsonOk(body: unknown): Response {
  return Response.json(body, { status: 200, headers: NO_STORE });
}

export type ParsedBody<T> = { ok: true; data: T } | { ok: false; response: Response };

export async function parseRequestBody<T>(request: Request, schema: z.ZodType<T>): Promise<ParsedBody<T>> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return {
      ok: false,
      response: Response.json({ error: 'Body harus JSON yang valid.' }, { status: 400, headers: NO_STORE }),
    };
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return {
      ok: false,
      response: Response.json(
        {
          error: 'Input tidak sesuai kontrak API.',
          issues: parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
        },
        { status: 400, headers: NO_STORE },
      ),
    };
  }
  return { ok: true, data: parsed.data };
}

/** Log ringkas tanpa data sensitif (tidak pernah mencetak API key / isi prompt). */
export function logFallback(route: string, error: unknown): void {
  const status = (error as { status?: unknown })?.status;
  const name = error instanceof Error ? error.name : typeof error;
  const message = error instanceof Error ? error.message.slice(0, 200) : '';
  console.warn(`[ai/${route}] Mode Cadangan aktif:`, name, status ?? '', message);
}
