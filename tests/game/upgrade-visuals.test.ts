import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { HOTSPOTS, type Rect } from '@/game/renovation-logic';
import {
  UPGRADE_VISUAL_SPECS,
  getUpgradeLevelSpec,
  getVisualLayers,
} from '@/game/upgrade-visuals';
import { UPGRADE_IDS } from '@/lib/upgrades';
import type { UpgradeLevel } from '@/lib/types';

function rectContains(outer: Rect, inner: Rect): boolean {
  return (
    outer.x <= inner.x &&
    outer.y <= inner.y &&
    outer.x + outer.w >= inner.x + inner.w &&
    outer.y + outer.h >= inner.y + inner.h
  );
}

describe('upgrade-visuals (pure data spec for furniture levels 1..3)', () => {
  it('stays SSR-safe and engine-free (no phaser import)', () => {
    const src = fs.readFileSync(path.join(process.cwd(), 'src/game/upgrade-visuals.ts'), 'utf8');
    expect(src).not.toMatch(/from\s+['"]phaser['"]/);
    expect(src).not.toMatch(/import\(\s*['"]phaser['"]\s*\)/);
  });

  it('defines specs for every UpgradeId at levels 1, 2, 3 and returns null for level 0', () => {
    const levels: UpgradeLevel[] = [1, 2, 3];
    for (const id of UPGRADE_IDS) {
      expect(getUpgradeLevelSpec(id, 0)).toBeNull();
      expect(getUpgradeLevelSpec(id, -1)).toBeNull();
      expect(getUpgradeLevelSpec(id, 4)).toBeNull();
      for (const level of levels) {
        const spec = getUpgradeLevelSpec(id, level);
        expect(spec).not.toBeNull();
        expect(spec).toBe(UPGRADE_VISUAL_SPECS[id][level]);
        expect(spec!.upgradeId).toBe(id);
        expect(spec!.level).toBe(level);
        expect(spec!.overrideFile).toBe(`${id}-lv${level}.png`);
        expect(spec!.layers.length).toBeGreaterThan(0);
      }
    }
  });

  it('ensures coverRect completely covers all original furniture highlights', () => {
    const levels: UpgradeLevel[] = [1, 2, 3];
    for (const id of UPGRADE_IDS) {
      const hotspot = HOTSPOTS.find((h) => h.id === id);
      expect(hotspot, `hotspot missing for ${id}`).toBeDefined();
      for (const level of levels) {
        const spec = UPGRADE_VISUAL_SPECS[id][level];
        for (const origRect of hotspot!.highlight) {
          expect(
            rectContains(spec.coverRect, origRect),
            `${id} lv${level} coverRect must cover original highlight`,
          ).toBe(true);
        }
        expect(spec.coverRects).toHaveLength(hotspot!.highlight.length);
        hotspot!.highlight.forEach((origRect, idx) => {
          expect(
            rectContains(spec.coverRects[idx], origRect),
            `${id} lv${level} coverRects[${idx}] must cover highlight[${idx}]`,
          ).toBe(true);
        });
      }
    }
  });

  it('uses distinct, non-duplicate textureKeys across all upgrades and levels', () => {
    const seen = new Set<string>();
    const levels: UpgradeLevel[] = [1, 2, 3];
    for (const id of UPGRADE_IDS) {
      const perItem = new Set<string>();
      for (const level of levels) {
        const key = UPGRADE_VISUAL_SPECS[id][level].textureKey;
        expect(key.length).toBeGreaterThan(0);
        expect(perItem.has(key), `duplicate key within ${id}: ${key}`).toBe(false);
        expect(seen.has(key), `duplicate global key: ${key}`).toBe(false);
        perItem.add(key);
        seen.add(key);
      }
    }
    expect(seen.size).toBe(UPGRADE_IDS.length * 3);
  });

  it('returns empty layers for {} and only lampu Lv2 layers for { lampu: 2 }', () => {
    expect(getVisualLayers({})).toEqual([]);
    expect(getVisualLayers({ lampu: 0 as never })).toEqual([]);

    const lampu2 = getVisualLayers({ lampu: 2 });
    expect(lampu2.length).toBeGreaterThan(0);
    expect(lampu2.every((layer) => layer.upgradeId === 'lampu' && layer.level === 2)).toBe(true);
    expect(lampu2[0].textureKey).toBe(UPGRADE_VISUAL_SPECS.lampu[2].textureKey);
    expect(lampu2[0].placement.depthMode).toBe('ceiling');
  });

  it('places meja_kursi across all 3 table groups with y-sorting and sets expected animations', () => {
    const meja1 = getVisualLayers({ meja_kursi: 1 });
    expect(meja1).toHaveLength(3);
    expect(meja1.every((l) => l.placement.depthMode === 'ysort')).toBe(true);

    expect(UPGRADE_VISUAL_SPECS.dapur[2].animations).toContain('steam');
    expect(UPGRADE_VISUAL_SPECS.dapur[3].animations).toContain('steam');
    expect(UPGRADE_VISUAL_SPECS.etalase[1].animations).toContain('shine');
    expect(UPGRADE_VISUAL_SPECS.etalase[2].animations).toContain('shine');
    expect(UPGRADE_VISUAL_SPECS.etalase[3].animations).toContain('shine');
    expect(UPGRADE_VISUAL_SPECS.kipas[1].animations).toContain('spin');
    expect(UPGRADE_VISUAL_SPECS.kipas[2].animations).toContain('spin');
    expect(UPGRADE_VISUAL_SPECS.kipas[3].animations).toContain('spin');
    expect(UPGRADE_VISUAL_SPECS.kipas[3].animations).toContain('sway');
    expect(UPGRADE_VISUAL_SPECS.lampu[3].roomTint).toBeDefined();
    expect(UPGRADE_VISUAL_SPECS.lantai[1].layers[0].placement.depthMode).toBe('background');
  });
});
