import { describe, expect, it } from 'vitest';
import { INITIAL_EMPLOYEES, MAX_PORTIONS_PER_DISH } from '@/lib/constants';
import {
  calculateDailyDemand,
  createDefaultDailyPlan,
  createInitialGameState,
  createSeededRng,
  generateMarketPrices,
  simulateRollingRound,
  validateDailyPlan,
  type SimulateRoundInput,
} from '@/lib/game-engine';
import { calculateMatoSettlement } from '@/lib/mato-calc';
import { getUpgradeEffects, NO_UPGRADE_EFFECTS } from '@/lib/upgrades';
import type { DishId } from '@/lib/types';

const prices = generateMarketPrices(1, createSeededRng(7));

function baseInput(overrides: Partial<SimulateRoundInput> = {}): SimulateRoundInput {
  return {
    portions: createDefaultDailyPlan(),
    prices,
    daysInRound: 10,
    reputation: 50,
    teamMorale: 60,
    crowdMultiplier: 1,
    startingCash: 15_000_000,
    ...overrides,
  };
}

const generousPlan = (): Record<DishId, number> => ({
  rendang: 60,
  dendeng: 40,
  tunjang: 40,
  ayam_pop: 50,
  kakap: 30,
});

describe('engine with furniture upgrades', () => {
  it('is identical to the old engine without upgrades', () => {
    const without = simulateRollingRound(baseInput());
    const explicit = simulateRollingRound(baseInput({ upgradeEffects: NO_UPGRADE_EFFECTS }));
    expect(explicit).toEqual(without);

    const ctx = { reputation: 50, teamMorale: 60, crowdMultiplier: 1, dayIndex: 3 };
    expect(calculateDailyDemand('rendang', { ...ctx, demandMultiplier: 1 })).toBe(
      calculateDailyDemand('rendang', ctx),
    );
  });

  it('meja_kursi Lv1 raises daily demand and sales', () => {
    const ctx = { reputation: 50, teamMorale: 60, crowdMultiplier: 1, dayIndex: 6 };
    const fx = getUpgradeEffects({ meja_kursi: 1 });
    expect(calculateDailyDemand('rendang', { ...ctx, demandMultiplier: fx.demandMultiplier })).toBeGreaterThan(
      calculateDailyDemand('rendang', ctx),
    );

    const plan = generousPlan();
    const without = simulateRollingRound(baseInput({ portions: plan }));
    const withTables = simulateRollingRound(baseInput({ portions: plan, upgradeEffects: fx }));
    expect(withTables.totalSalesRevenue).toBeGreaterThan(without.totalSalesRevenue);
    expect(withTables.totalIngredientCost).toBe(without.totalIngredientCost);
  });

  it('dapur raises the per-dish portion cap used by validateDailyPlan', () => {
    const plan = { ...createDefaultDailyPlan(), rendang: MAX_PORTIONS_PER_DISH + 20 };
    expect(validateDailyPlan(plan, prices, 100_000_000).valid).toBe(false);
    const bonus = getUpgradeEffects({ dapur: 1 }).portionCapBonus;
    expect(validateDailyPlan(plan, prices, 100_000_000, bonus).valid).toBe(true);

    const over = { ...createDefaultDailyPlan(), rendang: MAX_PORTIONS_PER_DISH + 26 };
    const r = validateDailyPlan(over, prices, 100_000_000, bonus);
    expect(r.valid).toBe(false);
    expect(r.error).toContain(String(MAX_PORTIONS_PER_DISH + 25));
  });

  it('etalase lowers food waste without adding money', () => {
    const plan = generousPlan();
    const without = simulateRollingRound(baseInput({ portions: plan }));
    const withShowcase = simulateRollingRound(
      baseInput({ portions: plan, upgradeEffects: getUpgradeEffects({ etalase: 2 }) }),
    );
    expect(without.foodWastePortions).toBeGreaterThan(0);
    expect(withShowcase.foodWastePortions).toBeLessThan(without.foodWastePortions);
    expect(withShowcase.foodWastePortions).toBeGreaterThanOrEqual(Math.floor(without.foodWastePortions * 0.7) - 10);
    expect(withShowcase.totalSalesRevenue).toBe(without.totalSalesRevenue);
    expect(withShowcase.endingCash).toBe(without.endingCash);
    expect(withShowcase.soldPortions).toEqual(without.soldPortions);
  });

  it('new games start without furniture', () => {
    const s = createInitialGameState('full', createSeededRng(1));
    expect(s.ownedUpgrades).toEqual({});
    expect(s.totalUpgradeCost).toBe(0);
    expect(s.shopVisitsUsed).toBe(0);
  });
});

describe('mato-calc with Biaya Investasi Usaha', () => {
  const employees = structuredClone(INITIAL_EMPLOYEES);
  const pnl = {
    totalSalesRevenue: 120_000_000,
    totalIngredientCost: 40_000_000,
    totalFixedOpsCost: 22_000_000,
    totalOtherNetRp: 2_000_000,
    employees,
  };

  it('subtracts totalUpgradeCost from grossProfit and zakat follows', () => {
    const base = calculateMatoSettlement(pnl);
    const invested = calculateMatoSettlement({ ...pnl, totalUpgradeCost: 10_000_000 });
    expect(base.grossProfit - invested.grossProfit).toBe(10_000_000);
    expect(base.zakatAmount - invested.zakatAmount).toBe(250_000);
    expect(invested.totalUpgradeCost).toBe(10_000_000);
    expect(base.totalUpgradeCost).toBe(0);
    expect(invested.valuePerMato).toBeLessThan(base.valuePerMato);
  });

  it('still keeps panjar out of grossProfit and zakat', () => {
    const withPanjar = structuredClone(INITIAL_EMPLOYEES);
    withPanjar[2].panjarHistory.push({ round: 1, day: 10, amount: 500_000, reason: 'adik sakit' });
    const a = calculateMatoSettlement({ ...pnl, totalUpgradeCost: 10_000_000 });
    const b = calculateMatoSettlement({ ...pnl, employees: withPanjar, totalUpgradeCost: 10_000_000 });
    expect(b.grossProfit).toBe(a.grossProfit);
    expect(b.zakatAmount).toBe(a.zakatAmount);
    expect(b.employees[2].netTakeHome).toBe(a.employees[2].netTakeHome - 500_000);
  });
});
