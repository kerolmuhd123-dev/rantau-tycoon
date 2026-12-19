import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  INTRO_SEEN_SESSION_KEY,
  PEPATAH_INTRO,
  getIntroTimeline,
  pickPepatah,
  resolveIntroVariant,
  type IntroVariant,
} from '@/components/intro/intro-logic';

describe('resolveIntroVariant', () => {
  it('returns "mati" whenever the setting is off, even with reduced motion', () => {
    for (const seenThisSession of [false, true]) {
      for (const reducedMotion of [false, true]) {
        expect(resolveIntroVariant({ setting: 'mati', seenThisSession, reducedMotion })).toBe('mati');
      }
    }
  });

  it('uses only a short fade when the device prefers reduced motion', () => {
    for (const setting of ['penuh', 'singkat'] as const) {
      for (const seenThisSession of [false, true]) {
        expect(resolveIntroVariant({ setting, seenThisSession, reducedMotion: true })).toBe('fade');
      }
    }
  });

  it('plays the full intro only on the first entry of a browser session', () => {
    expect(resolveIntroVariant({ setting: 'penuh', seenThisSession: false, reducedMotion: false })).toBe(
      'penuh',
    );
    expect(resolveIntroVariant({ setting: 'penuh', seenThisSession: true, reducedMotion: false })).toBe(
      'singkat',
    );
  });

  it('always plays the short version when the setting is "singkat"', () => {
    expect(resolveIntroVariant({ setting: 'singkat', seenThisSession: false, reducedMotion: false })).toBe(
      'singkat',
    );
    expect(resolveIntroVariant({ setting: 'singkat', seenThisSession: true, reducedMotion: false })).toBe(
      'singkat',
    );
  });

  it('uses the documented sessionStorage key', () => {
    expect(INTRO_SEEN_SESSION_KEY).toBe('rantau-intro-seen');
  });
});

describe('getIntroTimeline', () => {
  it('full version lasts about 2.5 s with draw → motif → open phases in order', () => {
    const t = getIntroTimeline('penuh', 'normal');
    expect(t.totalMs).toBe(2500);
    expect(t.phases.map((p) => p.name)).toEqual(['draw', 'motif', 'open']);
    expect(t.phases[0]).toMatchObject({ startMs: 0, endMs: 900 });
    expect(t.phases[1]).toMatchObject({ startMs: 900, endMs: 1600 });
    expect(t.phases[2]).toMatchObject({ startMs: 1600, endMs: 2500 });
  });

  it('short version lasts about 1 s and ends with the door opening', () => {
    const t = getIntroTimeline('singkat', 'normal');
    expect(t.totalMs).toBe(1000);
    expect(t.phases.at(-1)?.name).toBe('open');
    expect(t.phases.some((p) => p.name === 'motif')).toBe(false);
  });

  it('fade lasts 300 ms and "mati" has no duration', () => {
    expect(getIntroTimeline('fade', 'normal').totalMs).toBe(300);
    const off = getIntroTimeline('mati', 'normal');
    expect(off.totalMs).toBe(0);
    expect(off.phases).toEqual([]);
  });

  it('"cepat" halves every duration', () => {
    for (const variant of ['penuh', 'singkat', 'fade'] as IntroVariant[]) {
      const normal = getIntroTimeline(variant, 'normal');
      const fast = getIntroTimeline(variant, 'cepat');
      expect(fast.totalMs).toBe(normal.totalMs / 2);
      fast.phases.forEach((phase, i) => {
        expect(phase.startMs).toBe(normal.phases[i].startMs / 2);
        expect(phase.endMs).toBe(normal.phases[i].endMs / 2);
      });
    }
  });

  it('phases are contiguous, non-overlapping and end at totalMs', () => {
    for (const variant of ['penuh', 'singkat', 'fade'] as IntroVariant[]) {
      const t = getIntroTimeline(variant, 'normal');
      expect(t.phases[0].startMs).toBe(0);
      for (let i = 1; i < t.phases.length; i += 1) {
        expect(t.phases[i].startMs).toBe(t.phases[i - 1].endMs);
      }
      expect(t.phases.at(-1)?.endMs).toBe(t.totalMs);
    }
  });
});

describe('PEPATAH_INTRO', () => {
  it('starts with the merantau proverb and every entry has Minang text and a translation', () => {
    expect(PEPATAH_INTRO.length).toBeGreaterThan(0);
    expect(PEPATAH_INTRO[0].minang).toContain('Karatau madang di hulu');
    expect(PEPATAH_INTRO[0].arti).toContain('Merantaulah dulu');
    for (const p of PEPATAH_INTRO) {
      expect(p.minang.trim().length).toBeGreaterThan(0);
      expect(p.arti.trim().length).toBeGreaterThan(0);
    }
  });

  it('pickPepatah wraps around and never returns undefined', () => {
    expect(pickPepatah(0)).toBe(PEPATAH_INTRO[0]);
    expect(pickPepatah(PEPATAH_INTRO.length)).toBe(PEPATAH_INTRO[0]);
    expect(pickPepatah(-1)).toBeDefined();
  });

  it('intro-logic is pure (no React, DOM or Phaser imports)', () => {
    const src = fs.readFileSync(
      path.resolve(__dirname, '../../src/components/intro/intro-logic.ts'),
      'utf8',
    );
    expect(src).not.toMatch(/from ['"](react|phaser|react-dom)['"]/);
    expect(src).not.toMatch(/\bwindow\b|\bdocument\b/);
  });
});
