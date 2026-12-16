import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(__dirname, '../..');
const read = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');

describe('Tahap A boilerplate, dependency, and contract alignment', () => {
  it('installs Phaser 3 (v3.x) matching all Phaser 3 specs and agent rules', () => {
    const pkg = JSON.parse(read('package.json'));
    const phaserPkg = JSON.parse(read('node_modules/phaser/package.json'));
    expect(pkg.dependencies.phaser).toMatch(/^\^?3\./);
    expect(phaserPkg.version).toMatch(/^3\./);
  });

  it('keeps next.config.ts free of Next 16 cacheComponents / partialPrefetching traps', () => {
    const nextCfg = read('next.config.ts');
    expect(nextCfg).not.toContain('cacheComponents: true');
    expect(nextCfg).not.toContain('partialPrefetching: true');
  });

  it('uses vitest.config.mts with @vitejs/plugin-react and removes vitest.config.ts', () => {
    expect(fs.existsSync(path.join(root, 'vitest.config.mts'))).toBe(true);
    expect(fs.existsSync(path.join(root, 'vitest.config.ts'))).toBe(false);
    const vitestCfg = read('vitest.config.mts');
    expect(vitestCfg).toContain('@vitejs/plugin-react');
    expect(vitestCfg).toContain('react()');
  });

  it('aligns folder ownership, Base UI, Zod v4, and Next 16 warnings across GEMINI.md, SPEC.md, and CREDITS.md', () => {
    const gemini = read('GEMINI.md');
    const spec = read('docs/SPEC.md');
    const credits = read('docs/CREDITS.md');

    expect(gemini).toContain('src/lib/constants.ts');
    expect(gemini).toContain('src/lib/schemas.ts');
    expect(gemini).toContain('src/app/globals.css');
    expect(gemini).toContain('src/components/ui/**');
    expect(gemini).toContain('@base-ui/react');
    expect(gemini).toContain('asChild');
    expect(gemini).toContain('Zod v4');
    expect(gemini).toContain('AGENTS.md');

    expect(spec).not.toMatch(/Role 2.*src\/app\/page\.tsx/);
    expect(spec).toContain('openingLine');

    expect(credits).toContain('@base-ui/react');
    expect(credits).not.toContain('Radix UI');
  });

  it('keeps API_CONTRACT.md aligned on dialogue, event panjar, evaluate gameover, and EventBus phases', () => {
    const api = read('docs/API_CONTRACT.md');
    expect(api).toContain('scenarioId');
    expect(api).toContain('targetLoreId');
    expect(api).toContain('openingLine');
    expect(api).toContain('isGameOver');
    expect(api).toContain('gameOverReason');
    expect(api).toContain('finalDay');
    expect(api).toContain('DecisionLogEntry');
    expect(api).toContain("'title' | 'morning' | 'noon' | 'evening' | 'settlement' | 'gameover'");
    expect(api).toContain('panjarEmployeeId');
  });
});
