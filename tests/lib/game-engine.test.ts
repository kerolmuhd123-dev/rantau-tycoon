import { describe, it, expect } from 'vitest';
import {
  applyDialogueResult,
  applyEventChoice,
  calculateDailyIngredientCost,
  calculateDishHpp,
  checkGameOver,
  createInitialGameState,
  createSeededRng,
  findHighestPriceIngredient,
  findHighestWasteDish,
  generateCrowdMultiplier,
  generateMarketPrices,
  getBaselineRegularCustomerCount,
  getBaselineReputationDemandImpactPct,
  getDaysInRound,
  getReputationTrafficLevel,
  simulateRollingRound,
  validateDailyPlan,
} from '@/lib/game-engine';
import { calculateMatoSettlement } from '@/lib/mato-calc';
import {
  DISH_IDS,
  INGREDIENTS,
  INGREDIENT_IDS,
  MAX_PORTIONS_PER_DISH,
  STARTING_CASH,
} from '@/lib/constants';
import type { DialogueResponse, DishId, IngredientPriceMap } from '@/lib/types';

const basePrices: IngredientPriceMap = {
  cabai: INGREDIENTS.cabai.basePrice,
  daging: INGREDIENTS.daging.basePrice,
  kelapa: INGREDIENTS.kelapa.basePrice,
  ayam_ikan: INGREDIENTS.ayam_ikan.basePrice,
};

/** Rencana ±Rp 1.222.000/hari pada harga dasar (Review Focus #2). */
const demoPlan: Record<DishId, number> = {
  rendang: 30,
  dendeng: 18,
  tunjang: 16,
  ayam_pop: 24,
  kakap: 12,
};

const uniformPlan = (n: number) =>
  Object.fromEntries(DISH_IDS.map((d) => [d, n])) as Record<DishId, number>;

describe('market & HPP', () => {
  it('generateMarketPrices stays inside SPEC ranges and is deterministic for a seeded rng', () => {
    for (let round = 1; round <= 10; round++) {
      const prices = generateMarketPrices(round);
      for (const id of INGREDIENT_IDS) {
        expect(prices[id]).toBeGreaterThanOrEqual(INGREDIENTS[id].minPrice);
        expect(prices[id]).toBeLessThanOrEqual(INGREDIENTS[id].maxPrice);
        expect(Number.isInteger(prices[id])).toBe(true);
      }
    }
    expect(generateMarketPrices(3, createSeededRng(42))).toEqual(
      generateMarketPrices(3, createSeededRng(42)),
    );
    expect(generateMarketPrices(1, () => 0).cabai).toBe(INGREDIENTS.cabai.minPrice);
    expect(generateMarketPrices(1, () => 0.999999).cabai).toBe(INGREDIENTS.cabai.maxPrice);
  });

  it('generateCrowdMultiplier stays between 0.85 and 1.2', () => {
    expect(generateCrowdMultiplier(() => 0)).toBe(0.85);
    expect(generateCrowdMultiplier(() => 0.999999)).toBe(1.2);
  });

  it('calculateDishHpp returns integer HPP and margin', () => {
    expect(calculateDishHpp('rendang', basePrices)).toEqual({
      hpp: 13_200,
      marginRp: 10_800,
      marginPct: 45,
    });
    expect(calculateDishHpp('ayam_pop', basePrices).hpp).toBe(10_200);
  });

  it('calculateDailyIngredientCost sums HPP x portions', () => {
    expect(calculateDailyIngredientCost(demoPlan, basePrices)).toBe(1_222_000);
  });

  it('findHighestPriceIngredient picks the ingredient priced highest within its own range', () => {
    expect(
      findHighestPriceIngredient({ cabai: 85_000, daging: 130_000, kelapa: 9_000, ayam_ikan: 33_000 }),
    ).toBe('cabai');
    expect(
      findHighestPriceIngredient({ cabai: 41_000, daging: 159_000, kelapa: 9_000, ayam_ikan: 33_000 }),
    ).toBe('daging');
  });

  it('getDaysInRound follows MODE_CONFIG', () => {
    expect(getDaysInRound('full', 1)).toBe(10);
    expect(getDaysInRound('demo', 1)).toBe(33);
    expect(getDaysInRound('demo', 3)).toBe(34);
  });
});

