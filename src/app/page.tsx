'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  ArrowRight,
  CheckCircle2,
  MessageSquareHeart,
  Sparkles,
  UtensilsCrossed,
} from 'lucide-react';
import scenariosData from '../../data/scenarios.json';
import { TopHud } from '@/components/hud/TopHud';
import { TamboDrawer } from '@/components/lore/TamboDrawer';
import { DialogueModal } from '@/components/phases/DialogueModal';
import { EveningEventModal } from '@/components/phases/EveningEventModal';
import { MorningModal } from '@/components/phases/MorningModal';
import { SettlementModal } from '@/components/phases/SettlementModal';
import { TitleScreen, type SavedGamePreview } from '@/components/phases/TitleScreen';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  gameEventBus,
  type GameSignalMap,
  type ServiceCustomer,
} from '@/game/event-bus';
import {
  ARCHETYPE_LABELS,
  CUSTOMER_ARCHETYPES,
  DEFAULT_OWNER_SHARE_PCT,
  DISHES,
  DISH_IDS,
  INITIAL_EMPLOYEES,
  KATO_BY_ARCHETYPE,
} from '@/lib/constants';
import {
  calculateDishHpp,
  findHighestPriceIngredient,
  findHighestWasteDish,
  getDaysInRound,
  validateDailyPlan,
} from '@/lib/game-engine';
import { calculateMatoSettlement } from '@/lib/mato-calc';
import { dialogueOpeningResponseSchema } from '@/lib/schemas';
import { useGameStore } from '@/lib/store';
import type {
  CustomerArchetype,
  DialogueOpeningRequest,
  DialogueResponse,
  DishId,
  EventChoice,
  GameMode,
  GameState,
  GeneratedDialogueOpening,
  IngredientPriceMap,
  LoreId,
} from '@/lib/types';

/** Kanvas Phaser 3 dimuat client-only tanpa SSR (anti `window is not defined`). */
const PhaserContainer = dynamic(
  () => import('@/components/game/PhaserContainer').then((mod) => mod.PhaserCanvas),
  {
    ssr: false,
    loading: () => (
      <div className="relative flex aspect-video w-full items-center justify-center overflow-hidden rounded-lg bg-[#1C1917] text-sm font-semibold tracking-wide text-[#C89B3C]">
        Membuka Lapau…
      </div>
    ),
  },
);

interface ScenarioEntry {
  id: string;
  archetype: CustomerArchetype;
  dishId: DishId;
  targetLoreId: LoreId;
}

const SCENARIOS = scenariosData as unknown as ScenarioEntry[];
const SCENARIO_BY_ID = new Map(SCENARIOS.map((s) => [s.id, s]));
const TOTAL_MATO_POINTS = INITIAL_EMPLOYEES.reduce((sum, emp) => sum + emp.mato, 0);

/** Pasangan arketipe per babak agar seluruh 4 Kato Nan Ampek muncul di Mode Demo 3 babak. */
const SPECIAL_ARCHETYPE_PAIRS: readonly (readonly [CustomerArchetype, CustomerArchetype])[] = [
  ['datuak', 'mahasiswa'],
  ['adik_pelajar', 'sumando'],
  ['datuak', 'sumando'],
  ['mahasiswa', 'adik_pelajar'],
];

function pickScenarioForArchetype(
  archetype: CustomerArchetype,
  usedScenarioIds: ReadonlySet<string>,
  unlockedLoreIds: readonly LoreId[],
  pickedInWave: ReadonlySet<string>,
): ScenarioEntry {
  const unlocked = new Set<LoreId>(unlockedLoreIds);
  const byArch = SCENARIOS.filter((s) => s.archetype === archetype && !pickedInWave.has(s.id));
  const freshAndLocked = byArch.find(
    (s) => !usedScenarioIds.has(s.id) && !unlocked.has(s.targetLoreId),
  );
  if (freshAndLocked) return freshAndLocked;

  const fresh = byArch.find((s) => !usedScenarioIds.has(s.id));
  if (fresh) return fresh;

  const locked = byArch.find((s) => !unlocked.has(s.targetLoreId));
  if (locked) return locked;

  return byArch[0] ?? SCENARIOS[0];
}

