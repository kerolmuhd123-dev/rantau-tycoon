'use client';

import { useMemo, useState, type CSSProperties } from 'react';
import { AlertTriangle, ShoppingBasket, Sparkles, Store, Sunrise } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DAILY_FIXED_OPS,
  DISHES,
  DISH_IDS,
  INGREDIENTS,
  INGREDIENT_IDS,
  MAX_PORTIONS_PER_DISH,
  REPUTATION_HIGH_THRESHOLD,
  REPUTATION_LOW_THRESHOLD,
  STARTING_REPUTATION,
  TOTAL_DAYS,
} from '@/lib/constants';
import { getReputationDemandModifier } from '@/lib/game-engine';
import type {
  DishId,
  GameMode,
  IngredientId,
  IngredientPriceMap,
} from '@/lib/types';
import { cn } from '@/lib/utils';
import { useSettingsStore } from '@/lib/settings';
import { CapitalMeter } from './morning/CapitalMeter';
import { CrowdForecast } from './morning/CrowdForecast';
import { DishCard } from './morning/DishCard';
import { MarketStall } from './morning/MarketStall';
import { getPriceTrend } from './morning/morning-view';

/** Animasi kecil Pasar Pagi; durasi ikut Kecepatan Animasi (--morning-speed) & reduced-motion. */
const MORNING_CSS = `
@keyframes morning-shake { 0%,100% { transform: translateX(0) rotate(0); } 20% { transform: translateX(-3px) rotate(-1.5deg); } 40% { transform: translateX(3px) rotate(1.5deg); } 60% { transform: translateX(-2px) rotate(-1deg); } 80% { transform: translateX(2px) rotate(1deg); } }
.morning-shake { animation: morning-shake calc(700ms * var(--morning-speed, 1)) ease-in-out 250ms 1; }
@keyframes morning-shine { 0% { transform: translateX(-120%) skewX(-20deg); } 60%,100% { transform: translateX(320%) skewX(-20deg); } }
.morning-cta-shine::after { content: ""; position: absolute; inset: 0 auto 0 0; width: 35%; background: linear-gradient(90deg, transparent, rgba(247,220,152,0.55), transparent); animation: morning-shine calc(2600ms * var(--morning-speed, 1)) ease-in-out infinite; pointer-events: none; }
@media (prefers-reduced-motion: reduce) { .morning-shake, .morning-cta-shine::after { animation: none; } }
`;

export interface DishHppResult {
  hpp: number;
  marginRp: number;
  marginPct: number;
}

export interface DailyPlanValidation {
  valid: boolean;
  dailyIngredientCost: number;
  error?: string;
}

export interface MorningModalProps {
  open: boolean;
  round: number;
  totalRounds: number;
  day: number;
  daysInRound: number;
  mode: GameMode;
  cash: number;
  marketPrices: IngredientPriceMap;
  previousPrices?: IngredientPriceMap;
  crowdMultiplier: number;
  /** Reputasi lapau saat ini (0..100) untuk info dampak keramaian & saran porsi. */
  reputation?: number;
  initialPortions?: Record<DishId, number>;
  /** Opsional: injeksi `calculateDishHpp` dari `@/lib/game-engine`. */
  calculateDishHpp?: (dishId: DishId, prices: IngredientPriceMap) => DishHppResult;
  /** Opsional: injeksi `validateDailyPlan` dari `@/lib/game-engine`. */
  validateDailyPlan?: (
    portions: Record<DishId, number>,
    prices: IngredientPriceMap,
    currentCash: number,
  ) => DailyPlanValidation;
  onSubmit: (portions: Record<DishId, number>) => void;
  /** [Eksperimen Toko] Batas porsi per lauk (naik dengan Dapur & Kompor Besar). */
  maxPortionsPerDish?: number;
}

function formatRupiah(amount: number): string {
  const abs = new Intl.NumberFormat('id-ID').format(Math.abs(Math.round(amount)));
  return amount < 0 ? `-Rp ${abs}` : `Rp ${abs}`;
}

