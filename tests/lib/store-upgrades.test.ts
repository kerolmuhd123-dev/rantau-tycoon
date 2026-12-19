import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SAVE_VERSION, STORAGE_KEY, computeSettlement, selectEvaluateRequest, useGameStore } from '@/lib/store';
import { createInitialGameState, createSeededRng } from '@/lib/game-engine';
import type { DishId, EventChoice, GameState } from '@/lib/types';

const plan: Record<DishId, number> = { rendang: 30, dendeng: 18, tunjang: 16, ayam_pop: 24, kakap: 12 };
const neutralChoice: EventChoice = {
  id: 'opt-1',
  label: 'Tenang',
  katoHint: 'Kato Mandata',
  effects: { cashDelta: 0, reputationDelta: 0, moraleDelta: 0 },
  outcomeText: 'Aman.',
};

const store = () => useGameStore.getState();

/** Mode Penuh, babak 2 fase pagi (toko terbuka), kas cukup. */
function atShopBreak(cash = 30_000_000) {
  store().startNewGame('full');
  useGameStore.setState({ phase: 'morning', round: 2, day: 10, cash });
}

beforeEach(() => {
  window.localStorage.clear();
  vi.spyOn(Math, 'random').mockReturnValue(0.5);
  store().resetGame();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('store — Toko Perabot', () => {
  it('uses save version 2', () => {
    expect(SAVE_VERSION).toBe(2);
  });

  it('buyUpgrade deducts cash, adds Biaya Investasi Usaha, and logs the purchase', () => {
    atShopBreak();
    const result = store().buyUpgrade('meja_kursi');
    expect(result).toEqual({ ok: true, price: 4_000_000, level: 1 });
    expect(store().cash).toBe(26_000_000);
    expect(store().totalUpgradeCost).toBe(4_000_000);
    expect(store().ownedUpgrades).toEqual({ meja_kursi: 1 });
    expect(store().decisionLog.at(-1)?.summary).toBe('Membeli Meja & Kursi Tambahan Lv1 (Rp 4.000.000)');

    store().buyUpgrade('meja_kursi');
    expect(store().ownedUpgrades.meja_kursi).toBe(2);
    expect(store().totalUpgradeCost).toBe(11_000_000);

    const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? 'null');
    expect(saved.saveVersion).toBe(2);
    expect(saved.state.ownedUpgrades).toEqual({ meja_kursi: 2 });
  });

  it('rejects purchases when cash is short or when no active game is running', () => {
    atShopBreak(5_000_000);
    const r = store().buyUpgrade('dapur');
    expect(r.ok).toBe(false);
    expect(store().cash).toBe(5_000_000);
    expect(store().totalUpgradeCost).toBe(0);

    // Di fase aktif (noon/evening) tetap boleh beli lewat Tata & Dekor Lapau di Lobby
    useGameStore.setState({ phase: 'noon', cash: 30_000_000 });
    expect(store().buyUpgrade('kipas').ok).toBe(true);

    // Di title / settlement / gameover ditolak
    useGameStore.setState({ phase: 'settlement' });
    expect(store().buyUpgrade('lampu').ok).toBe(false);
    useGameStore.setState({ phase: 'title' });
    expect(store().buyUpgrade('lampu').ok).toBe(false);
  });

  it('setEquippedUpgrade lets players switch unlocked visual levels without losing owned bonuses', () => {
    atShopBreak(50_000_000);
    store().buyUpgrade('meja_kursi');
    store().buyUpgrade('meja_kursi');
    expect(store().ownedUpgrades.meja_kursi).toBe(2);
    expect(store().equippedUpgrades.meja_kursi).toBe(2);

    // Bisa ganti ke Lv 1 atau Asli (0), tidak bisa ke Lv 3 yang belum dibeli
    expect(store().setEquippedUpgrade('meja_kursi', 1)).toBe(true);
    expect(store().equippedUpgrades.meja_kursi).toBe(1);
    expect(store().ownedUpgrades.meja_kursi).toBe(2);
    expect(store().setEquippedUpgrade('meja_kursi', 0)).toBe(true);
    expect(store().equippedUpgrades.meja_kursi).toBe(0);
    expect(store().setEquippedUpgrade('meja_kursi', 3)).toBe(false);
    expect(store().equippedUpgrades.meja_kursi).toBe(0);

    // Beli Lv 3 otomatis memasang tampilan Lv 3
    store().buyUpgrade('meja_kursi');
    expect(store().ownedUpgrades.meja_kursi).toBe(3);
    expect(store().equippedUpgrades.meja_kursi).toBe(3);
  });

  it('closeShop still increments shopVisitsUsed during a morning break', () => {
    atShopBreak();
    expect(store().shopVisitsUsed).toBe(0);
    store().closeShop();
    expect(store().shopVisitsUsed).toBe(1);
  });

  it('Biaya Investasi Usaha lowers grossProfit and reaches the evaluate request', () => {
    atShopBreak();
    const before = computeSettlement(store()).grossProfit;
    store().buyUpgrade('lampu');
    const after = computeSettlement(store());
    expect(before - after.grossProfit).toBe(2_000_000);
    expect(after.totalUpgradeCost).toBe(2_000_000);
    expect(selectEvaluateRequest(store()).settlementSummary.grossProfit).toBe(after.grossProfit);
  });

  it('startNewGame resets furniture', () => {
    atShopBreak();
    store().buyUpgrade('kipas');
    store().startNewGame('demo');
    expect(store().ownedUpgrades).toEqual({});
    expect(store().totalUpgradeCost).toBe(0);
    expect(store().shopVisitsUsed).toBe(0);
  });

  it('applies reputation and morale per round from furniture, clamped to 100', () => {
    store().startNewGame('full');
    useGameStore.setState({ ownedUpgrades: { lampu: 3, lantai: 1, kipas: 3 }, reputation: 98, teamMorale: 50 });
    store().submitMorningPlan(plan);
    const repBefore = store().reputation;
    const moraleBefore = store().teamMorale;
    store().finishNoonPhase();
    expect(store().reputation).toBe(Math.min(100, repBefore + 4));
    expect(store().reputation).toBe(100);
    expect(store().teamMorale).toBe(moraleBefore + 6);
  });

  it('meja_kursi makes the round sell more than without furniture', () => {
    const run = (owned: GameState['ownedUpgrades']) => {
      store().startNewGame('full');
      useGameStore.setState({ ownedUpgrades: owned, crowdMultiplier: 1 });
      store().submitMorningPlan({ rendang: 80, dendeng: 60, tunjang: 60, ayam_pop: 70, kakap: 50 });
      return store().finishNoonPhase()?.totalSalesRevenue ?? 0;
    };
    expect(run({ meja_kursi: 3 })).toBeGreaterThan(run({}));
  });

  it('dapur lets the morning plan go above the base portion cap', () => {
    store().startNewGame('full');
    const big = { ...plan, rendang: 170 };
    expect(store().submitMorningPlan(big).ok).toBe(false);
    useGameStore.setState({ ownedUpgrades: { dapur: 1 } });
    expect(store().submitMorningPlan(big).ok).toBe(true);
  });

  it('migrates a version 1 save to version 2', () => {
    const v1State = createInitialGameState('demo', createSeededRng(3)) as Partial<GameState>;
    delete v1State.ownedUpgrades;
    delete v1State.totalUpgradeCost;
    delete v1State.shopVisitsUsed;
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ saveVersion: 1, savedAt: 1, state: { ...v1State, phase: 'noon' } }),
    );
    expect(store().hydrateFromStorage()).toBe(true);
    expect(store().phase).toBe('noon');
    expect(store().ownedUpgrades).toEqual({});
    expect(store().totalUpgradeCost).toBe(0);
    expect(store().shopVisitsUsed).toBe(0);
  });

  it('still recovers from a corrupted save', () => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ saveVersion: 2, state: { ownedUpgrades: 'x' } }));
    expect(store().hydrateFromStorage()).toBe(false);
    expect(store().phase).toBe('title');
  });

  it('keeps the round flow working through the evening into the shop break', () => {
    store().startNewGame('demo');
    store().submitMorningPlan(plan);
    store().finishNoonPhase();
    store().applyEveningChoice(neutralChoice);
    expect(store().phase).toBe('morning');
    expect(store().round).toBe(2);
    expect(store().shopVisitsUsed).toBe(0);
  });
});
