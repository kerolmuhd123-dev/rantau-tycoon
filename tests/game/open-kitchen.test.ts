import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  ETALASE_LV0_RECT,
  getNextKitchenDelivery,
  KITCHEN_COOK_STATIONS,
  KITCHEN_ETALASE_SLOT_X,
  KITCHEN_RUNNER_Y,
  KITCHEN_WINDOW,
} from '@/game/open-kitchen';
import { DISH_IDS } from '@/lib/constants';
import type { DishId } from '@/lib/types';

describe('open-kitchen (glass-window kitchen behind etalase)', () => {
  it('stays SSR-safe with zero phaser imports', () => {
    const src = fs.readFileSync(path.join(process.cwd(), 'src/game/open-kitchen.ts'), 'utf8');
    expect(src).not.toMatch(/from\s+['"]phaser['"]/);
    expect(src).not.toMatch(/import\(\s*['"]phaser['"]\s*\)/);
  });

  it('positions the panoramic kitchen glass window behind and flanking the etalase', () => {
    expect(KITCHEN_WINDOW.x).toBeLessThanOrEqual(ETALASE_LV0_RECT.x);
    expect(KITCHEN_WINDOW.x + KITCHEN_WINDOW.w).toBeGreaterThan(
      ETALASE_LV0_RECT.x + ETALASE_LV0_RECT.w,
    );
    expect(KITCHEN_WINDOW.y).toBeGreaterThanOrEqual(0);
    expect(KITCHEN_WINDOW.x + KITCHEN_WINDOW.w).toBeLessThanOrEqual(960);
    expect(KITCHEN_WINDOW.y + KITCHEN_WINDOW.h).toBeLessThanOrEqual(540);

    // Seluruh 5 slot lauk etalase berada di dalam bentang horizontal jendela dapur
    for (const dishId of DISH_IDS) {
      const slotX = KITCHEN_ETALASE_SLOT_X[dishId];
      expect(slotX).toBeGreaterThan(KITCHEN_WINDOW.x);
      expect(slotX).toBeLessThan(KITCHEN_WINDOW.x + KITCHEN_WINDOW.w);
    }
  });

  it('keeps all cooking stations, stoves, and runner walkway inside the glass window', () => {
    expect(KITCHEN_COOK_STATIONS.length).toBeGreaterThanOrEqual(3);
    expect(KITCHEN_RUNNER_Y).toBeGreaterThan(KITCHEN_WINDOW.y);
    expect(KITCHEN_RUNNER_Y).toBeLessThan(KITCHEN_WINDOW.y + KITCHEN_WINDOW.h);

    for (const st of KITCHEN_COOK_STATIONS) {
      expect(st.cookX).toBeGreaterThan(KITCHEN_WINDOW.x);
      expect(st.cookX).toBeLessThan(KITCHEN_WINDOW.x + KITCHEN_WINDOW.w);
      expect(st.cookY).toBeGreaterThan(KITCHEN_WINDOW.y);
      expect(st.cookY).toBeLessThan(KITCHEN_WINDOW.y + KITCHEN_WINDOW.h);
      expect(st.stoveX).toBeGreaterThan(KITCHEN_WINDOW.x);
      expect(st.stoveX).toBeLessThan(KITCHEN_WINDOW.x + KITCHEN_WINDOW.w);
      expect(st.pickupX).toBeGreaterThan(KITCHEN_WINDOW.x);
      expect(st.pickupX).toBeLessThan(KITCHEN_WINDOW.x + KITCHEN_WINDOW.w);
    }
  });

  it('rotates runner deliveries across all 5 dishes and prioritizes active menu dishes', () => {
    const seen = new Set<DishId>();
    for (let turn = 0; turn < 5; turn += 1) {
      const step = getNextKitchenDelivery(turn);
      seen.add(step.dishId);
      expect(step.dropoffX).toBe(KITCHEN_ETALASE_SLOT_X[step.dishId]);
      expect(step.walkY).toBe(KITCHEN_RUNNER_Y);
    }
    expect([...seen].sort()).toEqual([...DISH_IDS].sort());

    // Bila hanya rendang & ayam_pop yang dimasak hari ini, pengantar fokus mengantar keduanya
    const onlyTwo: DishId[] = ['rendang', 'ayam_pop'];
    for (let turn = 0; turn < 6; turn += 1) {
      const step = getNextKitchenDelivery(turn, onlyTwo);
      expect(onlyTwo).toContain(step.dishId);
    }
  });

  it('keeps upgraded etalase glass semi-transparent so the open kitchen stays visible', () => {
    const src = fs.readFileSync(path.join(process.cwd(), 'src/game/upgrade-textures.ts'), 'utf8');
    expect(src).toMatch(/fillStyle\(glassFill,\s*0\.\d+\)/);
  });
});
