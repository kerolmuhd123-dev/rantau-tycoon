'use client';

import { useMemo, useState } from 'react';
import Image from 'next/image';
import {
  AlertTriangle,
  CloudRain,
  Flame,
  Minus,
  Plus,
  RotateCcw,
  Store,
  Sun,
  Sunrise,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Slider } from '@/components/ui/slider';
import {
  DAILY_FIXED_OPS,
  DISHES,
  DISH_IDS,
  INGREDIENTS,
  INGREDIENT_IDS,
  MAX_PORTIONS_PER_DISH,
  TOTAL_DAYS,
} from '@/lib/constants';
import type {
  DishId,
  GameMode,
  IngredientId,
  IngredientPriceMap,
} from '@/lib/types';
import { cn } from '@/lib/utils';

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

function buildRecommendedPortions(crowdMultiplier: number): Record<DishId, number> {
  const result = {} as Record<DishId, number>;
  for (const dishId of DISH_IDS) {
    const est = Math.round(DISHES[dishId].baseDemandPerDay * crowdMultiplier);
    result[dishId] = Math.max(0, Math.min(MAX_PORTIONS_PER_DISH, est));
  }
  return result;
}

function resolveInitialPortions(
  initialPortions: Record<DishId, number> | undefined,
  crowdMultiplier: number,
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
  return buildRecommendedPortions(crowdMultiplier);
}