describe('validateDailyPlan & simulateRollingRound', () => {
  it('test_demo_mode_33_days_rolls_daily_without_turn1_bankruptcy', () => {
    const validation = validateDailyPlan(demoPlan, basePrices, STARTING_CASH);
    expect(validation).toEqual({ valid: true, dailyIngredientCost: 1_222_000 });

    const summary = simulateRollingRound({
      portions: demoPlan,
      prices: basePrices,
      daysInRound: 33,
      reputation: 50,
      teamMorale: 75,
      crowdMultiplier: 1,
      startingCash: STARTING_CASH,
    });
    expect(summary.daysInRound).toBe(33);
    expect(summary.endingCash).toBeGreaterThan(0);
    expect(summary.endingCash).toBeGreaterThan(STARTING_CASH);
    expect(summary.totalFixedOpsCost).toBe(33 * 220_000);
    expect(summary.endingCash).toBe(
      STARTING_CASH + summary.totalSalesRevenue - summary.totalIngredientCost - summary.totalFixedOpsCost,
    );
  });

  it('test_daily_plan_exceeding_cash_is_rejected', () => {
    const huge = uniformPlan(1_000);
    const result = validateDailyPlan(huge, basePrices, STARTING_CASH);
    expect(calculateDailyIngredientCost(huge, basePrices)).toBeGreaterThan(15_000_000);
    expect(result.valid).toBe(false);
    expect(result.error).toMatch(/modal/i);
  });

  it('rejects negative, fractional, empty, or over-cap portions', () => {
    expect(validateDailyPlan({ ...demoPlan, rendang: -1 }, basePrices, STARTING_CASH).valid).toBe(false);
    expect(validateDailyPlan({ ...demoPlan, rendang: 2.5 }, basePrices, STARTING_CASH).valid).toBe(false);
    expect(validateDailyPlan(uniformPlan(0), basePrices, STARTING_CASH).valid).toBe(false);
    expect(
      validateDailyPlan({ ...demoPlan, kakap: MAX_PORTIONS_PER_DISH + 1 }, basePrices, STARTING_CASH).valid,
    ).toBe(false);
  });

  it('test_morale_modifier_affects_demand', () => {
    const base = {
      portions: uniformPlan(MAX_PORTIONS_PER_DISH),
      prices: basePrices,
      daysInRound: 10,
      reputation: 50,
      crowdMultiplier: 1,
      startingCash: 100_000_000,
    };
    const happy = simulateRollingRound({ ...base, teamMorale: 80 });
    const tired = simulateRollingRound({ ...base, teamMorale: 30 });
    const sold = (s: typeof happy) => DISH_IDS.reduce((sum, d) => sum + s.soldPortions[d], 0);
    expect(sold(happy)).toBeGreaterThan(sold(tired));
    expect(happy.totalSalesRevenue).toBeGreaterThan(tired.totalSalesRevenue);
  });

  it('records unsold portions as food waste', () => {
    const s = simulateRollingRound({
      portions: uniformPlan(MAX_PORTIONS_PER_DISH),
      prices: basePrices,
      daysInRound: 10,
      reputation: 50,
      teamMorale: 75,
      crowdMultiplier: 1,
      startingCash: 100_000_000,
    });
    for (const d of DISH_IDS) {
      expect(s.cookedPortions[d]).toBe(s.soldPortions[d] + s.wastedPortions[d]);
    }
    expect(s.foodWastePortions).toBe(DISH_IDS.reduce((sum, d) => sum + s.wastedPortions[d], 0));
    expect(s.foodWastePortions).toBeGreaterThan(0);
    expect(findHighestWasteDish(s)).not.toBeNull();
  });

  it('cooks only what the cash can buy when the till runs dry, without throwing', () => {
    const s = simulateRollingRound({
      portions: demoPlan,
      prices: basePrices,
      daysInRound: 33,
      reputation: 50,
      teamMorale: 75,
      crowdMultiplier: 1,
      startingCash: 300_000,
    });
    expect(s.cookedPortions.rendang).toBeLessThan(demoPlan.rendang * 33);
    expect(Number.isInteger(s.endingCash)).toBe(true);
  });

  it('is fully deterministic for identical input', () => {
    const input = {
      portions: demoPlan,
      prices: basePrices,
      daysInRound: 34,
      reputation: 63,
      teamMorale: 55,
      crowdMultiplier: 1.1,
      startingCash: 9_000_000,
    };
    expect(simulateRollingRound(input)).toEqual(simulateRollingRound(input));
  });

  it('maps reputation monotonically to traffic level, baseline regular customer count, and demand impact', () => {
    expect(getReputationTrafficLevel(10)).toBe('sepi');
    expect(getReputationTrafficLevel(34)).toBe('sepi');
    expect(getReputationTrafficLevel(35)).toBe('normal');
    expect(getReputationTrafficLevel(50)).toBe('normal');
    expect(getReputationTrafficLevel(69)).toBe('normal');
    expect(getReputationTrafficLevel(70)).toBe('ramai');
    expect(getReputationTrafficLevel(95)).toBe('ramai');

    expect(getBaselineRegularCustomerCount(10)).toBe(0);
    expect(getBaselineRegularCustomerCount(28)).toBe(1);
    expect(getBaselineRegularCustomerCount(50)).toBe(3);
    expect(getBaselineRegularCustomerCount(75)).toBe(5);
    expect(getBaselineRegularCustomerCount(95)).toBe(7);

    // Monoton naik dari reputasi 0 ke 100
    for (let rep = 0; rep < 100; rep += 5) {
      expect(getBaselineRegularCustomerCount(rep + 5)).toBeGreaterThanOrEqual(
        getBaselineRegularCustomerCount(rep),
      );
      expect(getBaselineReputationDemandImpactPct(rep + 5)).toBeGreaterThanOrEqual(
        getBaselineReputationDemandImpactPct(rep),
      );
    }

    expect(getBaselineReputationDemandImpactPct(15)).toBeLessThan(0);
    expect(getBaselineReputationDemandImpactPct(50)).toBe(0);
    expect(getBaselineReputationDemandImpactPct(85)).toBeGreaterThan(0);
  });

  it('applies clamped aiDemandImpactPct deterministically inside simulateRollingRound', () => {
    const base = {
      portions: uniformPlan(MAX_PORTIONS_PER_DISH),
      prices: basePrices,
      daysInRound: 10,
      reputation: 50,
      teamMorale: 75,
      crowdMultiplier: 1,
      startingCash: 100_000_000,
    };
    const neutral = simulateRollingRound(base);
    const quiet = simulateRollingRound({ ...base, aiDemandImpactPct: -20 });
    const busy = simulateRollingRound({ ...base, aiDemandImpactPct: 20 });
    const extremeLow = simulateRollingRound({ ...base, aiDemandImpactPct: -999 });
    const extremeHigh = simulateRollingRound({ ...base, aiDemandImpactPct: 999 });

    const sold = (s: typeof neutral) => DISH_IDS.reduce((sum, d) => sum + s.soldPortions[d], 0);
    expect(sold(quiet)).toBeLessThan(sold(neutral));
    expect(sold(busy)).toBeGreaterThan(sold(neutral));
    expect(quiet.totalSalesRevenue).toBeLessThan(neutral.totalSalesRevenue);
    expect(busy.totalSalesRevenue).toBeGreaterThan(neutral.totalSalesRevenue);
    // Clamping ketat [-20, +20] mencegah angka AI ekstrem merusak ekonomi
    expect(extremeLow).toEqual(quiet);
    expect(extremeHigh).toEqual(busy);
  });
});