function defaultCalculateDishHpp(
  dishId: DishId,
  prices: IngredientPriceMap,
): DishHppResult {
  const dish = DISHES[dishId];
  const rawCost = (
    Object.entries(dish.recipe) as [IngredientId, number | undefined][]
  ).reduce((sum, [ingId, qty]) => sum + (qty ?? 0) * prices[ingId], 0);
  const hpp = Math.round(rawCost);
  const marginRp = dish.price - hpp;
  const marginPct = dish.price > 0 ? Math.round((marginRp / dish.price) * 100) : 0;
  return { hpp, marginRp, marginPct };
}

function defaultValidateDailyPlan(
  portions: Record<DishId, number>,
  prices: IngredientPriceMap,
  currentCash: number,
): DailyPlanValidation {
  let totalPortions = 0;
  let dailyIngredientCost = 0;

  for (const dishId of DISH_IDS) {
    const count = Math.max(0, Math.min(MAX_PORTIONS_PER_DISH, Math.round(portions[dishId] ?? 0)));
    totalPortions += count;
    const { hpp } = defaultCalculateDishHpp(dishId, prices);
    dailyIngredientCost += count * hpp;
  }

  if (totalPortions <= 0) {
    return {
      valid: false,
      dailyIngredientCost,
      error: 'Tentukan minimal 1 porsi lauk untuk dimasak hari ini.',
    };
  }

  if (dailyIngredientCost > currentCash) {
    return {
      valid: false,
      dailyIngredientCost,
      error: `Biaya bahan 1 hari (${formatRupiah(dailyIngredientCost)}) melebihi kas tersedia (${formatRupiah(currentCash)}).`,
    };
  }

  return { valid: true, dailyIngredientCost };
}

function buildRecommendedPortions(
  crowdMultiplier: number,
  reputation: number = STARTING_REPUTATION,
  portionCap: number = MAX_PORTIONS_PER_DISH,
): Record<DishId, number> {
  const repMod = getReputationDemandModifier(reputation);
  const result = {} as Record<DishId, number>;
  for (const dishId of DISH_IDS) {
    const est = Math.round(DISHES[dishId].baseDemandPerDay * crowdMultiplier * repMod);
    result[dishId] = Math.max(0, Math.min(portionCap, est));
  }
  return result;
}

function resolveInitialPortions(
  initialPortions: Record<DishId, number> | undefined,
  crowdMultiplier: number,
  reputation: number = STARTING_REPUTATION,
  portionCap: number = MAX_PORTIONS_PER_DISH,
): Record<DishId, number> {
  if (initialPortions) {
    const hasPositive = DISH_IDS.some((id) => (initialPortions[id] ?? 0) > 0);
    if (hasPositive) {
      const cloned = {} as Record<DishId, number>;
      for (const id of DISH_IDS) {
        cloned[id] = Math.max(
          0,
          Math.min(portionCap, Math.round(initialPortions[id] ?? 0)),
        );
      }
      return cloned;
    }
  }
  return buildRecommendedPortions(crowdMultiplier, reputation, portionCap);
}

type MorningModalBodyProps = Omit<MorningModalProps, 'open'>;