function buildNoonCustomerWave(params: {
  mode: GameMode;
  round: number;
  dailyPlan: Record<DishId, number>;
  unlockedLoreIds: readonly LoreId[];
  usedScenarioIds: ReadonlySet<string>;
}): ServiceCustomer[] {
  const { mode, round, dailyPlan, unlockedLoreIds, usedScenarioIds } = params;
  const cookedDishes = DISH_IDS.filter((id) => (dailyPlan[id] ?? 0) > 0);
  const dishPool = cookedDishes.length > 0 ? cookedDishes : [...DISH_IDS];

  // Mode Demo (3 babak): 2 pelanggan spesial/babak -> menjamin 4/4 Kato Nan Ampek tampil.
  // Mode Penuh (10 babak): 2 di babak ganjil, 1 di babak genap (total 15 dialog untuk 12 kartu Tambo).
  const specialCount = mode === 'demo' ? 2 : round % 2 === 1 ? 2 : 1;
  const pair = SPECIAL_ARCHETYPE_PAIRS[(round - 1) % SPECIAL_ARCHETYPE_PAIRS.length];
  const targetArchetypes = pair.slice(0, specialCount);

  const pickedInWave = new Set<string>();
  const specials: ServiceCustomer[] = targetArchetypes.map((archetype, idx) => {
    const scenario = pickScenarioForArchetype(
      archetype,
      usedScenarioIds,
      unlockedLoreIds,
      pickedInWave,
    );
    pickedInWave.add(scenario.id);
    return {
      id: `r${round}-sp-${idx + 1}-${scenario.id}`,
      archetype: scenario.archetype,
      dishId: scenario.dishId,
      scenarioId: scenario.id,
      isSpecial: true,
    };
  });

  const regulars: ServiceCustomer[] = Array.from({ length: 3 }, (_, idx) => {
    const archetype = CUSTOMER_ARCHETYPES[(round + idx) % CUSTOMER_ARCHETYPES.length];
    const dishId = dishPool[(round + idx) % dishPool.length];
    return {
      id: `r${round}-reg-${idx + 1}`,
      archetype,
      dishId,
      scenarioId: '',
      isSpecial: false,
    };
  });

  // Tempatkan pelanggan spesial di 3 kursi pertama agar tanda (!) segera tampak tanpa menunggu antrean.
  if (specials.length === 2) {
    return [specials[0], regulars[0], specials[1], regulars[1], regulars[2]];
  }
  return [specials[0], regulars[0], regulars[1], regulars[2]];
}

function estimateValuePerMatoFromNetProfit(netProfit: number | null): number | null {
  if (netProfit === null || netProfit <= 0 || TOTAL_MATO_POINTS <= 0) return null;
  const ownerShare = Math.round(netProfit * (DEFAULT_OWNER_SHARE_PCT / 100));
  const employeePool = netProfit - ownerShare;
  return Math.floor(employeePool / TOTAL_MATO_POINTS);
}

type SelectedCustomer = GameSignalMap['customer:select'];