function getCrowdInfo(multiplier: number) {
  if (multiplier < 0.9) {
    return {
      label: 'Agak Sepi / Hujan',
      hint: 'Kurangi porsi lauk mahal agar sisa lauk (food waste) tidak membengkak.',
      tone: 'border-amber-200 bg-amber-50 text-amber-900',
      Icon: CloudRain,
    };
  }
  if (multiplier > 1.1) {
    return {
      label: 'Ramai / Hari Gajian',
      hint: 'Permintaan melonjak! Tambah porsi lauk andalan bermargin baik.',
      tone: 'border-emerald-200 bg-emerald-50 text-emerald-900',
      Icon: Flame,
    };
  }
  return {
    label: 'Ramai Normal',
    hint: 'Permintaan stabil. Sesuaikan porsi dengan bahan yang sedang hemat.',
    tone: 'border-[#E8D49E] bg-[#FDF8EC] text-[#7A5915]',
    Icon: Sun,
  };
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
  initialPortions,
  calculateDishHpp = defaultCalculateDishHpp,
  validateDailyPlan = defaultValidateDailyPlan,
  onSubmit,
  maxPortionsPerDish = MAX_PORTIONS_PER_DISH,
}: MorningModalBodyProps) {
  const [portions, setPortions] = useState<Record<DishId, number>>(() =>
    resolveInitialPortions(initialPortions, crowdMultiplier, maxPortionsPerDish),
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

  const cashUsagePct =
    cash > 0 ? Math.min(100, Math.round((validation.dailyIngredientCost / cash) * 100)) : 100;

  const crowd = getCrowdInfo(crowdMultiplier);
  const CrowdIcon = crowd.Icon;
  const startDay = Math.min(TOTAL_DAYS, day + 1);
  const endDay = Math.min(TOTAL_DAYS, day + daysInRound);

  const updatePortion = (dishId: DishId, nextValue: number) => {
    const clamped = Math.max(0, Math.min(maxPortionsPerDish, Math.round(nextValue)));
    setPortions((prev) => ({ ...prev, [dishId]: clamped }));
  };

  return (
    <DialogContent
      showCloseButton={false}
      className="flex max-h-[92vh] flex-col gap-0 overflow-hidden border-[#E7E0D6] bg-[#FAF8F5] p-0 text-[#1C1917] sm:max-w-3xl"
    >
      {/* Songket accent bar */}
      <div className="h-1.5 w-full shrink-0 bg-gradient-to-r from-[#8B1E1E] via-[#C89B3C] to-[#8B1E1E]" />

      {/* Header */}
      <DialogHeader className="shrink-0 border-b border-[#E7E0D6] bg-white px-5 py-3.5">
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
              Hari {startDay}–{endDay} ({daysInRound} hari)
            </Badge>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={() => setPortions(buildRecommendedPortions(crowdMultiplier))}
            className="text-[#8B1E1E] hover:bg-[#8B1E1E]/10"
          >
            <RotateCcw className="size-3" />
            Terapkan Saran Porsi
          </Button>
        </div>
        <DialogTitle className="mt-1 text-lg font-bold text-[#1C1917]">
          Pasar Pagi &amp; Takar Masak Harian
        </DialogTitle>
        <DialogDescription className="text-xs text-[#57534E]">
          Atur rencana porsi masak per hari. Validasi modal mengecek belanja bahan 1 hari,
          lalu arus kas diputar bergulir selama{' '}
          <span className="font-semibold text-[#1C1917] tabular-nums">{daysInRound} hari</span>.
        </DialogDescription>
      </DialogHeader>

      {/* Scrollable Body */}
      <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
        {/* Market Prices + Crowd Forecast */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold tracking-wider text-[#57534E] uppercase">
              Harga 4 Bahan Pasar Hari Ini
            </h3>
            <span className="text-[11px] text-[#57534E]">
              Delta dibanding {previousPrices ? 'babak lalu' : 'harga dasar'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {INGREDIENT_IDS.map((ingId) => {
              const def = INGREDIENTS[ingId];
              const price = marketPrices[ingId];
              const refPrice = previousPrices?.[ingId] ?? def.basePrice;
              const diff = price - refPrice;
              const diffPct = refPrice > 0 ? Math.round((diff / refPrice) * 100) : 0;

              return (
                <div
                  key={ingId}
                  className="flex flex-col gap-1 rounded-xl border border-[#E7E0D6] bg-white p-2.5"
                >
                  <div className="flex items-center gap-2">
                    <Image
                      src={`/assets/icons/${ingId}.png`}
                      alt={def.name}
                      width={48}
                      height={48}
                      unoptimized
                      className="size-7 shrink-0 rounded-md bg-[#FAF8F5] object-contain p-0.5 [image-rendering:pixelated]"
                    />
                    <span className="truncate text-xs font-semibold text-[#1C1917]">
                      {def.name}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between gap-1 pt-0.5">
                    <span className="text-xs font-bold text-[#1C1917] tabular-nums">
                      {formatRupiah(price)}
                      <span className="text-[10px] font-normal text-[#57534E]">
                        /{def.unit}
                      </span>
                    </span>
                    {diff > 0 ? (
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-[#B91C1C] tabular-nums">
                        <TrendingUp className="size-3" />
                        ▲+{diffPct}%
                      </span>
                    ) : diff < 0 ? (
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-700 tabular-nums">
                        <TrendingDown className="size-3" />
                        ▼{diffPct}%
                      </span>
                    ) : (
                      <span className="text-[10px] font-medium text-[#57534E]">
                        • Stabil
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Crowd Forecast Banner */}
          <div
            className={cn(
              'flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs',
              crowd.tone,
            )}
          >
            <CrowdIcon className="mt-0.5 size-4 shrink-0" />
            <div className="flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold">
                  Ramalan Keramaian: {crowd.label}
                </span>
                <Badge
                  variant="outline"
                  className="border-current/30 bg-white/70 text-[11px] font-semibold text-current tabular-nums"
                >
                  Permintaan ×{crowdMultiplier.toFixed(2)}
                </Badge>
              </div>
              <p className="mt-0.5 text-[11px] opacity-90">{crowd.hint}</p>
            </div>
          </div>
        </section>

        {/* 5 Dishes Portion Controls */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold tracking-wider text-[#57534E] uppercase">
              Takar Porsi Masak Harian (5 Lauk Andalan)
            </h3>
            <span className="text-xs font-semibold text-[#8B1E1E] tabular-nums">
              Total: {totalPortions} porsi/hari
            </span>
          </div>

          <div className="space-y-2.5">
            {DISH_IDS.map((dishId) => {
              const dish = DISHES[dishId];
              const count = portions[dishId] ?? 0;
              const { hpp, marginRp, marginPct } = dishMetrics[dishId];
              const dishDailyCost = count * hpp;

              const marginColor =
                marginPct >= 40
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : marginPct >= 25
                    ? 'border-amber-200 bg-amber-50 text-amber-800'
                    : 'border-red-200 bg-red-50 text-red-800';

              return (
                <div
                  key={dishId}
                  className="rounded-xl border border-[#E7E0D6] bg-white p-3 transition-colors hover:border-[#C89B3C]/60"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5">
                      <Image
                        src={`/assets/icons/${dishId}.png`}
                        alt={dish.name}
                        width={48}
                        height={48}
                        unoptimized
                        className="size-10 shrink-0 rounded-lg bg-[#FAF8F5] object-contain p-1 ring-1 ring-[#E7E0D6] [image-rendering:pixelated]"
                      />
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-bold text-[#1C1917]">
                            {dish.name}
                          </span>
                          <span className="text-xs font-semibold text-[#8B1E1E] tabular-nums">
                            {formatRupiah(dish.price)}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#57534E]">{dish.description}</p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] tabular-nums">
                          <span className="rounded bg-[#FAF8F5] px-1.5 py-0.5 text-[#57534E] ring-1 ring-[#E7E0D6]">
                            HPP {formatRupiah(hpp)}
                          </span>
                          <span
                            className={cn(
                              'rounded border px-1.5 py-0.5 font-semibold',
                              marginColor,
                            )}
                          >
                            Margin {marginPct}% (+{formatRupiah(marginRp)})
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Stepper + Daily Subtotal */}
                    <div className="flex flex-col items-end gap-1">
                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          variant="outline"
                          size="icon-xs"
                          onClick={() => updatePortion(dishId, count - 5)}
                          disabled={count <= 0}
                          aria-label={`Kurangi 5 porsi ${dish.name}`}
                          className="border-[#E7E0D6] bg-[#FAF8F5] hover:bg-[#F5EFE6]"
                        >
                          <Minus className="size-3" />
                        </Button>
                        <span className="min-w-[68px] rounded-md bg-[#FAF8F5] px-2 py-0.5 text-center text-xs font-bold text-[#1C1917] ring-1 ring-[#E7E0D6] tabular-nums">
                          {count} porsi
                        </span>
                        <Button
                          type="button"
                          variant="outline"
                          size="icon-xs"
                          onClick={() => updatePortion(dishId, count + 5)}
                          disabled={count >= maxPortionsPerDish}
                          aria-label={`Tambah 5 porsi ${dish.name}`}
                          className="border-[#E7E0D6] bg-[#FAF8F5] hover:bg-[#F5EFE6]"
                        >
                          <Plus className="size-3" />
                        </Button>
                      </div>
                      <span className="text-[11px] text-[#57534E] tabular-nums">
                        Bahan: <strong className="text-[#1C1917]">{formatRupiah(dishDailyCost)}</strong>/hari
                      </span>
                    </div>
                  </div>

                  {/* Base UI Slider — single-element array guarantees 1 thumb */}
                  <div className="mt-2.5 flex items-center gap-3">
                    <span className="w-4 text-[10px] text-[#57534E] tabular-nums">0</span>
                    <Slider
                      aria-label={`Porsi harian ${dish.name}`}
                      value={[count]}
                      min={0}
                      max={maxPortionsPerDish}
                      step={1}
                      onValueChange={(val) => {
                        const next = Array.isArray(val) ? val[0] : val;
                        if (typeof next === 'number') {
                          updatePortion(dishId, next);
                        }
                      }}
                      className="[&_[data-slot=slider-range]]:bg-[#8B1E1E] [&_[data-slot=slider-thumb]]:border-[#8B1E1E]"
                    />
                    <span className="w-7 text-right text-[10px] text-[#57534E] tabular-nums">
                      {maxPortionsPerDish}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Sticky Footer: Capital Check & Buka Lapau CTA */}
      <footer className="shrink-0 space-y-2.5 border-t border-[#E7E0D6] bg-white px-5 py-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="space-y-0.5">
            <p className="text-[#57534E]">
              Biaya Bahan 1 Hari vs Kas Tersedia{' '}
              <span className="text-[11px] text-[#57534E] tabular-nums">
                (Ops tetap {formatRupiah(DAILY_FIXED_OPS)}/hari)
              </span>
            </p>
            <p className="text-sm font-bold text-[#1C1917] tabular-nums">
              <span
                className={
                  validation.dailyIngredientCost > cash ? 'text-[#B91C1C]' : 'text-[#8B1E1E]'
                }
              >
                {formatRupiah(validation.dailyIngredientCost)}
              </span>{' '}
              <span className="font-normal text-[#57534E]">/ {formatRupiah(cash)}</span>
            </p>
          </div>

          <Button
            type="button"
            disabled={!validation.valid}
            onClick={() => onSubmit(portions)}
            className="h-10 rounded-xl bg-[#8B1E1E] px-5 text-sm font-bold text-white shadow-sm hover:bg-[#731818] disabled:bg-[#D6CEC2] disabled:text-[#57534E]"
          >
            <Store className="size-4 text-[#F7DC98]" />
            Buka Lapau!
          </Button>
        </div>

        {/* Working capital bar */}
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E7E0D6]">
          <div
            className={cn(
              'h-full rounded-full transition-all',
              validation.dailyIngredientCost > cash
                ? 'bg-[#B91C1C]'
                : cashUsagePct > 70
                  ? 'bg-[#C89B3C]'
                  : 'bg-emerald-600',
            )}
            style={{ width: `${cashUsagePct}%` }}
          />
        </div>

        {!validation.valid && validation.error && (
          <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-[#B91C1C]">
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
