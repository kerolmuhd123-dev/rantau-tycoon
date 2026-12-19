import { describe, it, expect, beforeEach, afterEach, vi, expectTypeOf } from 'vitest';
import type { z } from 'zod';
import {
  useGameStore,
  SAVE_VERSION,
  STORAGE_KEY,
  hasSavedGame,
  persistedGameStateSchema,
  selectEventRequest,
  selectEvaluateRequest,
} from '@/lib/store';
import { eventRequestSchema, evaluateRequestSchema } from '@/lib/schemas';
import { STARTING_CASH } from '@/lib/constants';
import type { DialogueResponse, DishId, EventChoice, EventResponse, GameState } from '@/lib/types';

const plan: Record<DishId, number> = {
  rendang: 30,
  dendeng: 18,
  tunjang: 16,
  ayam_pop: 24,
  kakap: 12,
};

const neutralChoice = (id = 'opt-1', effects: Partial<EventChoice['effects']> = {}): EventChoice => ({
  id,
  label: `Pilihan ${id}`,
  katoHint: 'Kato Mandata',
  effects: { cashDelta: 0, reputationDelta: 0, moraleDelta: 0, ...effects },
  outcomeText: 'Lapau kembali tenang.',
});

const sampleEvent = (title = 'Harga Cabai Naik'): EventResponse => ({
  isFallback: true,
  title,
  narrative: 'Harga lado di Pasar Raya naik tajam.',
  culturalContext: 'Pedagang Minang menyesuaikan menu dengan musim.',
  category: 'pasar',
  choices: [neutralChoice('opt-1'), neutralChoice('opt-2'), neutralChoice('opt-3')],
});

const store = () => useGameStore.getState();
const savedPayload = () => JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? 'null');