function MorningModalBody({
  round,
  totalRounds,
  day,
  daysInRound,
  cash,
  marketPrices,
  previousPrices,
  crowdMultiplier,
  reputation = STARTING_REPUTATION,
  initialPortions,
  calculateDishHpp = defaultCalculateDishHpp,
  validateDailyPlan = defaultValidateDailyPlan,
  onSubmit,
  maxPortionsPerDish = MAX_PORTIONS_PER_DISH,
}: MorningModalBodyProps) {
  const [portions, setPortions] = useState<Record<DishId, number>>(() =>
    resolveInitialPortions(initialPortions, crowdMultiplier, reputation, maxPortionsPerDish),
  );

  const dishMetrics = useMemo(() => {
    const map = {} as Record<DishId, DishHppResult>;
    for (const id of DISH_IDS) {
      map[id] = calculateDishHpp(id, marketPrices);
    }
    return map;
  }, [calculateDishHpp, marketPrices]);

  const validation = useMemo(
    () => validateDailyPlan(portions, marketPrices, cash),
    [validateDailyPlan, portions, marketPrices, cash],
  );

  const totalPortions = useMemo(
    () => DISH_IDS.reduce((sum, id) => sum + (portions[id] ?? 0), 0),
    [portions],
  );


  const animationSpeed = useSettingsStore((s) => s.animationSpeed);
  const startDay = Math.min(TOTAL_DAYS, day + 1);
  const endDay = Math.min(TOTAL_DAYS, day + daysInRound);

  const updatePortion = (dishId: DishId, nextValue: number) => {
    const clamped = Math.max(0, Math.min(maxPortionsPerDish, Math.round(nextValue)));
    setPortions((prev) => ({ ...prev, [dishId]: clamped }));
  };

  return (
    <DialogContent
      showCloseButton={false}
      data-anim-speed={animationSpeed}
      style={{ '--morning-speed': animationSpeed === 'cepat' ? 0.5 : 1 } as CSSProperties}
      className="flex max-h-[94vh] flex-col gap-0 overflow-hidden border-[#E7E0D6] bg-[#FAF8F5] p-0 text-[#1C1917] sm:max-w-4xl"
    >
      <style>{MORNING_CSS}</style>
      {/* Songket accent bar */}
      <div className="h-1.5 w-full shrink-0 bg-gradient-to-r from-[#8B1E1E] via-[#C89B3C] to-[#8B1E1E]" />

      {/* Header */}
      <DialogHeader className="shrink-0 border-b border-[#E7E0D6] bg-white px-4 py-3 sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Badge className="bg-[#8B1E1E] text-white tabular-nums">
              <Sunrise className="size-3.5 text-[#F7DC98]" />
              Fase Pagi · Babak {round}/{totalRounds}
            </Badge>
            <Badge
              variant="outline"
              className="border-[#E8D49E] bg-[#FDF8EC] text-[#7A5915] tabular-nums"
            >
              Hari {startDay}–{endDay}
            </Badge>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              setPortions(buildRecommendedPortions(crowdMultiplier, reputation, maxPortionsPerDish))
            }
            className="rounded-full border-[#C89B3C]/60 bg-[#FDF8EC] text-[#7A5915] hover:bg-[#F5DFA6]/50"
          >
            <Sparkles className="size-3.5" />
            Terapkan Saran Porsi
          </Button>
        </div>
        <DialogTitle className="mt-1 flex items-center gap-2 text-lg font-extrabold text-[#1C1917]">
          <ShoppingBasket className="size-5 text-[#8B1E1E]" aria-hidden />
          Pasar Pagi &amp; Takar Masak Harian
        </DialogTitle>
        <DialogDescription className="text-xs text-[#57534E]">
          Cek harga pasar, takar porsi, lalu buka lapau — rencana ini dipakai{' '}
          <span className="font-semibold text-[#1C1917] tabular-nums">{daysInRound} hari</span>.
        </DialogDescription>
      </DialogHeader>

      {/* Scrollable Body */}
      <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3 sm:px-5">
        {/* Lapak pasar */}
        <section aria-label="Harga bahan di pasar hari ini">
          <div className="-mx-4 flex snap-x gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-4 sm:overflow-visible sm:px-0">
            {INGREDIENT_IDS.map((ingId) => {
              const def = INGREDIENTS[ingId];
              const refPrice = previousPrices?.[ingId] ?? def.basePrice;
              return (
                <MarketStall
                  key={ingId}
                  id={ingId}
                  name={def.name}
                  unit={def.unit}
                  price={marketPrices[ingId]}
                  trend={getPriceTrend(marketPrices[ingId], refPrice)}
                />
              );
            })}
          </div>
        </section>

        <CrowdForecast multiplier={crowdMultiplier} />

        {reputation < REPUTATION_LOW_THRESHOLD && (
          <div
            data-testid="morning-reputation-hint"
            className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-[#991B1B]"
          >
            <AlertTriangle className="size-4 shrink-0 text-[#B91C1C]" aria-hidden />
            <span>
              <strong className="font-bold tabular-nums">Reputasi rendah ({Math.round(reputation)}/100):</strong>{' '}
              AI akan memangkas arus pelanggan babak ini. Pertimbangkan kurangi porsi agar sisa lauk tidak menumpuk.
            </span>
          </div>
        )}

        {reputation >= REPUTATION_HIGH_THRESHOLD && (
          <div
            data-testid="morning-reputation-hint"
            className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900"
          >
            <Sparkles className="size-4 shrink-0 text-emerald-700" aria-hidden />
            <span>
              <strong className="font-bold tabular-nums">Reputasi harum ({Math.round(reputation)}/100):</strong>{' '}
              Buah bibir pasar sedang bagus — pelanggan akan datang lebih ramai babak ini!
            </span>
          </div>
        )}

        {/* Kartu lauk */}
        <section aria-label="Takar porsi 5 lauk andalan" className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold tracking-wider text-[#57534E] uppercase">5 Lauk Andalan</h3>
            <span className="rounded-full bg-[#8B1E1E]/10 px-2.5 py-0.5 text-xs font-bold text-[#8B1E1E] tabular-nums">
              Total {totalPortions} porsi/hari
            </span>
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {DISH_IDS.map((dishId) => {
              const dish = DISHES[dishId];
              const { hpp, marginRp, marginPct } = dishMetrics[dishId];
              return (
                <DishCard
                  key={dishId}
                  id={dishId}
                  name={dish.name}
                  description={dish.description}
                  price={dish.price}
                  count={portions[dishId] ?? 0}
                  cap={maxPortionsPerDish}
                  hpp={hpp}
                  marginRp={marginRp}
                  marginPct={marginPct}
                  onChange={(next) => updatePortion(dishId, next)}
                />
              );
            })}
          </div>
        </section>
      </div>

      {/* Sticky Footer: Meteran Modal & Buka Lapau */}
      <footer className="shrink-0 space-y-2 border-t border-[#E7E0D6] bg-white px-4 py-3 sm:px-5">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:gap-4">
          <CapitalMeter
            dailyCost={validation.dailyIngredientCost}
            cash={cash}
            invalid={!validation.valid}
          />
          <Button
            type="button"
            disabled={!validation.valid}
            onClick={() => onSubmit(portions)}
            className={cn(
              'relative h-12 shrink-0 overflow-hidden rounded-2xl bg-[#8B1E1E] px-6 text-base font-extrabold text-white shadow-md transition active:scale-95 hover:bg-[#731818] disabled:bg-[#D6CEC2] disabled:text-[#57534E] disabled:shadow-none motion-reduce:transition-none',
              validation.valid && 'morning-cta-shine',
            )}
          >
            <Store className="size-5 text-[#F7DC98]" />
            Buka Lapau!
          </Button>
        </div>
        <p className="text-[10px] text-[#57534E] tabular-nums">
          Ops tetap {formatRupiah(DAILY_FIXED_OPS)}/hari dipotong otomatis.
        </p>
        {!validation.valid && validation.error && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-[#B91C1C]"
          >
            <AlertTriangle className="size-4 shrink-0" />
            <span>{validation.error}</span>
          </div>
        )}
      </footer>
    </DialogContent>
  );
}

export function MorningModal({ open, ...props }: MorningModalProps) {
  return (
    <Dialog open={open} disablePointerDismissal>
      {open && (
        <MorningModalBody
          key={`${props.round}-${props.day}`}
          {...props}
        />
      )}
    </Dialog>
  );
}
