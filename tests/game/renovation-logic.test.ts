import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import * as renovationLogic from '@/game/renovation-logic';
import { HOTSPOTS, getHotspotHighlights, hotspotAt, type Rect } from '@/game/renovation-logic';
import { UPGRADE_IDS } from '@/lib/upgrades';

function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

describe('renovation-logic', () => {
  it('stays SSR-safe and engine-free (no phaser import)', () => {
    const src = fs.readFileSync(path.join(process.cwd(), 'src/game/renovation-logic.ts'), 'utf8');
    expect(src).not.toMatch(/from\s+['"]phaser['"]/);
  });

  it('has exactly one hotspot per UpgradeId and removes movement/collision exports', () => {
    expect(HOTSPOTS).toHaveLength(UPGRADE_IDS.length);
    expect(HOTSPOTS.map((h) => h.id).sort()).toEqual([...UPGRADE_IDS].sort());
    for (const h of HOTSPOTS) {
      expect(h.highlight.length).toBeGreaterThan(0);
      expect('points' in h).toBe(false);
    }

    const removedExports = [
      'OWNER_START',
      'WALK_BOUNDS',
      'DOOR_ZONE',
      'COLLIDERS',
      'stepMovement',
      'stepTowards',
      'readMovementInput',
      'isAtDoor',
      'nearestStandPoint',
      'findNearestInteractable',
    ];
    for (const name of removedExports) {
      expect(name in renovationLogic).toBe(false);
    }
  });

  it('recognizes every furniture item (including all 3 tables) and returns null on empty floor', () => {
    const meja = HOTSPOTS.find((h) => h.id === 'meja_kursi')!;
    expect(meja.highlight).toHaveLength(3);

    for (const h of HOTSPOTS) {
      for (const r of h.highlight) {
        const center = { x: r.x + r.w / 2, y: r.y + r.h / 2 };
        expect(hotspotAt(center)).toBe(h.id);
      }
    }

    // Empty floor / wall / doorway areas
    expect(hotspotAt({ x: 480, y: 515 })).toBeNull();
    expect(hotspotAt({ x: 140, y: 450 })).toBeNull();
    expect(hotspotAt({ x: 860, y: 480 })).toBeNull();
    expect(hotspotAt({ x: 40, y: 40 })).toBeNull();
  });

  it('adapts click areas to upgraded sizes without overlapping other furniture', () => {
    // Atap gonjong etalase Lv3 (y=62) dikenali saat owned.etalase = 3, tidak di Lv0
    expect(hotspotAt({ x: 584, y: 65 })).toBeNull();
    expect(hotspotAt({ x: 584, y: 65 }, { etalase: 3 })).toBe('etalase');

    // Permadani songket lantai Lv3 memperluas area klik lantai ke tengah-bawah
    expect(hotspotAt({ x: 440, y: 455 })).toBeNull();
    expect(hotspotAt({ x: 440, y: 455 }, { lantai: 3 })).toBe('lantai');

    // Tidak ada 2 perabot berbeda yang saling tumpang tindih pada level 0..3
    for (const level of [0, 1, 2, 3]) {
      for (let i = 0; i < UPGRADE_IDS.length; i += 1) {
        const rectsA = getHotspotHighlights(UPGRADE_IDS[i], level);
        for (let j = i + 1; j < UPGRADE_IDS.length; j += 1) {
          const rectsB = getHotspotHighlights(UPGRADE_IDS[j], level);
          for (const ra of rectsA) {
            for (const rb of rectsB) {
              expect(
                rectsOverlap(ra, rb),
                `Lv${level}: ${UPGRADE_IDS[i]} overlaps ${UPGRADE_IDS[j]}`,
              ).toBe(false);
            }
          }
        }
      }
    }
  });
});