describe('applyEventChoice / applyDialogueResult / checkGameOver', () => {
  const freshState = () => createInitialGameState('demo', createSeededRng(7));

  it('test_panjar_deducts_cash_separately_and_excludes_from_gross_profit', () => {
    const before = { ...freshState(), round: 1, day: 33 };
    const after = applyEventChoice(before, {
      cashDelta: 0,
      reputationDelta: 0,
      moraleDelta: 0,
      panjarEmployeeId: 'rian',
      panjarAmount: 500_000,
      panjarReason: 'Biaya kuliah adik',
    });

    expect(after.cash).toBe(before.cash - 500_000);
    expect(after.totalOtherNetRp).toBe(before.totalOtherNetRp);
    const rian = after.employees.find((e) => e.id === 'rian')!;
    expect(rian.panjarHistory).toEqual([
      { round: 1, day: 33, amount: 500_000, reason: 'Biaya kuliah adik' },
    ]);
    // State lama tidak termutasi.
    expect(before.employees.find((e) => e.id === 'rian')!.panjarHistory).toEqual([]);

    const settle = (s: typeof before) =>
      calculateMatoSettlement({
        totalSalesRevenue: 80_000_000,
        totalIngredientCost: 40_000_000,
        totalFixedOpsCost: 22_000_000,
        totalOtherNetRp: s.totalOtherNetRp,
        employees: s.employees,
      });
    expect(settle(after).grossProfit).toBe(settle(before).grossProfit);
    expect(settle(after).zakatAmount).toBe(settle(before).zakatAmount);
    const rianSettled = settle(after).employees.find((e) => e.id === 'rian')!;
    expect(rianSettled.netTakeHome).toBe(rianSettled.grossEntitlement - 500_000);
  });

  it('applies cashDelta to cash AND totalOtherNetRp, clamps stats to [0, 100], unlocks lore once', () => {
    const before = { ...freshState(), reputation: 95, teamMorale: 10 };
    const after = applyEventChoice(before, {
      cashDelta: 999_999_999,
      reputationDelta: 15,
      moraleDelta: -15,
      unlockLoreId: 'lore-zakat-abs',
    });
    expect(after.cash).toBe(before.cash + 2_000_000);
    expect(after.totalOtherNetRp).toBe(before.totalOtherNetRp + 2_000_000);
    expect(after.reputation).toBe(100);
    expect(after.teamMorale).toBe(0);
    expect(after.unlockedLoreIds).toEqual(['lore-zakat-abs']);

    const again = applyEventChoice(after, {
      cashDelta: 0,
      reputationDelta: 0,
      moraleDelta: 0,
      unlockLoreId: 'lore-zakat-abs',
    });
    expect(again.unlockedLoreIds).toEqual(['lore-zakat-abs']);
  });

  it('applyDialogueResult adds the tip to cash and gross profit and tracks Kato accuracy', () => {
    const result: DialogueResponse = {
      isFallback: false,
      npcReply: 'Elok bana.',
      katoGrade: 'tepat',
      culturalScore: 90,
      mood: 'happy',
      reputationDelta: 10,
      bonusTipRp: 100_000,
      learningNote: 'Kato Mandaki untuk yang dituakan.',
      unlockLoreId: 'lore-rendang',
    };
    const before = freshState();
    const after = applyDialogueResult(before, result);
    expect(after.cash).toBe(before.cash + 100_000);
    expect(after.totalOtherNetRp).toBe(before.totalOtherNetRp + 100_000);
    expect(after.reputation).toBe(before.reputation + 10);
    expect(after.katoCorrectCount).toBe(1);
    expect(after.katoTotalCount).toBe(1);
    expect(after.unlockedLoreIds).toContain('lore-rendang');

    const wrong = applyDialogueResult(after, { ...result, katoGrade: 'keliru', unlockLoreId: null });
    expect(wrong.katoCorrectCount).toBe(1);
    expect(wrong.katoTotalCount).toBe(2);
  });

  it('checkGameOver reports cash < 0, reputation <= 0, or morale <= 0', () => {
    const s = freshState();
    expect(checkGameOver(s)).toBeNull();
    expect(checkGameOver({ ...s, cash: -1 })).toBe('cash');
    expect(checkGameOver({ ...s, cash: 0 })).toBeNull();
    expect(checkGameOver({ ...s, reputation: 0 })).toBe('reputation');
    expect(checkGameOver({ ...s, teamMorale: 0 })).toBe('morale');
  });

  it('createInitialGameState sets up a clean round 1 for the chosen mode', () => {
    const s = createInitialGameState('full', createSeededRng(1));
    expect(s).toMatchObject({
      mode: 'full',
      phase: 'morning',
      round: 1,
      totalRounds: 10,
      day: 0,
      cash: 15_000_000,
      reputation: 50,
      teamMorale: 75,
      ownerSharePct: 50,
      settlement: null,
      gameOverReason: null,
    });
    expect(s.employees.reduce((sum, e) => sum + e.mato, 0)).toBe(16);
  });
});