export default function HomePage() {
  const mode = useGameStore((s) => s.mode);
  const phase = useGameStore((s) => s.phase);
  const round = useGameStore((s) => s.round);
  const totalRounds = useGameStore((s) => s.totalRounds);
  const day = useGameStore((s) => s.day);
  const cash = useGameStore((s) => s.cash);
  const reputation = useGameStore((s) => s.reputation);
  const teamMorale = useGameStore((s) => s.teamMorale);
  const employees = useGameStore((s) => s.employees);
  const marketPrices = useGameStore((s) => s.marketPrices);
  const crowdMultiplier = useGameStore((s) => s.crowdMultiplier);
  const dailyPlan = useGameStore((s) => s.dailyPlan);
  const roundHistory = useGameStore((s) => s.roundHistory);
  const totalSalesRevenue = useGameStore((s) => s.totalSalesRevenue);
  const totalIngredientCost = useGameStore((s) => s.totalIngredientCost);
  const totalFixedOpsCost = useGameStore((s) => s.totalFixedOpsCost);
  const totalOtherNetRp = useGameStore((s) => s.totalOtherNetRp);
  const totalFoodWastePortions = useGameStore((s) => s.totalFoodWastePortions);
  const katoCorrectCount = useGameStore((s) => s.katoCorrectCount);
  const katoTotalCount = useGameStore((s) => s.katoTotalCount);
  const unlockedLoreIds = useGameStore((s) => s.unlockedLoreIds);
  const decisionLog = useGameStore((s) => s.decisionLog);
  const pastEventThemes = useGameStore((s) => s.pastEventThemes);
  const currentEvent = useGameStore((s) => s.currentEvent);
  const ownerSharePct = useGameStore((s) => s.ownerSharePct);
  const settlement = useGameStore((s) => s.settlement);
  const evaluation = useGameStore((s) => s.evaluation);
  const gameOverReason = useGameStore((s) => s.gameOverReason);
  const bestNetProfit = useGameStore((s) => s.bestNetProfit);

  const startNewGame = useGameStore((s) => s.startNewGame);
  const submitMorningPlan = useGameStore((s) => s.submitMorningPlan);
  const applyDialogueOutcome = useGameStore((s) => s.applyDialogueOutcome);
  const finishNoonPhase = useGameStore((s) => s.finishNoonPhase);
  const setCurrentEvent = useGameStore((s) => s.setCurrentEvent);
  const applyEveningChoice = useGameStore((s) => s.applyEveningChoice);
  const setOwnerSharePct = useGameStore((s) => s.setOwnerSharePct);
  const setEvaluation = useGameStore((s) => s.setEvaluation);
  const hydrateFromStorage = useGameStore((s) => s.hydrateFromStorage);
  const resetGame = useGameStore((s) => s.resetGame);

  const [showTitle, setShowTitle] = useState(true);
  const [tamboOpen, setTamboOpen] = useState(false);
  const [muted, setMuted] = useState(false);
  const [sceneReady, setSceneReady] = useState(false);
  const [previousPrices, setPreviousPrices] = useState<IngredientPriceMap | undefined>(undefined);
  const [serviceWave, setServiceWave] = useState<ServiceCustomer[]>([]);
  const [completedCustomerIds, setCompletedCustomerIds] = useState<string[]>([]);
  const [activeCustomer, setActiveCustomer] = useState<SelectedCustomer | null>(null);
  const [serviceCompleted, setServiceCompleted] = useState(false);
  const [prefetchedOpenings, setPrefetchedOpenings] = useState<
    Record<string, { opening: GeneratedDialogueOpening; isFallback: boolean }>
  >({});
  const [openingsLoading, setOpeningsLoading] = useState(false);

  const usedScenarioIdsRef = useRef<Set<string>>(new Set());
  const pastOpeningTopicsRef = useRef<string[]>([]);
  const openingAbortRef = useRef<AbortController | null>(null);
  const dispatchedWaveKeyRef = useRef<string | null>(null);

  const clearPrefetchedOpenings = useCallback(() => {
    openingAbortRef.current?.abort();
    openingAbortRef.current = null;
    setPrefetchedOpenings({});
    setOpeningsLoading(false);
  }, []);

  /**
   * Prefetch batch (Opsi A): 1 panggilan POST /api/ai/dialogue-opening untuk semua
   * pelanggan spesial di babak ini, sambil sprite pelanggan berjalan masuk di Phaser.
   */
  const prefetchNoonOpenings = useCallback(
    (wave: ServiceCustomer[], state: GameState) => {
      openingAbortRef.current?.abort();
      const specials = wave.filter((c) => c.isSpecial);
      if (specials.length === 0) {
        setPrefetchedOpenings({});
        setOpeningsLoading(false);
        return;
      }

      const controller = new AbortController();
      openingAbortRef.current = controller;
      setPrefetchedOpenings({});
      setOpeningsLoading(true);

      const latestSummary =
        state.roundHistory.length > 0
          ? state.roundHistory[state.roundHistory.length - 1]
          : null;

      const payload: DialogueOpeningRequest = {
        round: state.round,
        day: state.day,
        cash: Math.round(state.cash),
        reputation: Math.max(0, Math.min(100, Math.round(state.reputation))),
        teamMorale: Math.max(0, Math.min(100, Math.round(state.teamMorale))),
        crowdMultiplier: state.crowdMultiplier,
        highestPriceIngredient: findHighestPriceIngredient(state.marketPrices),
        highestWasteDish: findHighestWasteDish(latestSummary),
        unlockedLoreIds: state.unlockedLoreIds,
        pastOpeningTopics: pastOpeningTopicsRef.current.slice(-12),
        customers: specials.map((c) => {
          const fallback = SCENARIO_BY_ID.get(c.scenarioId) ?? SCENARIOS[0];
          return {
            customerId: c.id,
            archetype: c.archetype,
            expectedKatoStyle: KATO_BY_ARCHETYPE[c.archetype],
            dishId: c.dishId,
            targetLoreId: fallback.targetLoreId,
            fallbackScenarioId: fallback.id,
          };
        }),
      };

      void (async () => {
        try {
          const response = await fetch('/api/ai/dialogue-opening', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
            signal: controller.signal,
          });
          if (!response.ok || controller.signal.aborted) return;
          const raw: unknown = await response.json();
          const parsed = dialogueOpeningResponseSchema.safeParse(raw);
          if (!parsed.success || controller.signal.aborted) return;

          const nextMap: Record<
            string,
            { opening: GeneratedDialogueOpening; isFallback: boolean }
          > = {};
          const nextTopics = [...pastOpeningTopicsRef.current];
          for (const opening of parsed.data.openings) {
            nextMap[opening.customerId] = {
              opening,
              isFallback: parsed.data.isFallback,
            };
            if (!nextTopics.includes(opening.topicTag)) {
              nextTopics.push(opening.topicTag);
            }
          }
          pastOpeningTopicsRef.current = nextTopics.slice(-20);
          setPrefetchedOpenings(nextMap);
        } catch {
          // Abort / gangguan jaringan → DialogueModal otomatis pakai fallback data/scenarios.json.
        } finally {
          if (!controller.signal.aborted) {
            setOpeningsLoading(false);
          }
        }
      })();
    },
    [],
  );

  // Batalkan prefetch yang masih berjalan saat komponen unmount.
  useEffect(() => {
    return () => {
      openingAbortRef.current?.abort();
    };
  }, []);

  // Pulihkan auto-save localStorage sekali di sisi klien (SSR-safe, pulih otomatis jika korup).
  useEffect(() => {
    hydrateFromStorage();
  }, [hydrateFromStorage]);

  // Dengarkan 3 Signal dari Phaser (scene:ready, customer:select, service:complete).
  useEffect(() => {
    const offReady = gameEventBus.on('scene:ready', () => {
      setSceneReady(true);
    });
    const offSelect = gameEventBus.on('customer:select', (payload) => {
      setActiveCustomer(payload);
    });
    const offComplete = gameEventBus.on('service:complete', () => {
      setServiceCompleted(true);
    });
    return () => {
      offReady();
      offSelect();
      offComplete();
    };
  }, []);

  // Sinkronkan mute ke Phaser.
  useEffect(() => {
    gameEventBus.emit('audio:mute', { muted });
  }, [muted]);

  // Sinkronkan fase & hari ke pencahayaan LapauScene.
  useEffect(() => {
    const activePhase = showTitle ? 'title' : phase;
    gameEventBus.emit('phase:change', { phase: activePhase, day });
  }, [showTitle, phase, day]);

  // Sinkronkan etalase 5 lauk ke LapauScene saat permainan aktif.
  useEffect(() => {
    if (showTitle) return;
    gameEventBus.emit('etalase:update', {
      dishes: DISH_IDS.map((id) => ({ id, portions: dailyPlan[id] ?? 0 })),
    });
  }, [showTitle, dailyPlan]);

  // Luncurkan antrean pelanggan Fase Siang setelah LapauScene siap.
  useEffect(() => {
    if (showTitle || phase !== 'noon' || !sceneReady || serviceWave.length === 0) return;
    const waveKey = `${mode}-${round}-${day}`;
    if (dispatchedWaveKeyRef.current === waveKey) return;
    dispatchedWaveKeyRef.current = waveKey;
    gameEventBus.emit('service:start', { customers: serviceWave });
  }, [showTitle, phase, sceneReady, serviceWave, mode, round, day]);

  const hasContinuableSave = phase !== 'title';

  const savedSummary = useMemo<SavedGamePreview | null>(() => {
    if (!hasContinuableSave) return null;
    return { mode, round, totalRounds, day, cash };
  }, [hasContinuableSave, mode, round, totalRounds, day, cash]);

  const highScoreOneMato = useMemo(
    () => estimateValuePerMatoFromNetProfit(bestNetProfit),
    [bestNetProfit],
  );

  const daysInRound = useMemo(() => getDaysInRound(mode, round), [mode, round]);

  const totalDailyPortions = useMemo(
    () => DISH_IDS.reduce((sum, id) => sum + (dailyPlan[id] ?? 0), 0),
    [dailyPlan],
  );

  const specialCustomers = useMemo(
    () => serviceWave.filter((c) => c.isSpecial),
    [serviceWave],
  );

  const financialInput = useMemo(
    () => ({
      totalSalesRevenue,
      totalIngredientCost,
      totalFixedOpsCost,
      totalOtherNetRp,
      employees,
    }),
    [totalSalesRevenue, totalIngredientCost, totalFixedOpsCost, totalOtherNetRp, employees],
  );

  const lastRoundSummary =
    roundHistory.length > 0 ? roundHistory[roundHistory.length - 1] : null;

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => !prev);
  }, []);

  const handleStartGame = useCallback(
    (selectedMode: GameMode) => {
      usedScenarioIdsRef.current.clear();
      pastOpeningTopicsRef.current = [];
      dispatchedWaveKeyRef.current = null;
      clearPrefetchedOpenings();
      setPreviousPrices(undefined);
      setServiceWave([]);
      setCompletedCustomerIds([]);
      setActiveCustomer(null);
      setServiceCompleted(false);
      setSceneReady(false);
      setTamboOpen(false);
      startNewGame(selectedMode);
      setShowTitle(false);
    },
    [clearPrefetchedOpenings, startNewGame],
  );

  const handleContinueGame = useCallback(() => {
    const s = useGameStore.getState();
    dispatchedWaveKeyRef.current = null;
    clearPrefetchedOpenings();
    setActiveCustomer(null);
    setCompletedCustomerIds([]);
    setServiceCompleted(false);
    setSceneReady(false);
    setTamboOpen(false);
    if (s.phase === 'noon') {
      const wave = buildNoonCustomerWave({
        mode: s.mode,
        round: s.round,
        dailyPlan: s.dailyPlan,
        unlockedLoreIds: s.unlockedLoreIds,
        usedScenarioIds: usedScenarioIdsRef.current,
      });
      for (const customer of wave) {
        if (customer.isSpecial && customer.scenarioId) {
          usedScenarioIdsRef.current.add(customer.scenarioId);
        }
      }
      setServiceWave(wave);
      prefetchNoonOpenings(wave, s);
    } else {
      setServiceWave([]);
    }
    setShowTitle(false);
  }, [clearPrefetchedOpenings, prefetchNoonOpenings]);

  const handleReturnTitle = useCallback(() => {
    dispatchedWaveKeyRef.current = null;
    clearPrefetchedOpenings();
    setActiveCustomer(null);
    setSceneReady(false);
    setTamboOpen(false);
    setShowTitle(true);
  }, [clearPrefetchedOpenings]);

  const handleMorningSubmit = useCallback(
    (portions: Record<DishId, number>) => {
      const result = submitMorningPlan(portions);
      if (!result.ok) return;

      const s = useGameStore.getState();
      const wave = buildNoonCustomerWave({
        mode: s.mode,
        round: s.round,
        dailyPlan: portions,
        unlockedLoreIds: s.unlockedLoreIds,
        usedScenarioIds: usedScenarioIdsRef.current,
      });
      for (const customer of wave) {
        if (customer.isSpecial && customer.scenarioId) {
          usedScenarioIdsRef.current.add(customer.scenarioId);
        }
      }

      dispatchedWaveKeyRef.current = null;
      setServiceCompleted(false);
      setActiveCustomer(null);
      setCompletedCustomerIds([]);
      setServiceWave(wave);
      prefetchNoonOpenings(wave, s);
    },
    [prefetchNoonOpenings, submitMorningPlan],
  );

  const handleDialogueComplete = useCallback(
    (result: DialogueResponse) => {
      if (!activeCustomer) return;
      const archetypeLabel = ARCHETYPE_LABELS[activeCustomer.archetype];
      const dishName = DISHES[activeCustomer.dishId].name;
      const gradeLabel = result.katoGrade.replace('_', ' ');
      const summary = `Melayani ${archetypeLabel} (${dishName}) — tutur ${gradeLabel}`;

      applyDialogueOutcome(result, summary);
      gameEventBus.emit('npc:react', {
        customerId: activeCustomer.customerId,
        mood: result.mood,
        cashDelta: result.bonusTipRp,
        repDelta: result.reputationDelta,
      });

      setCompletedCustomerIds((prev) =>
        prev.includes(activeCustomer.customerId)
          ? prev
          : [...prev, activeCustomer.customerId],
      );
      setActiveCustomer(null);
    },
    [activeCustomer, applyDialogueOutcome],
  );

  const handleFinishNoon = useCallback(() => {
    setActiveCustomer(null);
    finishNoonPhase();
  }, [finishNoonPhase]);

  const handleEveningConfirm = useCallback(
    (choice: EventChoice) => {
      setPreviousPrices({ ...marketPrices });
      dispatchedWaveKeyRef.current = null;
      clearPrefetchedOpenings();
      setServiceWave([]);
      setCompletedCustomerIds([]);
      setServiceCompleted(false);
      setActiveCustomer(null);
      applyEveningChoice(choice);
    },
    [clearPrefetchedOpenings, marketPrices, applyEveningChoice],
  );

  const handlePlayAgain = useCallback(() => {
    usedScenarioIdsRef.current.clear();
    pastOpeningTopicsRef.current = [];
    dispatchedWaveKeyRef.current = null;
    clearPrefetchedOpenings();
    setPreviousPrices(undefined);
    setServiceWave([]);
    setCompletedCustomerIds([]);
    setActiveCustomer(null);
    setServiceCompleted(false);
    setSceneReady(false);
    setTamboOpen(false);
    resetGame();
    setShowTitle(true);
  }, [clearPrefetchedOpenings, resetGame]);

  if (showTitle) {
    return (
      <TitleScreen
        onStartGame={handleStartGame}
        hasSavedGame={hasContinuableSave}
        savedSummary={savedSummary}
        onContinueGame={handleContinueGame}
        muted={muted}
        onToggleMute={handleToggleMute}
        highScore={highScoreOneMato}
      />
    );
  }

  const isSettlementOpen = phase === 'settlement' || phase === 'gameover';

  return (
    <div className="flex min-h-dvh flex-col bg-[#FAF8F5] text-[#1C1917]">
      <TopHud
        day={day}
        round={round}
        totalRounds={totalRounds}
        mode={mode}
        phase={phase}
        cash={cash}
        reputation={reputation}
        teamMorale={teamMorale}
        unlockedLoreCount={unlockedLoreIds.length}
        muted={muted}
        onOpenTambo={() => setTamboOpen(true)}
        onToggleMute={handleToggleMute}
        onReturnTitle={handleReturnTitle}
      />

      {/* Area Utama: Kanvas Phaser 960x540 responsif + Bilah Aksi Fase Siang */}
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col items-center justify-center gap-3 px-3 py-3 sm:px-4">
        <section
          aria-label="Kanvas Lapau Rumah Makan Padang"
          className="w-full max-w-[min(960px,max(280px,calc((100dvh-11.5rem)*16/9)))]"
        >
          <div className="overflow-hidden rounded-xl border border-[#E7E0D6] bg-[#1C1917] p-1 shadow-md shadow-[#1C1917]/10 ring-1 ring-[#C89B3C]/30">
            <PhaserContainer className="w-full" />
          </div>
        </section>

        {/* Bilah Status & Kontrol Bawah Kanvas */}
        <section
          aria-label="Status layanan dan kontrol fase"
          className="w-full max-w-[min(960px,max(280px,calc((100dvh-11.5rem)*16/9)))] rounded-xl border border-[#E7E0D6] bg-white px-4 py-2.5 shadow-xs"
        >
          {phase === 'noon' ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5 text-xs">
                {serviceCompleted ? (
                  <Badge className="bg-emerald-600 text-white hover:bg-emerald-600">
                    <CheckCircle2 className="size-3.5" />
                    Layanan Siang Selesai
                  </Badge>
                ) : (
                  <Badge className="bg-[#FDF8EC] text-[#7A5915] ring-1 ring-[#C89B3C]/60 hover:bg-[#FDF8EC]">
                    <MessageSquareHeart className="size-3.5 text-[#8B1E1E]" />
                    Dialog Spesial: {completedCustomerIds.length}/{specialCustomers.length}
                  </Badge>
                )}

                <Badge
                  variant="outline"
                  className="border-[#E7E0D6] bg-[#FAF8F5] text-[#57534E] tabular-nums"
                >
                  <UtensilsCrossed className="size-3 text-[#C89B3C]" />
                  {totalDailyPortions} porsi/hari · {daysInRound} hari
                </Badge>

                <span className="text-[#57534E]">
                  {serviceCompleted
                    ? 'Seluruh pelanggan telah dilayani. Lanjutkan ke Fase Sore.'
                    : 'Klik tanda (!) emas pada pelanggan di Lapau untuk dialog Kato Nan Ampek.'}
                </span>
              </div>

              <Button
                type="button"
                disabled={!serviceCompleted}
                onClick={handleFinishNoon}
                className="h-9 rounded-xl bg-[#8B1E1E] px-4 text-xs font-bold text-white shadow-xs hover:bg-[#731818] disabled:bg-[#E7E0D6] disabled:text-[#57534E] sm:text-sm"
              >
                {serviceCompleted ? 'Lanjut ke Fase Sore' : 'Melayani Pelanggan…'}
                <ArrowRight className="size-4 text-[#F7DC98]" />
              </Button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#57534E]">
              <span className="flex items-center gap-1.5 font-medium text-[#1C1917]">
                <Sparkles className="size-3.5 text-[#C89B3C]" />
                Rantau Tycoon: Kongsi 100 Hari · Sistem Mato &amp; Kato Nan Ampek
              </span>
              <span className="tabular-nums">
                Babak {round}/{totalRounds} · Total Bobot {TOTAL_MATO_POINTS.toFixed(1)} Mato
              </span>
            </div>
          )}
        </section>
      </main>

      {/* Modal Fase Pagi — Pasar & Takar Masak */}
      <MorningModal
        open={phase === 'morning'}
        round={round}
        totalRounds={totalRounds}
        day={day}
        daysInRound={daysInRound}
        mode={mode}
        cash={cash}
        marketPrices={marketPrices}
        previousPrices={previousPrices}
        crowdMultiplier={crowdMultiplier}
        initialPortions={round === 1 ? undefined : dailyPlan}
        calculateDishHpp={calculateDishHpp}
        validateDailyPlan={validateDailyPlan}
        onSubmit={handleMorningSubmit}
      />

      {/* Modal Fase Siang — Dialog AI Kato Nan Ampek */}
      <DialogueModal
        open={phase === 'noon' && activeCustomer !== null}
        scenarioId={activeCustomer?.scenarioId ?? null}
        round={round}
        day={day}
        unlockedLoreIds={unlockedLoreIds}
        dynamicOpening={
          activeCustomer
            ? prefetchedOpenings[activeCustomer.customerId]?.opening ?? null
            : null
        }
        openingIsFallback={
          activeCustomer
            ? prefetchedOpenings[activeCustomer.customerId]?.isFallback ?? false
            : false
        }
        openingLoading={
          openingsLoading &&
          Boolean(activeCustomer && !prefetchedOpenings[activeCustomer.customerId])
        }
        onComplete={handleDialogueComplete}
      />

      {/* Modal Fase Sore — AI Dynamic Event Director */}
      <EveningEventModal
        open={phase === 'evening'}
        round={round}
        totalRounds={totalRounds}
        day={day}
        cash={cash}
        reputation={reputation}
        teamMorale={teamMorale}
        marketPrices={marketPrices}
        lastRoundSummary={lastRoundSummary}
        pastEventThemes={pastEventThemes}
        employees={employees}
        unlockedLoreIds={unlockedLoreIds}
        initialEvent={currentEvent}
        onEventLoaded={setCurrentEvent}
        onConfirmChoice={handleEveningConfirm}
      />

      {/* Modal Klimaks — Tutup Buku Hari ke-100 & Evaluasi Dini */}
      <SettlementModal
        open={isSettlementOpen}
        mode={mode}
        isGameOver={phase === 'gameover'}
        gameOverReason={gameOverReason}
        finalDay={day}
        ownerSharePct={ownerSharePct}
        settlement={settlement}
        financialInput={financialInput}
        calculateSettlement={calculateMatoSettlement}
        onChangeOwnerSharePct={setOwnerSharePct}
        teamMorale={teamMorale}
        totalFoodWastePortions={totalFoodWastePortions}
        katoCorrectCount={katoCorrectCount}
        katoTotalCount={katoTotalCount}
        unlockedLoreCount={unlockedLoreIds.length}
        decisionLog={decisionLog}
        initialEvaluation={evaluation}
        onEvaluationLoaded={setEvaluation}
        onPlayAgain={handlePlayAgain}
        onOpenTambo={() => setTamboOpen(true)}
      />

      {/* Drawer Buku Tambo Literasi — ditempatkan terakhir agar muncul di atas SettlementModal */}
      <TamboDrawer
        open={tamboOpen}
        onOpenChange={setTamboOpen}
        unlockedLoreIds={unlockedLoreIds}
      />
    </div>
  );
}
