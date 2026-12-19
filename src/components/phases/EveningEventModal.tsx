'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Coins,
  HandCoins,
  HeartHandshake,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Star,
  Sunset,
} from 'lucide-react';
import loreData from '../../../data/minang-lore.json';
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
  DISH_IDS,
  INGREDIENTS,
  INGREDIENT_IDS,
  TOTAL_DAYS,
} from '@/lib/constants';
import { eventResponseSchema } from '@/lib/schemas';
import type {
  DishId,
  EmployeeId,
  EmployeeState,
  EventCategory,
  EventChoice,
  EventRequest,
  EventResponse,
  IngredientId,
  IngredientPriceMap,
  LoreId,
  RoundSummary,
} from '@/lib/types';
import { cn } from '@/lib/utils';
import { RoundReport } from './settlement/RoundReport';

interface LoreRecord {
  id: LoreId;
  title: string;
  minangTerm: string;
}

const LORE_BY_ID = new Map<LoreId, LoreRecord>(
  (loreData as LoreRecord[]).map((item) => [item.id, item]),
);

const CATEGORY_META: Record<
  EventCategory,
  { label: string; className: string }
> = {
  pasar: {
    label: 'Pasar & Bahan',
    className: 'border-amber-200 bg-amber-50 text-amber-900',
  },
  karyawan: {
    label: 'Tim Kongsi',
    className: 'border-[#C89B3C]/60 bg-[#FDF8EC] text-[#7A5915]',
  },
  budaya: {
    label: 'Adat & Budaya',
    className: 'border-[#8B1E1E]/30 bg-[#8B1E1E]/10 text-[#8B1E1E]',
  },
  pelanggan: {
    label: 'Pelanggan Lapau',
    className: 'border-emerald-200 bg-emerald-50 text-emerald-900',
  },
};

function formatRupiah(amount: number): string {
  const abs = new Intl.NumberFormat('id-ID').format(Math.abs(Math.round(amount)));
  return amount < 0 ? `-Rp ${abs}` : `Rp ${abs}`;
}

function formatSignedRupiah(amount: number): string {
  const abs = new Intl.NumberFormat('id-ID').format(Math.abs(Math.round(amount)));
  if (amount > 0) return `+Rp ${abs}`;
  if (amount < 0) return `-Rp ${abs}`;
  return 'Rp 0';
}

function findHighestPriceIngredient(prices: IngredientPriceMap): IngredientId {
  let highest: IngredientId = INGREDIENT_IDS[0];
  let bestRatio = -Infinity;

  for (const id of INGREDIENT_IDS) {
    const base = INGREDIENTS[id].basePrice;
    const ratio = base > 0 ? (prices[id] - base) / base : 0;
    if (ratio > bestRatio) {
      bestRatio = ratio;
      highest = id;
    }
  }
  return highest;
}

function findHighestWasteDish(summary?: RoundSummary | null): DishId | null {
  if (!summary) return null;
  let worstDish: DishId | null = null;
  let maxWaste = 0;

  for (const dishId of DISH_IDS) {
    const waste = summary.wastedPortions[dishId] ?? 0;
    if (waste > maxWaste) {
      maxWaste = waste;
      worstDish = dishId;
    }
  }
  return worstDish;
}

async function defaultFetchEvent(
  request: EventRequest,
  signal?: AbortSignal,
): Promise<EventResponse> {
  const response = await fetch('/api/ai/event', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
    signal,
  });
  if (!response.ok) {
    throw new Error(`Server merespons status ${response.status}`);
  }
  const raw: unknown = await response.json();
  const parsed = eventResponseSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error('Format peristiwa sore dari AI tidak valid.');
  }
  return parsed.data;
}

export interface EveningEventModalProps {
  open: boolean;
  round: number;
  totalRounds: number;
  day: number;
  cash: number;
  reputation: number;
  teamMorale: number;
  marketPrices: IngredientPriceMap;
  lastRoundSummary?: RoundSummary | null;
  pastEventThemes: string[];
  employees: EmployeeState[];
  unlockedLoreIds?: LoreId[];
  /** Opsional: event yang sudah tersimpan di store/localStorage. */
  initialEvent?: EventResponse | null;
  /** Opsional: dipanggil saat event baru dimuat agar parent bisa menyimpannya. */
  onEventLoaded?: (event: EventResponse) => void;
  /** Dipanggil setelah pemain memilih opsi dan menekan tombol lanjut. */
  onConfirmChoice: (choice: EventChoice) => void;
  /** Opsional override untuk pengujian; default memanggil `POST /api/ai/event`. */
  fetchEvent?: (request: EventRequest) => Promise<EventResponse>;
}

