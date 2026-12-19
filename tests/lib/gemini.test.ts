// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { z } from 'zod';

const mocks = vi.hoisted(() => ({
  generateContent: vi.fn(),
  constructedWith: [] as unknown[],
}));

vi.mock('@google/genai', () => ({
  GoogleGenAI: class {
    models = { generateContent: mocks.generateContent };
    constructor(opts: unknown) {
      mocks.constructedWith.push(opts);
    }
  },
}));

import {
  AiConfigError,
  AiTimeoutError,
  generateStructuredJson,
  getGeminiModel,
} from '@/lib/ai/gemini';
import { dialogueResponseSchema } from '@/lib/schemas';

const schema = z.object({
  title: z.string().min(1),
  score: z.number().transform((v) => Math.min(100, Math.max(0, Math.round(v)))),
});

const call = (overrides: Partial<Parameters<typeof generateStructuredJson>[0]> = {}) =>
  generateStructuredJson({
    systemPrompt: 'Kamu adalah Mamak.',
    userPrompt: 'Nilai pemain.',
    schema,
    ...overrides,
  });

beforeEach(() => {
  mocks.generateContent.mockReset();
  mocks.constructedWith.length = 0;
  vi.stubEnv('GEMINI_API_KEY', 'test-key');
  vi.stubEnv('GEMINI_MODEL', '');
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe('generateStructuredJson', () => {
  it('throws AiConfigError without calling Gemini when GEMINI_API_KEY is missing', async () => {
    vi.stubEnv('GEMINI_API_KEY', '');
    await expect(call()).rejects.toBeInstanceOf(AiConfigError);
    expect(mocks.generateContent).not.toHaveBeenCalled();
  });

  it('requests structured JSON from the default model and returns schema-parsed (clamped) output', async () => {
    mocks.generateContent.mockResolvedValue({ text: '{"title":"Saudagar","score":250}' });

    await expect(call()).resolves.toEqual({ title: 'Saudagar', score: 100 });

    const req = mocks.generateContent.mock.calls[0][0];
    expect(req.model).toBe('gemini-2.5-flash');
    expect(req.contents).toBe('Nilai pemain.');
    expect(req.config.systemInstruction).toBe('Kamu adalah Mamak.');
    expect(req.config.responseMimeType).toBe('application/json');
    expect(req.config.responseJsonSchema).toMatchObject({ type: 'object' });
    expect(req.config.responseJsonSchema).not.toHaveProperty('$schema');
    expect(req.config.abortSignal).toBeInstanceOf(AbortSignal);
    expect(mocks.constructedWith[0]).toEqual({ apiKey: 'test-key' });
  });

  it('honours GEMINI_MODEL', async () => {
    vi.stubEnv('GEMINI_MODEL', 'gemini-2.5-flash-lite');
    expect(getGeminiModel()).toBe('gemini-2.5-flash-lite');
    mocks.generateContent.mockResolvedValue({ text: '{"title":"A","score":1}' });
    await call();
    expect(mocks.generateContent.mock.calls[0][0].model).toBe('gemini-2.5-flash-lite');
  });

  it('accepts JSON wrapped in markdown fences', async () => {
    mocks.generateContent.mockResolvedValue({ text: '```json\n{"title":"B","score":5}\n```' });
    await expect(call()).resolves.toEqual({ title: 'B', score: 5 });
  });

  it('rejects broken JSON, empty text, or schema mismatches', async () => {
    mocks.generateContent.mockResolvedValueOnce({ text: '{broken' });
    await expect(call()).rejects.toThrow();
    mocks.generateContent.mockResolvedValueOnce({ text: undefined });
    await expect(call()).rejects.toThrow();
    mocks.generateContent.mockResolvedValueOnce({ text: '{"title":"","score":1}' });
    await expect(call()).rejects.toThrow();
  });

  it('rejects with AiTimeoutError after timeoutMs and aborts the request', async () => {
    let signal: AbortSignal | undefined;
    mocks.generateContent.mockImplementation((req: { config: { abortSignal: AbortSignal } }) => {
      signal = req.config.abortSignal;
      return new Promise(() => {});
    });

    const started = Date.now();
    await expect(call({ timeoutMs: 50 })).rejects.toBeInstanceOf(AiTimeoutError);
    expect(Date.now() - started).toBeLessThan(2_000);
    expect(signal?.aborted).toBe(true);
  });

  it('propagates HTTP errors such as 429 so routes can fall back', async () => {
    mocks.generateContent.mockRejectedValue(Object.assign(new Error('Resource exhausted'), { status: 429 }));
    await expect(call()).rejects.toThrow('Resource exhausted');
  });

  it('works with the shared response schemas (minus isFallback)', async () => {
    mocks.generateContent.mockResolvedValue({
      text: JSON.stringify({
        npcReply: 'Elok bana.',
        katoGrade: 'tepat',
        culturalScore: 90,
        mood: 'happy',
        reputationDelta: 99,
        bonusTipRp: 9_000_000,
        learningNote: 'Kato Mandaki.',
        unlockLoreId: 'lore-rendang',
      }),
    });
    const out = await call({ schema: dialogueResponseSchema.omit({ isFallback: true }) });
    expect(out).toMatchObject({ reputationDelta: 15, bonusTipRp: 150_000 });
  });
});
