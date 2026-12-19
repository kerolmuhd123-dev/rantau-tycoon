import { describe, expect, it } from 'vitest';
import {
  CADANGAN_MODAL_TOKO,
  NO_UPGRADE_EFFECTS,
  UPGRADE_CATALOG,
  UPGRADE_IDS,
  getUpgradeEffects,
  getNextLevelPrice,
  isShopOpen,
  validatePurchase,
} from '@/lib/upgrades';
import type { GameState } from '@/lib/types';

type ShopState = Pick<GameState, 'mode' | 'phase' | 'round' | 'totalRounds' | 'shopVisitsUsed'>;

describe('upgrade catalog', () => {
  it('lists the 6 catalog items with the agreed prices', () => {
    expect([...UPGRADE_IDS]).toEqual(['meja_kursi', 'dapur', 'etalase', 'lampu', 'kipas', 'lantai']);
    expect(UPGRADE_CATALOG.meja_kursi.prices).toEqual([4_000_000, 7_000_000, 11_000_000]);
    expect(UPGRADE_CATALOG.dapur.prices).toEqual([5_000_000, 9_000_000, 14_000_000]);
    expect(UPGRADE_CATALOG.etalase.prices).toEqual([3_000_000, 6_000_000, 10_000_000]);
    expect(UPGRADE_CATALOG.lampu.prices).toEqual([2_000_000, 4_000_000, 7_000_000]);
    expect(UPGRADE_CATALOG.kipas.prices).toEqual([1_500_000, 3_000_000, 5_000_000]);
    expect(UPGRADE_CATALOG.lantai.prices).toEqual([4_000_000, 8_000_000, 12_000_000]);
    expect(CADANGAN_MODAL_TOKO).toBe(2_000_000);
  });

  it('returns the next level price, or null when maxed', () => {
    expect(getNextLevelPrice('meja_kursi', {})).toBe(4_000_000);
    expect(getNextLevelPrice('meja_kursi', { meja_kursi: 1 })).toBe(7_000_000);
    expect(getNextLevelPrice('meja_kursi', { meja_kursi: 2 })).toBe(11_000_000);
    expect(getNextLevelPrice('meja_kursi', { meja_kursi: 3 })).toBeNull();
  });
});

describe('getUpgradeEffects', () => {
  it('has neutral effects without upgrades', () => {
    expect(getUpgradeEffects({})).toEqual(NO_UPGRADE_EFFECTS);
    expect(NO_UPGRADE_EFFECTS).toEqual({
      demandMultiplier: 1,
      portionCapBonus: 0,
      wasteReductionPct: 0,
      reputationPerRound: 0,
      moralePerRound: 0,
    });
  });

  it('sums every owned upgrade', () => {
    const fx = getUpgradeEffects({ meja_kursi: 2, lantai: 3, dapur: 1, etalase: 3, lampu: 2, kipas: 1 });
    expect(fx.demandMultiplier).toBeCloseTo(1 + 0.12 + 0.06, 10);
    expect(fx.portionCapBonus).toBe(25);
    expect(fx.wasteReductionPct).toBeCloseTo(0.45, 10);
    expect(fx.reputationPerRound).toBe(2 + 1);
    expect(fx.moralePerRound).toBe(2);
  });

  it('gives lantai +1 reputation at every level', () => {
    expect(getUpgradeEffects({ lantai: 1 }).reputationPerRound).toBe(1);
    expect(getUpgradeEffects({ lantai: 3 }).reputationPerRound).toBe(1);
    expect(getUpgradeEffects({ lantai: 1 }).demandMultiplier).toBeCloseTo(1.02, 10);
  });
});

describe('validatePurchase', () => {
  it('accepts a purchase that keeps the capital reserve', () => {
    expect(validatePurchase('meja_kursi', {}, 6_000_000)).toEqual({ ok: true, price: 4_000_000, level: 1 });
    expect(validatePurchase('meja_kursi', { meja_kursi: 1 }, 20_000_000)).toEqual({
      ok: true,
      price: 7_000_000,
      level: 2,
    });
  });

  it('rejects when cash is lower than the price', () => {
    const r = validatePurchase('dapur', {}, 3_000_000);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toMatch(/Kas tidak cukup/);
  });

  it('rejects when the capital reserve would be broken', () => {
    const r = validatePurchase('meja_kursi', {}, 5_999_999);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toMatch(/cadangan modal/i);
  });

  it('rejects buying past level 3', () => {
    const r = validatePurchase('kipas', { kipas: 3 }, 100_000_000);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toMatch(/maksimal/i);
  });

  it('rejects an invalid (skipped) owned level instead of skipping ahead', () => {
    const r = validatePurchase('lampu', { lampu: 5 as 3 }, 100_000_000);
    expect(r.ok).toBe(false);
  });
});

describe('isShopOpen', () => {
  const base: ShopState = { mode: 'full', phase: 'morning', round: 2, totalRounds: 10, shopVisitsUsed: 0 };

  it('is closed in round 1 and outside the morning break', () => {
    expect(isShopOpen({ ...base, round: 1 })).toBe(false);
    expect(isShopOpen({ ...base, phase: 'noon' })).toBe(false);
    expect(isShopOpen({ ...base, phase: 'settlement', round: 10 })).toBe(false);
    expect(isShopOpen({ ...base, phase: 'title' })).toBe(false);
  });

  it('Mode Penuh: open once in every round break', () => {
    expect(isShopOpen(base)).toBe(true);
    expect(isShopOpen({ ...base, shopVisitsUsed: 1 })).toBe(false);
    expect(isShopOpen({ ...base, round: 5, shopVisitsUsed: 3 })).toBe(true);
    expect(isShopOpen({ ...base, round: 10, shopVisitsUsed: 8 })).toBe(true);
    expect(isShopOpen({ ...base, round: 10, shopVisitsUsed: 9 })).toBe(false);
  });

  it('Mode Demo Juri: only once, right after round 1', () => {
    const demo: ShopState = { mode: 'demo', phase: 'morning', round: 2, totalRounds: 3, shopVisitsUsed: 0 };
    expect(isShopOpen(demo)).toBe(true);
    expect(isShopOpen({ ...demo, shopVisitsUsed: 1 })).toBe(false);
    expect(isShopOpen({ ...demo, round: 3, shopVisitsUsed: 0 })).toBe(false);
    expect(isShopOpen({ ...demo, round: 3, shopVisitsUsed: 1 })).toBe(false);
  });
});