beforeEach(() => {
  window.localStorage.clear();
  vi.spyOn(Math, 'random').mockReturnValue(0.5);
  store().resetGame();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('useGameStore', () => {
  it('starts on the title screen without touching localStorage', () => {
    expect(store().phase).toBe('title');
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
    expect(hasSavedGame()).toBe(false);
  });

  it('test_start_demo_mode_initializes_3_rounds_and_persists_to_localStorage', () => {
    store().startNewGame('demo');
    const s = store();
    expect(s.mode).toBe('demo');
    expect(s.totalRounds).toBe(3);
    expect(s.round).toBe(1);
    expect(s.phase).toBe('morning');
    expect(s.cash).toBe(STARTING_CASH);

    const saved = savedPayload();
    expect(saved.saveVersion).toBe(SAVE_VERSION);
    expect(saved.state.mode).toBe('demo');
    expect(saved.state.totalRounds).toBe(3);
    expect(typeof saved.state.startNewGame).toBe('undefined');
    expect(hasSavedGame()).toBe(true);
  });

  it('submitMorningPlan rejects a plan the cash cannot cover and stays in the morning', () => {
    store().startNewGame('demo');
    useGameStore.setState({ cash: 100_000 });
    const result = store().submitMorningPlan(plan);
    expect(result.ok).toBe(false);
    expect(store().phase).toBe('morning');

    useGameStore.setState({ cash: STARTING_CASH });
    expect(store().submitMorningPlan(plan)).toEqual({ ok: true, dailyIngredientCost: expect.any(Number) });
    expect(store().phase).toBe('noon');
    expect(store().dailyPlan).toEqual(plan);
  });

  it('applyDialogueOutcome adds the tip, reputation and lore card', () => {
    store().startNewGame('demo');
    store().submitMorningPlan(plan);
    const result: DialogueResponse = {
      isFallback: false,
      npcReply: 'Elok bana.',
      katoGrade: 'tepat',
      culturalScore: 88,
      mood: 'happy',
      reputationDelta: 8,
      bonusTipRp: 50_000,
      learningNote: 'Kato Mandaki.',
      unlockLoreId: 'lore-mandaki',
    };
    store().applyDialogueOutcome(result);
    expect(store().cash).toBe(STARTING_CASH + 50_000);
    expect(store().totalOtherNetRp).toBe(50_000);
    expect(store().reputation).toBe(58);
    expect(store().unlockedLoreIds).toEqual(['lore-mandaki']);
    expect(savedPayload().state.unlockedLoreIds).toEqual(['lore-mandaki']);
  });

  it('plays a full demo cycle (3 rounds = 100 days) into a deterministic settlement', () => {
    store().startNewGame('demo');
    for (let round = 1; round <= 3; round++) {
      expect(store().round).toBe(round);
      expect(store().submitMorningPlan(plan).ok).toBe(true);
      const summary = store().finishNoonPhase();
      expect(summary).not.toBeNull();
      expect(store().phase).toBe('evening');
      store().setCurrentEvent(sampleEvent(`Event ${round}`));
      store().applyEveningChoice(store().currentEvent!.choices[0]);
    }

    const s = store();
    expect(s.day).toBe(100);
    expect(s.phase).toBe('settlement');
    expect(s.roundHistory).toHaveLength(3);
    expect(s.pastEventThemes).toEqual(['Event 1', 'Event 2', 'Event 3']);
    expect(s.settlement).not.toBeNull();
    expect(s.settlement!.grossProfit).toBe(
      s.totalSalesRevenue - s.totalIngredientCost - s.totalFixedOpsCost + s.totalOtherNetRp,
    );
    expect(s.settlement!.ownerSharePct).toBe(50);
    expect(s.decisionLog.some((d) => d.phase === 'evening')).toBe(true);

    store().setOwnerSharePct(55);
    expect(store().settlement!.ownerSharePct).toBe(55);
    expect(store().settlement!.ownerShare + store().settlement!.employeePool).toBe(
      store().settlement!.netProfit,
    );
  });

  it('test_early_gameover_triggers_when_cash_or_reputation_or_morale_hits_zero', () => {
    // Moral habis lewat pilihan Event Sore.
    store().startNewGame('demo');
    useGameStore.setState({ phase: 'evening', teamMorale: 10, currentEvent: sampleEvent() });
    store().applyEveningChoice(neutralChoice('opt-1', { moraleDelta: -15 }));
    expect(store().teamMorale).toBe(0);
    expect(store().phase).toBe('gameover');
    expect(store().gameOverReason).toBe('morale');
    expect(store().settlement).not.toBeNull();

    // Reputasi habis.
    store().startNewGame('demo');
    useGameStore.setState({ phase: 'evening', reputation: 5, currentEvent: sampleEvent() });
    store().applyEveningChoice(neutralChoice('opt-2', { reputationDelta: -15 }));
    expect(store().phase).toBe('gameover');
    expect(store().gameOverReason).toBe('reputation');

    // Kas minus setelah babak bergulir.
    store().startNewGame('demo');
    useGameStore.setState({ cash: 300_000 });
    expect(store().submitMorningPlan({ rendang: 1, dendeng: 0, tunjang: 0, ayam_pop: 0, kakap: 0 }).ok).toBe(true);
    store().finishNoonPhase();
    expect(store().cash).toBeLessThan(0);
    expect(store().phase).toBe('gameover');
    expect(store().gameOverReason).toBe('cash');
    expect(savedPayload().state.phase).toBe('gameover');
  });

  it('ignores actions called in the wrong phase', () => {
    store().startNewGame('demo');
    expect(store().finishNoonPhase()).toBeNull();
    store().applyEveningChoice(neutralChoice());
    expect(store().phase).toBe('morning');
    expect(store().round).toBe(1);
  });

  it('test_corrupted_or_stale_localStorage_recovers_cleanly', () => {
    const corruptPayloads = [
      '{broken json',
      JSON.stringify({ saveVersion: 0, state: { mode: 'demo' } }),
      JSON.stringify({ saveVersion: SAVE_VERSION, state: { mode: 'demo', cash: 'banyak' } }),
      JSON.stringify(null),
      JSON.stringify([1, 2, 3]),
    ];

    for (const payload of corruptPayloads) {
      window.localStorage.setItem(STORAGE_KEY, payload);
      let restored: boolean | undefined;
      expect(() => {
        restored = store().hydrateFromStorage();
      }).not.toThrow();
      expect(restored).toBe(false);
      expect(store().phase).toBe('title');
      expect(store().cash).toBe(STARTING_CASH);
      expect(store().employees).toHaveLength(4);
      expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
    }

    // Field hilang dari save yang tadinya valid.
    store().startNewGame('full');
    const truncated = savedPayload();
    delete truncated.state.employees;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(truncated));
    expect(store().hydrateFromStorage()).toBe(false);
    expect(store().phase).toBe('title');
  });

  it('restores a valid save after reload', () => {
    store().startNewGame('full');
    store().submitMorningPlan(plan);
    store().finishNoonPhase();
    const before = { round: store().round, day: store().day, cash: store().cash, phase: store().phase };
    expect(before.phase).toBe('evening');

    // Tiru reload halaman: state memori hilang, save di localStorage tetap ada.
    useGameStore.setState({ phase: 'title', cash: 1, day: 0 });
    expect(store().hydrateFromStorage()).toBe(true);
    expect({ round: store().round, day: store().day, cash: store().cash, phase: store().phase }).toEqual(before);
  });

  it('builds valid AI request payloads from the current state', () => {
    store().startNewGame('demo');
    store().submitMorningPlan(plan);
    store().finishNoonPhase();
    const eventReq = selectEventRequest(store());
    expect(eventRequestSchema.safeParse(eventReq).success).toBe(true);
    expect(eventReq.day).toBe(33);
    expect(eventReq.employees).toHaveLength(4);

    useGameStore.setState({ phase: 'evening', teamMorale: 5, currentEvent: sampleEvent() });
    store().applyEveningChoice(neutralChoice('opt-1', { moraleDelta: -15 }));
    const evalReq = selectEvaluateRequest(store());
    expect(evaluateRequestSchema.safeParse(evalReq).success).toBe(true);
    expect(evalReq).toMatchObject({ isGameOver: true, gameOverReason: 'morale', finalDay: 33 });
  });

  it('persistedGameStateSchema covers every GameState field', () => {
    expectTypeOf<z.output<typeof persistedGameStateSchema>>().toEqualTypeOf<GameState>();
  });
});
