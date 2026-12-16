import { describe, it, expect } from 'vitest';
import lore from '../../data/minang-lore.json';
import scenarios from '../../data/scenarios.json';

describe('Minangkabau open reference datasets', () => {
  it('contains exactly 12 unique lore cards covering kuliner (5), kato (4), and mato (3)', () => {
    expect(lore).toHaveLength(12);
    expect(new Set(lore.map((l) => l.id)).size).toBe(12);
    expect(lore.filter((l) => l.category === 'kuliner')).toHaveLength(5);
    expect(lore.filter((l) => l.category === 'kato')).toHaveLength(4);
    expect(lore.filter((l) => l.category === 'mato')).toHaveLength(3);

    for (const item of lore) {
      expect(item.id.trim().length).toBeGreaterThan(3);
      expect(item.title.trim().length).toBeGreaterThan(3);
      expect(item.minangTerm.trim().length).toBeGreaterThan(2);
      expect(item.summary.trim().length).toBeGreaterThan(20);
      expect(item.culturalLesson.trim().length).toBeGreaterThan(15);
      expect(item.sourceRef.trim().length).toBeGreaterThan(3);
    }
  });

  it('maps all 4 CustomerArchetypes 1-to-1 to all 4 Kato Nan Ampek styles with valid lore IDs and dishes', () => {
    const loreIds = new Set(lore.map((l) => l.id));
    const validDishes = new Set([
      'rendang',
      'dendeng',
      'tunjang',
      'ayam_pop',
      'kakap',
    ]);
    const expectedMap = {
      datuak: 'mandaki',
      mahasiswa: 'mandata',
      adik_pelajar: 'manurun',
      sumando: 'malereang',
    } as const;

    expect(scenarios.length).toBeGreaterThanOrEqual(12);
    expect(new Set(scenarios.map((s) => s.id)).size).toBe(scenarios.length);

    for (const [arch, kato] of Object.entries(expectedMap)) {
      const subset = scenarios.filter((s) => s.archetype === arch);
      expect(subset.length).toBeGreaterThanOrEqual(3);
      for (const s of subset) {
        expect(s.expectedKatoStyle).toBe(kato);
        expect(loreIds.has(s.targetLoreId)).toBe(true);
        expect(validDishes.has(s.dishId)).toBe(true);
        expect(s.openingLine.trim().length).toBeGreaterThan(10);
        expect(s.contextHint.trim().length).toBeGreaterThan(10);
        expect(s.quickReplies).toHaveLength(3);
        for (const reply of s.quickReplies) {
          expect(reply.trim().length).toBeGreaterThan(5);
        }
      }
    }

    const coveredDishes = new Set(scenarios.map((s) => s.dishId));
    expect(coveredDishes.size).toBe(5);
  });
});
