/**
 * Klien Gemini sisi server — Structured JSON Output + timeout ketat + validasi Zod.
 *
 * HANYA diimpor oleh Route Handlers (`src/app/api/ai/**`). `GEMINI_API_KEY`
 * dibaca dari `process.env` saat dipanggil dan tidak pernah memakai prefix `NEXT_PUBLIC_`.
 * Setiap kegagalan (kunci kosong, timeout, 429/5xx, JSON rusak, skema tidak cocok)
 * dilempar sebagai error agar Route Handler memakai fallback `isFallback: true`.
 */
import { GoogleGenAI, type GenerateContentConfig } from '@google/genai';
import { z } from 'zod';
import { AI_TIMEOUT_MS, DEFAULT_GEMINI_MODEL } from '@/lib/constants';

export class AiConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AiConfigError';
  }
}

export class AiTimeoutError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AiTimeoutError';
  }
}

export function getGeminiModel(): string {
  return process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
}

let cachedClient: { apiKey: string; client: GoogleGenAI } | null = null;

function getClient(apiKey: string): GoogleGenAI {
  if (!cachedClient || cachedClient.apiKey !== apiKey) {
    cachedClient = { apiKey, client: new GoogleGenAI({ apiKey }) };
  }
  return cachedClient.client;
}

/** JSON Schema sisi input (skema berisi transform clamping) tanpa kunci `$schema`. */
export function toGeminiJsonSchema(schema: z.ZodType): Record<string, unknown> {
  const json = { ...(z.toJSONSchema(schema, { io: 'input' }) as Record<string, unknown>) };
  delete json.$schema;
  return json;
}

/** Mengambil objek JSON dari teks model (toleran terhadap pagar ```json). */
export function extractJson(text: string): unknown {
  const trimmed = text.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return JSON.parse(fenced ? fenced[1] : trimmed);
}

export interface StructuredJsonOptions<T> {
  systemPrompt: string;
  userPrompt: string;
  schema: z.ZodType<T>;
  timeoutMs?: number;
  temperature?: number;
}

export async function generateStructuredJson<T>({
  systemPrompt,
  userPrompt,
  schema,
  timeoutMs = AI_TIMEOUT_MS,
  temperature = 0.8,
}: StructuredJsonOptions<T>): Promise<T> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) throw new AiConfigError('GEMINI_API_KEY belum diatur di server.');

  const model = getGeminiModel();
  const controller = new AbortController();
  const config: GenerateContentConfig = {
    systemInstruction: systemPrompt,
    responseMimeType: 'application/json',
    responseJsonSchema: toGeminiJsonSchema(schema),
    temperature,
    abortSignal: controller.signal,
  };
  // Gemini 2.5 Flash: matikan "thinking" agar respons cepat untuk demo 5 menit.
  if (model.includes('2.5-flash')) config.thinkingConfig = { thinkingBudget: 0 };

  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new AiTimeoutError(`Gemini melewati batas ${timeoutMs} ms`));
    }, timeoutMs);
  });

  try {
    const request = getClient(apiKey).models.generateContent({ model, contents: userPrompt, config });
    // Cegah unhandled rejection bila request gagal setelah timeout menang.
    request.catch(() => {});
    const response = await Promise.race([request, timeout]);
    const text = response.text;
    if (!text) throw new Error('Respons Gemini kosong.');
    return schema.parse(extractJson(text));
  } finally {
    clearTimeout(timer);
  }
}
