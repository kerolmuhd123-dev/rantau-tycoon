'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Loader2,
  MessageSquareHeart,
  Paintbrush,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Users,
  UtensilsCrossed,
} from 'lucide-react';
import scenariosData from '../../data/scenarios.json';
import { TopHud } from '@/components/hud/TopHud';
import { TamboDrawer } from '@/components/lore/TamboDrawer';
import { Lobby, type SavedGamePreview } from '@/components/lobby/Lobby';
import { DialogueModal } from '@/components/phases/DialogueModal';
import { EveningEventModal } from '@/components/phases/EveningEventModal';
import { MorningModal } from '@/components/phases/MorningModal';
import { SettlementModal } from '@/components/phases/SettlementModal';
import { UpgradeSheet } from '@/components/shop/UpgradeSheet';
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
  MAX_PORTIONS_PER_DISH,
} from '@/lib/constants';
import {
  calculateDishHpp,
  findHighestPriceIngredient,
  findHighestWasteDish,
  getBaselineReputationDemandImpactPct,
  getDaysInRound,
  validateDailyPlan,
} from '@/lib/game-engine';
import { buildReputationAssessmentFallback } from '@/lib/ai/fallbacks';
import { calculateMatoSettlement } from '@/lib/mato-calc';
import { dialogueOpeningResponseSchema } from '@/lib/schemas';
import { ANIMATION_TIME_SCALE, useSettingsStore } from '@/lib/settings';
import { useGameStore } from '@/lib/store';
import {
  UPGRADE_CATALOG,
  getDisplayedLevel,
  getDisplayedUpgrades,
  getUpgradeEffects,
  isDecorAvailable,
} from '@/lib/upgrades';
import { IntroTransition } from '@/components/intro/IntroTransition';
import {
  INTRO_SEEN_SESSION_KEY,
  resolveIntroVariant,
  type IntroVariant,
} from '@/components/intro/intro-logic';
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
  ReputationAssessment,
  UpgradeId,
  UpgradeVisualLevel,
} from '@/lib/types';

/** Format Rupiah penuh untuk bilah Tata & Dekor Lapau (angka dari store, deterministik). */
function formatRupiahShort(amount: number): string {
  return `Rp ${new Intl.NumberFormat('id-ID').format(Math.round(amount))}`;
}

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