type EveningEventBodyProps = Omit<EveningEventModalProps, 'open'>;

function EveningEventBody({
  round,
  totalRounds,
  day,
  cash,
  reputation,
  teamMorale,
  marketPrices,
  lastRoundSummary = null,
  pastEventThemes,
  employees,
  unlockedLoreIds = [],
  initialEvent = null,
  onEventLoaded,
  onConfirmChoice,
  fetchEvent,
}: EveningEventBodyProps) {
  const [event, setEvent] = useState<EventResponse | null>(initialEvent);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>(
    initialEvent ? 'ready' : 'loading',
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [selectedChoice, setSelectedChoice] = useState<EventChoice | null>(null);

  const onEventLoadedRef = useRef(onEventLoaded);
  useEffect(() => {
    onEventLoadedRef.current = onEventLoaded;
  }, [onEventLoaded]);

  const fetchEventRef = useRef(fetchEvent);
  useEffect(() => {
    fetchEventRef.current = fetchEvent;
  }, [fetchEvent]);

  const eventRequest = useMemo<EventRequest>(
    () => ({
      round,
      day,
      cash: Math.round(cash),
      reputation: Math.max(0, Math.min(100, Math.round(reputation))),
      teamMorale: Math.max(0, Math.min(100, Math.round(teamMorale))),
      highestPriceIngredient: findHighestPriceIngredient(marketPrices),
      highestWasteDish: findHighestWasteDish(lastRoundSummary),
      pastEventThemes: pastEventThemes.slice(-10),
      employees: employees.map(({ id, name, role, mato }) => ({
        id,
        name,
        role,
        mato,
      })),
    }),
    [
      round,
      day,
      cash,
      reputation,
      teamMorale,
      marketPrices,
      lastRoundSummary,
      pastEventThemes,
      employees,
    ],
  );

  const employeeNameMap = useMemo(() => {
    const map = new Map<EmployeeId, string>();
    for (const emp of employees) {
      map.set(emp.id, emp.name);
    }
    return map;
  }, [employees]);

  useEffect(() => {
    if (initialEvent) return;
    const controller = new AbortController();
    let cancelled = false;

    const load = async () => {
      try {
        const customFetcher = fetchEventRef.current;
        const data = customFetcher
          ? await customFetcher(eventRequest)
          : await defaultFetchEvent(eventRequest, controller.signal);
        if (cancelled) return;
        setEvent(data);
        setStatus('ready');
        onEventLoadedRef.current?.(data);
      } catch (err) {
        if (cancelled) return;
        if (err instanceof Error && err.name === 'AbortError') return;
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'Gagal memuat peristiwa sore dari AI.',
        );
        setStatus('error');
      }
    };

    void load();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [initialEvent, eventRequest]);

  const handleRetry = async () => {
    setStatus('loading');
    setErrorMessage(null);
    try {
      const customFetcher = fetchEventRef.current;
      const data = customFetcher
        ? await customFetcher(eventRequest)
        : await defaultFetchEvent(eventRequest);
      setEvent(data);
      setStatus('ready');
      onEventLoadedRef.current?.(data);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Gagal memuat peristiwa sore dari AI.',
      );
      setStatus('error');
    }
  };

  const isFinalRound = day >= TOTAL_DAYS || round >= totalRounds;
  const unlockedLoreCard =
    selectedChoice?.effects.unlockLoreId &&
    !unlockedLoreIds.includes(selectedChoice.effects.unlockLoreId)
      ? LORE_BY_ID.get(selectedChoice.effects.unlockLoreId) ?? null
      : null;

  return (
    <DialogContent
      showCloseButton={false}
      className="flex max-h-[92vh] flex-col gap-0 overflow-hidden border-[#E7E0D6] bg-[#FAF8F5] p-0 text-[#1C1917] sm:max-w-2xl"
    >
      {/* Songket accent bar */}
      <div className="h-1.5 w-full shrink-0 bg-gradient-to-r from-[#8B1E1E] via-[#C89B3C] to-[#8B1E1E]" />

      {/* Header */}
      <DialogHeader className="shrink-0 border-b border-[#E7E0D6] bg-white px-5 py-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge className="bg-[#8B1E1E] text-white tabular-nums">
              <Sunset className="size-3.5 text-[#F7DC98]" />
              Fase Sore · Babak {round}/{totalRounds} · Hari {day}/{TOTAL_DAYS}
            </Badge>
            {event && (
              <Badge
                variant="outline"
                className={cn(
                  'text-xs font-semibold',
                  CATEGORY_META[event.category].className,
                )}
              >
                {CATEGORY_META[event.category].label}
              </Badge>
            )}
          </div>

          {event?.isFallback && (
            <Badge
              variant="outline"
              className="border-amber-300 bg-amber-50 text-amber-900"
            >
              <ShieldAlert className="size-3" />
              Mode Cadangan
            </Badge>
          )}
        </div>

        <DialogTitle className="mt-1 text-lg font-bold text-[#1C1917]">
          {event ? event.title : 'Peristiwa Sore di Tanah Rantau'}
        </DialogTitle>
        <DialogDescription className="text-xs text-[#57534E]">
          Setiap keputusan sore hari memengaruhi kas, reputasi, moral tim, atau catatan panjar kongsi.
        </DialogDescription>
      </DialogHeader>

      {/* Scrollable Body */}
      <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
        <RoundReport round={round} summary={lastRoundSummary} />
        {status === 'loading' && (
          <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-[#E7E0D6] bg-white px-6 py-12 text-center">
            <div className="flex size-12 items-center justify-center rounded-full bg-[#FDF8EC] ring-1 ring-[#E8D49E]">
              <Loader2 className="size-6 animate-spin text-[#8B1E1E]" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-bold text-[#1C1917]">
                Menyusun Peristiwa Sore...
              </p>
              <p className="max-w-sm text-xs text-[#57534E]">
                AI Event Director sedang menyesuaikan dilema perantauan dengan
                kondisi kas, harga pasar, dan moral tim kongsi kamu.
              </p>
            </div>
          </div>
        )}

        {status === 'error' && (
          <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-red-200 bg-red-50/70 px-6 py-10 text-center">
            <AlertCircle className="size-8 text-[#B91C1C]" />
            <div className="space-y-1">
              <p className="text-sm font-bold text-[#B91C1C]">
                Peristiwa Sore Gagal Dimuat
              </p>
              <p className="text-xs text-[#57534E]">
                {errorMessage ?? 'Terjadi gangguan saat menghubungi server.'}
              </p>
            </div>
            <Button
              type="button"
              onClick={handleRetry}
              className="bg-[#8B1E1E] text-white hover:bg-[#731818]"
            >
              <RefreshCw className="size-4" />
              Coba Muat Ulang
            </Button>
          </div>
        )}

        {status === 'ready' && event && (
          <>
            {/* Narrative & Cultural Context */}
            <div className="space-y-3 rounded-xl border border-[#E7E0D6] bg-white p-4">
              <p className="text-sm leading-relaxed text-[#1C1917]">
                {event.narrative}
              </p>
              <div className="flex items-start gap-2.5 rounded-lg border border-[#E8D49E] bg-[#FDF8EC] px-3 py-2.5">
                <Sparkles className="mt-0.5 size-4 shrink-0 text-[#C89B3C]" />
                <div>
                  <p className="text-[11px] font-bold tracking-wide text-[#7A5915] uppercase">
                    Konteks Budaya Minangkabau
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-[#57534E]">
                    {event.culturalContext}
                  </p>
                </div>
              </div>
            </div>

            {/* Choices or Outcome */}
            {!selectedChoice ? (
              <div className="space-y-2.5">
                <p className="text-xs font-bold tracking-wider text-[#57534E] uppercase">
                  Pilih Keputusan Kongsi (3 Opsi)
                </p>

                <div className="space-y-2.5">
                  {event.choices.map((choice, idx) => {
                    const { effects } = choice;
                    const panjarAmount = effects.panjarAmount ?? 0;
                    const hasPanjar =
                      panjarAmount > 0 && Boolean(effects.panjarEmployeeId);
                    const panjarEmpName = effects.panjarEmployeeId
                      ? employeeNameMap.get(effects.panjarEmployeeId) ??
                        effects.panjarEmployeeId
                      : null;

                    return (
                      <button
                        key={choice.id}
                        type="button"
                        onClick={() => setSelectedChoice(choice)}
                        className="group flex w-full flex-col gap-2 rounded-xl border border-[#E7E0D6] bg-white p-3.5 text-left transition-all hover:border-[#8B1E1E] hover:bg-[#FDF8EC]/50 focus-visible:ring-2 focus-visible:ring-[#C89B3C] focus-visible:outline-none"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-start gap-2.5">
                            <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md bg-[#FAF8F5] text-xs font-bold text-[#8B1E1E] ring-1 ring-[#E7E0D6] group-hover:bg-[#8B1E1E] group-hover:text-white tabular-nums">
                              {idx + 1}
                            </span>
                            <div>
                              <p className="text-sm font-bold text-[#1C1917] group-hover:text-[#8B1E1E]">
                                {choice.label}
                              </p>
                              {choice.katoHint && (
                                <p className="mt-0.5 text-[11px] font-medium text-[#7A5915]">
                                  {choice.katoHint}
                                </p>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Impact Preview Badges */}
                        <div className="flex flex-wrap items-center gap-1.5 pl-8 tabular-nums">
                          {effects.cashDelta !== 0 && (
                            <Badge
                              variant="outline"
                              className={cn(
                                'text-[11px] font-semibold',
                                effects.cashDelta > 0
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                  : 'border-red-200 bg-red-50 text-[#B91C1C]',
                              )}
                            >
                              <Coins className="size-3" />
                              Kas {formatSignedRupiah(effects.cashDelta)}
                            </Badge>
                          )}

                          {effects.reputationDelta !== 0 && (
                            <Badge
                              variant="outline"
                              className={cn(
                                'text-[11px] font-semibold',
                                effects.reputationDelta > 0
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                  : 'border-red-200 bg-red-50 text-[#B91C1C]',
                              )}
                            >
                              <Star className="size-3" />
                              Reputasi{' '}
                              {effects.reputationDelta > 0
                                ? `+${effects.reputationDelta}`
                                : effects.reputationDelta}
                            </Badge>
                          )}

                          {effects.moraleDelta !== 0 && (
                            <Badge
                              variant="outline"
                              className={cn(
                                'text-[11px] font-semibold',
                                effects.moraleDelta > 0
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                  : 'border-red-200 bg-red-50 text-[#B91C1C]',
                              )}
                            >
                              <HeartHandshake className="size-3" />
                              Moral{' '}
                              {effects.moraleDelta > 0
                                ? `+${effects.moraleDelta}`
                                : effects.moraleDelta}
                            </Badge>
                          )}

                          {hasPanjar && panjarEmpName && (
                            <Badge
                              variant="outline"
                              className="border-[#C89B3C] bg-[#FDF8EC] text-[11px] font-bold text-[#7A5915]"
                            >
                              <HandCoins className="size-3 text-[#C89B3C]" />
                              Panjar {panjarEmpName}: {formatRupiah(panjarAmount)}
                            </Badge>
                          )}

                          {effects.unlockLoreId && (
                            <Badge
                              variant="outline"
                              className="border-[#8B1E1E]/30 bg-[#8B1E1E]/5 text-[11px] font-semibold text-[#8B1E1E]"
                            >
                              <BookOpen className="size-3" />
                              Buka Kartu Tambo
                            </Badge>
                          )}
                        </div>

                        {hasPanjar && (
                          <p className="pl-8 text-[11px] text-[#57534E]">
                            * Panjar memotong kas sekarang &amp; dipotong dari jatah Mato karyawan di Hari ke-100 (tidak mengurangi Laba Kotor/Zakat).
                          </p>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              /* Selected Choice Outcome Summary */
              <div className="space-y-3">
                <div className="rounded-xl border border-[#C89B3C] bg-white p-4 shadow-xs">
                  <div className="flex items-center gap-2 text-xs font-bold tracking-wider text-[#8B1E1E] uppercase">
                    <CheckCircle2 className="size-4 text-emerald-600" />
                    Hasil Keputusan: {selectedChoice.label}
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-[#1C1917]">
                    {selectedChoice.outcomeText}
                  </p>

                  {/* Applied deltas recap */}
                  <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-[#E7E0D6] pt-3 tabular-nums">
                    {selectedChoice.effects.cashDelta !== 0 && (
                      <Badge
                        variant="outline"
                        className={cn(
                          'text-xs font-semibold',
                          selectedChoice.effects.cashDelta > 0
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                            : 'border-red-200 bg-red-50 text-[#B91C1C]',
                        )}
                      >
                        <Coins className="size-3" />
                        Kas {formatSignedRupiah(selectedChoice.effects.cashDelta)}
                      </Badge>
                    )}
                    {selectedChoice.effects.reputationDelta !== 0 && (
                      <Badge
                        variant="outline"
                        className={cn(
                          'text-xs font-semibold',
                          selectedChoice.effects.reputationDelta > 0
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                            : 'border-red-200 bg-red-50 text-[#B91C1C]',
                        )}
                      >
                        <Star className="size-3" />
                        Reputasi{' '}
                        {selectedChoice.effects.reputationDelta > 0
                          ? `+${selectedChoice.effects.reputationDelta}`
                          : selectedChoice.effects.reputationDelta}
                      </Badge>
                    )}
                    {selectedChoice.effects.moraleDelta !== 0 && (
                      <Badge
                        variant="outline"
                        className={cn(
                          'text-xs font-semibold',
                          selectedChoice.effects.moraleDelta > 0
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                            : 'border-red-200 bg-red-50 text-[#B91C1C]',
                        )}
                      >
                        <HeartHandshake className="size-3" />
                        Moral{' '}
                        {selectedChoice.effects.moraleDelta > 0
                          ? `+${selectedChoice.effects.moraleDelta}`
                          : selectedChoice.effects.moraleDelta}
                      </Badge>
                    )}
                    {(selectedChoice.effects.panjarAmount ?? 0) > 0 &&
                      selectedChoice.effects.panjarEmployeeId && (
                        <Badge
                          variant="outline"
                          className="border-[#C89B3C] bg-[#FDF8EC] text-xs font-bold text-[#7A5915]"
                        >
                          <HandCoins className="size-3 text-[#C89B3C]" />
                          Panjar{' '}
                          {employeeNameMap.get(
                            selectedChoice.effects.panjarEmployeeId,
                          ) ?? selectedChoice.effects.panjarEmployeeId}
                          : {formatRupiah(selectedChoice.effects.panjarAmount ?? 0)}
                          {selectedChoice.effects.panjarReason
                            ? ` (${selectedChoice.effects.panjarReason})`
                            : ''}
                        </Badge>
                      )}
                  </div>
                </div>

                {unlockedLoreCard && (
                  <div className="flex items-start gap-3 rounded-xl border border-[#C89B3C] bg-[#FDF8EC] p-3.5">
                    <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[#8B1E1E] text-[#F7DC98]">
                      <BookOpen className="size-4" />
                    </div>
                    <div>
                      <p className="text-[11px] font-bold tracking-wider text-[#8B1E1E] uppercase">
                        Kartu Buku Tambo Terbuka!
                      </p>
                      <p className="text-sm font-bold text-[#1C1917]">
                        {unlockedLoreCard.title} ({unlockedLoreCard.minangTerm})
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {/* Footer */}
      {selectedChoice && (
        <footer className="flex shrink-0 items-center justify-end border-t border-[#E7E0D6] bg-white px-5 py-3">
          <Button
            type="button"
            onClick={() => onConfirmChoice(selectedChoice)}
            className="h-10 rounded-xl bg-[#8B1E1E] px-5 text-sm font-bold text-white hover:bg-[#731818]"
          >
            {isFinalRound
              ? 'Menuju Tutup Buku Hari ke-100'
              : 'Lanjut ke Babak Berikutnya'}
            <ArrowRight className="size-4 text-[#F7DC98]" />
          </Button>
        </footer>
      )}
    </DialogContent>
  );
}

export function EveningEventModal({ open, ...props }: EveningEventModalProps) {
  return (
    <Dialog open={open} disablePointerDismissal>
      {open && (
        <EveningEventBody
          key={`${props.round}-${props.day}`}
          {...props}
        />
      )}
    </Dialog>
  );
}