function buildSpecialCustomers(params: {
  mode: GameMode;
  round: number;
  unlockedLoreIds: readonly LoreId[];
  usedScenarioIds: ReadonlySet<string>;
}): ServiceCustomer[] {
  const { mode, round, unlockedLoreIds, usedScenarioIds } = params;

  // Mode Demo (3 babak): 2 pelanggan spesial/babak -> menjamin 4/4 Kato Nan Ampek tampil.
  // Mode Penuh (10 babak): 2 di babak ganjil, 1 di babak genap (total 15 dialog untuk 12 kartu Tambo).
  const specialCount = mode === 'demo' ? 2 : round % 2 === 1 ? 2 : 1;
  const pair = SPECIAL_ARCHETYPE_PAIRS[(round - 1) % SPECIAL_ARCHETYPE_PAIRS.length];
  const targetArchetypes = pair.slice(0, specialCount);

  const pickedInWave = new Set<string>();
  return targetArchetypes.map((archetype, idx) => {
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
}

function assembleNoonCustomerWave(params: {
  round: number;
  dailyPlan: Record<DishId, number>;
  specials: readonly ServiceCustomer[];
  regularCount: number;
}): ServiceCustomer[] {
  const { round, dailyPlan, specials, regularCount } = params;
  const cookedDishes = DISH_IDS.filter((id) => (dailyPlan[id] ?? 0) > 0);
  const dishPool = cookedDishes.length > 0 ? cookedDishes : [...DISH_IDS];
  const safeRegularCount = Math.max(0, Math.min(7, Math.round(regularCount)));

  const regulars: ServiceCustomer[] = Array.from({ length: safeRegularCount }, (_, idx) => {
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
    if (regulars.length === 0) return [specials[0], specials[1]];
    return [specials[0], regulars[0], specials[1], ...regulars.slice(1)];
  }
  if (specials.length === 1) {
    return [specials[0], ...regulars];
  }
  return regulars;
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
  const ownedUpgrades = useGameStore((s) => s.ownedUpgrades);
  const equippedUpgrades = useGameStore((s) => s.equippedUpgrades);
  const totalUpgradeCost = useGameStore((s) => s.totalUpgradeCost);
  const buyUpgrade = useGameStore((s) => s.buyUpgrade);
  const setEquippedUpgrade = useGameStore((s) => s.setEquippedUpgrade);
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

  const musicVolume = useSettingsStore((s) => s.musicVolume);
  const sfxVolume = useSettingsStore((s) => s.sfxVolume);
  const animationSpeed = useSettingsStore((s) => s.animationSpeed);
  const hydrateSettings = useSettingsStore((s) => s.hydrateSettings);

  const [screen, setScreen] = useState<'lobby' | 'decor' | 'game'>('lobby');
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
  const [reputationAssessment, setReputationAssessment] = useState<{
    assessment: ReputationAssessment;
    isFallback: boolean;
  } | null>(null);
  const [openingsLoading, setOpeningsLoading] = useState(false);
  const [renoSheetItem, setRenoSheetItem] = useState<UpgradeId | null>(null);
  const [renoFocus, setRenoFocus] = useState<UpgradeId | null>(null);
  const [sceneEpoch, setSceneEpoch] = useState(0);
  const renovationSentRef = useRef(false);
  const styleSwapOnlyRef = useRef(false);

  const usedScenarioIdsRef = useRef<Set<string>>(new Set());
  const pastOpeningTopicsRef = useRef<string[]>([]);
  const openingAbortRef = useRef<AbortController | null>(null);
  const dispatchedWaveKeyRef = useRef<string | null>(null);

  const clearPrefetchedOpenings = useCallback(() => {
    openingAbortRef.current?.abort();
    openingAbortRef.current = null;
    setPrefetchedOpenings({});
    setReputationAssessment(null);
    setOpeningsLoading(false);
  }, []);

  /**
   * 1 panggilan POST /api/ai/dialogue-opening di awal Fase Siang:
   * - AI menilai reputasi lapau babak ini -> menentukan buah bibir pasar, jumlah pelanggan biasa
   *   di kanvas Phaser (`0..7`), serta dampak permintaan (`-20..+20%`).
   * - Sekaligus membuat dialog pembuka dinamis untuk semua pelanggan spesial babak ini.
   * - Gagal jaringan / fallback -> memakai penilaian reputasi deterministik sehingga antrean tetap jalan.
   */
  const launchNoonWaveWithAssessment = useCallback(
    (state: GameState, portions: Record<DishId, number>) => {
      openingAbortRef.current?.abort();

      const specials = buildSpecialCustomers({
        mode: state.mode,
        round: state.round,
        unlockedLoreIds: state.unlockedLoreIds,
        usedScenarioIds: usedScenarioIdsRef.current,
      });
      for (const customer of specials) {
        if (customer.scenarioId) {
          usedScenarioIdsRef.current.add(customer.scenarioId);
        }
      }

      const fallbackAssessment = buildReputationAssessmentFallback({
        reputation: state.reputation,
        teamMorale: state.teamMorale,
        crowdMultiplier: state.crowdMultiplier,
      });

      if (specials.length === 0) {
        setPrefetchedOpenings({});
        setReputationAssessment({ assessment: fallbackAssessment, isFallback: true });
        setServiceWave(
          assembleNoonCustomerWave({
            round: state.round,
            dailyPlan: portions,
            specials,
            regularCount: fallbackAssessment.regularCustomerCount,
          }),
        );
        setOpeningsLoading(false);
        return;
      }

      const controller = new AbortController();
      openingAbortRef.current = controller;
      setPrefetchedOpenings({});
      setReputationAssessment(null);
      setServiceWave([]);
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
        recentDecisions: state.decisionLog.slice(-6).map((entry) => entry.summary),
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

      const applyFallbackWave = () => {
        if (controller.signal.aborted) return;
        setReputationAssessment({ assessment: fallbackAssessment, isFallback: true });
        setServiceWave(
          assembleNoonCustomerWave({
            round: state.round,
            dailyPlan: portions,
            specials,
            regularCount: fallbackAssessment.regularCustomerCount,
          }),
        );
      };

      void (async () => {
        try {
          const response = await fetch('/api/ai/dialogue-opening', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
            signal: controller.signal,
          });
          if (!response.ok || controller.signal.aborted) {
            applyFallbackWave();
            return;
          }
          const raw: unknown = await response.json();
          const parsed = dialogueOpeningResponseSchema.safeParse(raw);
          if (!parsed.success || controller.signal.aborted) {
            applyFallbackWave();
            return;
          }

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
          setReputationAssessment({
            assessment: parsed.data.reputationAssessment,
            isFallback: parsed.data.isFallback,
          });
          setServiceWave(
            assembleNoonCustomerWave({
              round: state.round,
              dailyPlan: portions,
              specials,
              regularCount: parsed.data.reputationAssessment.regularCustomerCount,
            }),
          );
        } catch {
          // Abort / gangguan jaringan -> fallback deterministik agar pelanggan tetap masuk.
          applyFallbackWave();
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

  // Pulihkan Pengaturan lobby (volume, kecepatan animasi).
  useEffect(() => {
    hydrateSettings();
  }, [hydrateSettings]);

  // Dengarkan Signal dari Phaser (scene:ready, customer:select, service:complete).
  useEffect(() => {
    const offReady = gameEventBus.on('scene:ready', () => {
      setSceneReady(true);
      setSceneEpoch((n) => n + 1);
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

  // Sinkronkan volume & kecepatan animasi dari Pengaturan ke Phaser.
  useEffect(() => {
    gameEventBus.emit('audio:volume', { music: musicVolume, sfx: sfxVolume });
  }, [musicVolume, sfxVolume]);

  useEffect(() => {
    gameEventBus.emit('anim:speed', { timeScale: ANIMATION_TIME_SCALE[animationSpeed] });
  }, [animationSpeed]);

  const displayedUpgrades = useMemo(
    () => getDisplayedUpgrades(ownedUpgrades, equippedUpgrades),
    [ownedUpgrades, equippedUpgrades],
  );

  // Sinkronkan fase & hari ke pencahayaan LapauScene (Tata & Dekor memakai terang siang netral).
  useEffect(() => {
    const activePhase = screen === 'lobby' ? 'title' : screen === 'decor' ? 'noon' : phase;
    gameEventBus.emit('phase:change', { phase: activePhase, day });
  }, [screen, phase, day]);

  // Sinkronkan etalase 5 lauk ke LapauScene saat permainan/dekor aktif.
  useEffect(() => {
    if (screen === 'lobby') return;
    gameEventBus.emit('etalase:update', {
      dishes: DISH_IDS.map((id) => ({ id, portions: dailyPlan[id] ?? 0 })),
    });
  }, [screen, dailyPlan]);

  // Sinkronkan wujud perabot terpasang ke LapauScene.
  useEffect(() => {
    const silent = styleSwapOnlyRef.current;
    styleSwapOnlyRef.current = false;
    gameEventBus.emit('upgrades:update', {
      owned: { ...ownedUpgrades },
      displayed: { ...displayedUpgrades },
      silent,
    });
  }, [ownedUpgrades, displayedUpgrades]);

  // Luncurkan antrean pelanggan Fase Siang setelah LapauScene siap.
  useEffect(() => {
    if (screen !== 'game' || phase !== 'noon' || !sceneReady || serviceWave.length === 0) return;
    const waveKey = `${mode}-${round}-${day}`;
    if (dispatchedWaveKeyRef.current === waveKey) return;
    dispatchedWaveKeyRef.current = waveKey;
    gameEventBus.emit('service:start', { customers: serviceWave });
  }, [screen, phase, sceneReady, serviceWave, mode, round, day]);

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
      totalUpgradeCost,
      employees,
    }),
    [totalSalesRevenue, totalIngredientCost, totalFixedOpsCost, totalOtherNetRp, totalUpgradeCost, employees],
  );

  // Akses renovasi/dekor melalui tombol "Tata & Dekor Lapau" di Lobby.
  const canDecorate = isDecorAvailable(phase);
  const decorOpen = screen === 'decor' && canDecorate;
  const portionCapBonus = useMemo(() => getUpgradeEffects(ownedUpgrades).portionCapBonus, [ownedUpgrades]);

  // Lapau masuk Mode Tata & Dekor saat dibuka dari Lobby (klik/ketuk perabot untuk upgrade/ganti tampilan).
  useEffect(() => {
    if (decorOpen && sceneReady) {
      const s = useGameStore.getState();
      gameEventBus.emit('renovation:start', {
        round: s.round,
        nextRound: s.round,
        owned: { ...s.ownedUpgrades },
        displayed: getDisplayedUpgrades(s.ownedUpgrades, s.equippedUpgrades),
        title: 'TATA & DEKOR LAPAU',
      });
      renovationSentRef.current = true;
    } else if (!decorOpen && renovationSentRef.current) {
      gameEventBus.emit('renovation:end', {});
      renovationSentRef.current = false;
    }
  }, [decorOpen, sceneReady, sceneEpoch]);

  useEffect(() => {
    const offInteract = gameEventBus.on('renovation:interact', ({ upgradeId }) => setRenoSheetItem(upgradeId));
    const offFocus = gameEventBus.on('renovation:focus', ({ upgradeId }) => setRenoFocus(upgradeId));
    return () => {
      offInteract();
      offFocus();
    };
  }, []);

  // Sinkronkan status panel perabot ke Phaser (untuk melepas sorotan pilihan saat panel ditutup).
  useEffect(() => {
    gameEventBus.emit('renovation:sheet', { open: renoSheetItem !== null });
  }, [renoSheetItem]);

  const handleBuyUpgrade = useCallback(
    (id: UpgradeId) => {
      styleSwapOnlyRef.current = false;
      buyUpgrade(id);
    },
    [buyUpgrade],
  );

  const handleSelectVisual = useCallback(
    (id: UpgradeId, level: UpgradeVisualLevel) => {
      styleSwapOnlyRef.current = true;
      setEquippedUpgrade(id, level);
    },
    [setEquippedUpgrade],
  );

  const handleOpenDecor = useCallback(() => {
    if (!isDecorAvailable(useGameStore.getState().phase)) return;
    dispatchedWaveKeyRef.current = null;
    clearPrefetchedOpenings();
    setActiveCustomer(null);
    setRenoSheetItem(null);
    setRenoFocus(null);
    setTamboOpen(false);
    setSceneReady(false);
    setScreen('decor');
  }, [clearPrefetchedOpenings]);

  const validatePlanWithUpgrades = useCallback(
    (portions: Record<DishId, number>, prices: IngredientPriceMap, currentCash: number) =>
      validateDailyPlan(portions, prices, currentCash, portionCapBonus),
    [portionCapBonus],
  );

  const lastRoundSummary =
    roundHistory.length > 0 ? roundHistory[roundHistory.length - 1] : null;

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => !prev);
  }, []);

  // Intro "Pulang ka Lapau": hanya saat masuk dari lobby (Mode Demo, Mode Penuh, Lanjutkan).
  const [introVariant, setIntroVariant] = useState<Exclude<IntroVariant, 'mati'> | null>(null);
  const beginIntro = useCallback(() => {
    let seenThisSession = false;
    try {
      seenThisSession = window.sessionStorage.getItem(INTRO_SEEN_SESSION_KEY) === '1';
    } catch {
      // sessionStorage tidak tersedia: anggap belum pernah ditonton.
    }
    const reducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const variant = resolveIntroVariant({
      setting: useSettingsStore.getState().introMode,
      seenThisSession,
      reducedMotion,
    });
    if (variant === 'penuh') {
      try {
        window.sessionStorage.setItem(INTRO_SEEN_SESSION_KEY, '1');
      } catch {
        // abaikan
      }
    }
    setIntroVariant(variant === 'mati' ? null : variant);
  }, []);
  const handleIntroDone = useCallback(() => setIntroVariant(null), []);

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
      setRenoSheetItem(null);
      setRenoFocus(null);
      setTamboOpen(false);
      startNewGame(selectedMode);
      beginIntro();
      setScreen('game');
    },
    [clearPrefetchedOpenings, startNewGame, beginIntro],
  );

  const handleContinueGame = useCallback(() => {
    const s = useGameStore.getState();
    dispatchedWaveKeyRef.current = null;
    clearPrefetchedOpenings();
    setActiveCustomer(null);
    setCompletedCustomerIds([]);
    setServiceCompleted(false);
    setRenoSheetItem(null);
    setRenoFocus(null);
    setTamboOpen(false);
    if (screen === 'lobby') {
      setSceneReady(false);
      beginIntro();
    }
    if (s.phase === 'noon') {
      launchNoonWaveWithAssessment(s, s.dailyPlan);
    } else {
      setServiceWave([]);
    }
    setScreen('game');
  }, [clearPrefetchedOpenings, launchNoonWaveWithAssessment, screen, beginIntro]);

  const handleReturnTitle = useCallback(() => {
    dispatchedWaveKeyRef.current = null;
    clearPrefetchedOpenings();
    setActiveCustomer(null);
    setRenoSheetItem(null);
    setRenoFocus(null);
    setSceneReady(false);
    setTamboOpen(false);
    setIntroVariant(null);
    setScreen('lobby');
  }, [clearPrefetchedOpenings]);

  const handleMorningSubmit = useCallback(
    (portions: Record<DishId, number>) => {
      const result = submitMorningPlan(portions);
      if (!result.ok) return;

      const s = useGameStore.getState();
      dispatchedWaveKeyRef.current = null;
      setServiceCompleted(false);
      setActiveCustomer(null);
      setCompletedCustomerIds([]);
      launchNoonWaveWithAssessment(s, portions);
    },
    [launchNoonWaveWithAssessment, submitMorningPlan],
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
    const impactPct =
      reputationAssessment?.assessment.demandImpactPct ??
      getBaselineReputationDemandImpactPct(useGameStore.getState().reputation);
    finishNoonPhase(impactPct);
  }, [finishNoonPhase, reputationAssessment]);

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
    setRenoSheetItem(null);
    setRenoFocus(null);
    setTamboOpen(false);
    resetGame();
    setScreen('lobby');
  }, [clearPrefetchedOpenings, resetGame]);

  /** Hapus save dari Pengaturan lobby: tetap di lobby, rekor & pengaturan tidak ikut terhapus. */
  const handleResetSave = useCallback(() => {
    usedScenarioIdsRef.current.clear();
    pastOpeningTopicsRef.current = [];
    dispatchedWaveKeyRef.current = null;
    clearPrefetchedOpenings();
    setPreviousPrices(undefined);
    setServiceWave([]);
    setCompletedCustomerIds([]);
    setActiveCustomer(null);
    setServiceCompleted(false);
    resetGame();
  }, [clearPrefetchedOpenings, resetGame]);

  if (screen === 'lobby') {
    return (
      <>
        <Lobby
          onStartGame={handleStartGame}
          hasSavedGame={hasContinuableSave}
          savedSummary={savedSummary}
          onContinueGame={handleContinueGame}
          canDecorate={canDecorate}
          onOpenDecor={handleOpenDecor}
          highScore={highScoreOneMato}
          onOpenTambo={() => setTamboOpen(true)}
          onResetSave={handleResetSave}
          muted={muted}
          onToggleMute={handleToggleMute}
        />
        <TamboDrawer
          open={tamboOpen}
          onOpenChange={setTamboOpen}
          unlockedLoreIds={unlockedLoreIds}
        />
      </>
    );
  }

  // Modal fase ditahan selama Mode Dekor atau intro berjalan (modal base-ui membuat elemen lain inert).
  const modalsBlocked = decorOpen || introVariant !== null;
  const isSettlementOpen = !modalsBlocked && (phase === 'settlement' || phase === 'gameover');

  return (
    <div className="flex min-h-dvh flex-col bg-[#FAF8F5] text-[#1C1917]">
      {introVariant && (
        <IntroTransition
          variant={introVariant}
          animationSpeed={animationSpeed}
          soundVolume={muted ? 0 : sfxVolume}
          onDone={handleIntroDone}
        />
      )}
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
          {decorOpen ? (
            <div
              role="region"
              aria-label="Tata & Dekor Lapau"
              className="flex flex-wrap items-center justify-between gap-3"
            >
              <div className="flex flex-wrap items-center gap-2.5 text-xs">
                <Badge className="bg-[#FDF8EC] text-[#7A5915] ring-1 ring-[#C89B3C]/60 hover:bg-[#FDF8EC] tabular-nums">
                  <Paintbrush className="size-3.5 text-[#8B1E1E]" />
                  Tata &amp; Dekor Lapau
                </Badge>
                <span className="tabular-nums text-[#57534E]">
                  Kas <span className="font-semibold text-[#1C1917]">{formatRupiahShort(cash)}</span> · Investasi{' '}
                  <span className="font-semibold text-[#8B1E1E]">{formatRupiahShort(totalUpgradeCost)}</span>
                </span>
                <span className="text-[#57534E]">
                  {renoFocus
                    ? `${UPGRADE_CATALOG[renoFocus].name} — klik/ketuk untuk upgrade atau ganti tampilan.`
                    : 'Klik/ketuk perabot di Lapau untuk upgrade atau ganti tampilan.'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleReturnTitle}
                  className="h-9 rounded-xl border-[#E7E0D6] px-3 text-xs font-semibold text-[#1C1917] hover:bg-[#F5EFE6] sm:text-sm"
                >
                  <ArrowLeft className="size-4" />
                  Kembali ke Lobby
                </Button>
                <Button
                  type="button"
                  onClick={handleContinueGame}
                  className="h-9 rounded-xl bg-[#8B1E1E] px-4 text-xs font-bold text-white shadow-xs hover:bg-[#731818] sm:text-sm"
                >
                  Lanjut Main
                  <ArrowRight className="size-4 text-[#F7DC98]" />
                </Button>
              </div>
            </div>
          ) : phase === 'noon' ? (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5 text-xs">
                  {serviceCompleted ? (
                    <Badge className="bg-emerald-600 text-white hover:bg-emerald-600">
                      <CheckCircle2 className="size-3.5" />
                      Layanan Siang Selesai
                    </Badge>
                  ) : openingsLoading && serviceWave.length === 0 ? (
                    <Badge className="bg-[#FDF8EC] text-[#7A5915] ring-1 ring-[#C89B3C]/60 hover:bg-[#FDF8EC]">
                      <Loader2 className="size-3.5 animate-spin text-[#8B1E1E]" />
                      AI menilai reputasi &amp; arus pelanggan…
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

              {reputationAssessment && (
                <div
                  data-testid="reputation-traffic-banner"
                  className={`flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-lg border px-3 py-1.5 text-xs ${
                    reputationAssessment.assessment.trafficLevel === 'sepi'
                      ? 'border-red-200 bg-red-50/80 text-[#991B1B]'
                      : reputationAssessment.assessment.trafficLevel === 'ramai'
                        ? 'border-emerald-200 bg-emerald-50/80 text-emerald-900'
                        : 'border-[#E8D49E] bg-[#FDF8EC]/80 text-[#7A5915]'
                  }`}
                >
                  <span className="inline-flex items-center gap-1 font-bold">
                    {reputationAssessment.assessment.trafficLevel === 'sepi' ? (
                      <TrendingDown className="size-3.5 shrink-0 text-[#B91C1C]" aria-hidden />
                    ) : reputationAssessment.assessment.trafficLevel === 'ramai' ? (
                      <TrendingUp className="size-3.5 shrink-0 text-emerald-700" aria-hidden />
                    ) : (
                      <Users className="size-3.5 shrink-0 text-[#8B1E1E]" aria-hidden />
                    )}
                    Buah Bibir:{' '}
                    {reputationAssessment.assessment.trafficLevel === 'sepi'
                      ? 'Sepi'
                      : reputationAssessment.assessment.trafficLevel === 'ramai'
                        ? 'Ramai'
                        : 'Normal'}
                  </span>
                  <span className="font-semibold tabular-nums">
                    {reputationAssessment.assessment.regularCustomerCount} tamu biasa · Permintaan{' '}
                    {reputationAssessment.assessment.demandImpactPct > 0
                      ? `+${reputationAssessment.assessment.demandImpactPct}%`
                      : `${reputationAssessment.assessment.demandImpactPct}%`}
                  </span>
                  <span className="italic opacity-90">
                    “{reputationAssessment.assessment.wordOfMouth}”
                  </span>
                  {reputationAssessment.isFallback && (
                    <Badge
                      variant="outline"
                      className="ml-auto border-[#C89B3C]/60 bg-white/80 text-[10px] text-[#7A5915]"
                    >
                      Mode Cadangan
                    </Badge>
                  )}
                </div>
              )}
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

      {/* Panel bawah untuk perabot yang diklik/diketuk di Lapau */}
      <UpgradeSheet
        open={decorOpen && renoSheetItem !== null}
        upgradeId={renoSheetItem}
        ownedUpgrades={ownedUpgrades}
        displayedLevel={
          renoSheetItem ? getDisplayedLevel(renoSheetItem, ownedUpgrades, equippedUpgrades) : 0
        }
        cash={cash}
        onBuy={handleBuyUpgrade}
        onSelectVisual={handleSelectVisual}
        onClose={() => setRenoSheetItem(null)}
      />

      {/* Modal Fase Pagi — Pasar & Takar Masak */}
      <MorningModal
        open={!modalsBlocked && phase === 'morning'}
        round={round}
        totalRounds={totalRounds}
        day={day}
        daysInRound={daysInRound}
        mode={mode}
        cash={cash}
        marketPrices={marketPrices}
        previousPrices={previousPrices}
        crowdMultiplier={crowdMultiplier}
        reputation={reputation}
        initialPortions={round === 1 ? undefined : dailyPlan}
        calculateDishHpp={calculateDishHpp}
        validateDailyPlan={validatePlanWithUpgrades}
        maxPortionsPerDish={MAX_PORTIONS_PER_DISH + portionCapBonus}
        onSubmit={handleMorningSubmit}
      />

      {/* Modal Fase Siang — Dialog AI Kato Nan Ampek */}
      <DialogueModal
        open={!modalsBlocked && phase === 'noon' && activeCustomer !== null}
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
        open={!modalsBlocked && phase === 'evening'}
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
