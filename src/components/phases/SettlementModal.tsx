'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import {
  AlertTriangle,
  Award,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  HandCoins,
  Lightbulb,
  Loader2,
  Quote,
  RefreshCw,
  RotateCcw,
  Scale,
  ShieldAlert,
  Sparkles,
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
import {
  DEFAULT_OWNER_SHARE_PCT,
  INITIAL_EMPLOYEES,
  MODE_CONFIG,
  OWNER_SHARE_OPTIONS,
  TOTAL_DAYS,
  TOTAL_LORE_CARDS,
  ZAKAT_RATE,
} from '@/lib/constants';
import { evaluateResponseSchema } from '@/lib/schemas';
import type {
  DecisionLogEntry,
  EmployeeId,
  EmployeeState,
  EvaluateRequest,
  EvaluateResponse,
  GameMode,
  GameOverReason,
  MatoSettlement,
} from '@/lib/types';
import { cn } from '@/lib/utils';
import { SettlementHero } from './settlement/SettlementHero';

export interface SettlementFinancialInput {
  totalSalesRevenue: number;
  totalIngredientCost: number;
  totalFixedOpsCost: number;
  totalOtherNetRp: number;
  /** [Eksperimen Toko] Biaya Investasi Usaha (belanja perabot). */
  totalUpgradeCost?: number;
  employees: EmployeeState[];
}

export interface SettlementModalProps {
  open: boolean;
  mode: GameMode;
  isGameOver: boolean;
  gameOverReason: GameOverReason | null;
  finalDay: number;
  ownerSharePct?: number;
  /** Hasil deterministik dari `calculateMatoSettlement` (jika sudah dihitung store). */
  settlement?: MatoSettlement | null;
  /** Opsional: input mentah P&L bila parent ingin modal menghitung/menyimulasikan Sistem Mato. */
  financialInput?: SettlementFinancialInput;
  /** Opsional: injeksi fungsi `calculateMatoSettlement` dari `@/lib/mato-calc`. */
  calculateSettlement?: (
    input: SettlementFinancialInput & { ownerSharePct?: number },
  ) => MatoSettlement;
  onChangeOwnerSharePct?: (pct: number) => void;
  teamMorale: number;
  totalFoodWastePortions: number;
  katoCorrectCount: number;
  katoTotalCount: number;
  unlockedLoreCount: number;
  decisionLog: DecisionLogEntry[];
  /** Opsional: rapor Mamak yang sudah tersimpan di store/localStorage. */
  initialEvaluation?: EvaluateResponse | null;
  onEvaluationLoaded?: (evaluation: EvaluateResponse) => void;
  onPlayAgain: () => void;
  onOpenTambo?: () => void;
  /** Opsional override untuk pengujian; default memanggil `POST /api/ai/evaluate`. */
  fetchEvaluation?: (request: EvaluateRequest) => Promise<EvaluateResponse>;
}

const GAME_OVER_COPY: Record<
  GameOverReason,
  { title: string; detail: string }
> = {
  cash: {
    title: 'Kas Usaha Habis (Bangkrut)',
    detail:
      'Modal kerja rumah makan tidak mencukupi untuk meneruskan belanja harian di perantauan.',
  },
  reputation: {
    title: 'Reputasi Lapau Merosot (0/100)',
    detail:
      'Kepercayaan pelanggan hilang sehingga meja lapau sepi pengunjung.',
  },
  morale: {
    title: 'Moral Tim Kongsi Runtuh (0/100)',
    detail:
      'Semangat dan kekompakan pekerja kongsi tidak lagi terjaga sehingga usaha harus dihentikan.',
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

/** Rumus deterministik Sistem Mato identik dengan SPEC 5.4 (Review Focus #1). */
function defaultCalculateSettlement(
  input: SettlementFinancialInput & { ownerSharePct?: number },
): MatoSettlement {
  const ownerSharePct = input.ownerSharePct ?? DEFAULT_OWNER_SHARE_PCT;
  const totalUpgradeCost = Math.max(0, Math.round(input.totalUpgradeCost ?? 0));
  const grossProfit = Math.round(
    input.totalSalesRevenue -
      input.totalIngredientCost -
      input.totalFixedOpsCost +
      input.totalOtherNetRp -
      totalUpgradeCost,
  );
  const zakatAmount =
    grossProfit > 0 ? Math.round(grossProfit * ZAKAT_RATE) : 0;
  const netProfit = grossProfit - zakatAmount;
  const ownerShare =
    netProfit > 0 ? Math.round(netProfit * (ownerSharePct / 100)) : 0;
  const employeePool = netProfit > 0 ? netProfit - ownerShare : 0;
  const totalMatoPoints = input.employees.reduce((sum, e) => sum + e.mato, 0);
  const valuePerMato =
    totalMatoPoints > 0 && employeePool > 0
      ? Math.floor(employeePool / totalMatoPoints)
      : 0;

  const employees = input.employees.map((emp) => {
    const totalPanjar = emp.panjarHistory.reduce((s, p) => s + p.amount, 0);
    const grossEntitlement = Math.round(emp.mato * valuePerMato);
    const netTakeHome = grossEntitlement - totalPanjar;
    return {
      id: emp.id,
      name: emp.name,
      role: emp.role,
      mato: emp.mato,
      panjarHistory: emp.panjarHistory,
      totalPanjar,
      grossEntitlement,
      netTakeHome,
      hasRemainingPanjarDebt: netTakeHome < 0,
    };
  });

  return {
    totalSalesRevenue: input.totalSalesRevenue,
    totalIngredientCost: input.totalIngredientCost,
    totalFixedOpsCost: input.totalFixedOpsCost,
    totalOtherNetRp: input.totalOtherNetRp,
    totalUpgradeCost,
    grossProfit,
    zakatAmount,
    netProfit,
    ownerSharePct,
    ownerShare,
    employeePool,
    totalMatoPoints,
    valuePerMato,
    employees,
  };
}

function extractFinancialInput(
  financialInput: SettlementFinancialInput | undefined,
  settlement: MatoSettlement | null | undefined,
): SettlementFinancialInput {
  if (financialInput) return financialInput;
  if (settlement) {
    return {
      totalSalesRevenue: settlement.totalSalesRevenue,
      totalIngredientCost: settlement.totalIngredientCost,
      totalFixedOpsCost: settlement.totalFixedOpsCost,
      totalOtherNetRp: settlement.totalOtherNetRp,
      totalUpgradeCost: settlement.totalUpgradeCost ?? 0,
      employees: settlement.employees.map((e) => ({
        id: e.id,
        name: e.name,
        role: e.role,
        mato: e.mato,
        panjarHistory: e.panjarHistory,
      })),
    };
  }
  return {
    totalSalesRevenue: 0,
    totalIngredientCost: 0,
    totalFixedOpsCost: 0,
    totalOtherNetRp: 0,
    employees: INITIAL_EMPLOYEES,
  };
}

async function defaultFetchEvaluation(
  request: EvaluateRequest,
  signal?: AbortSignal,
): Promise<EvaluateResponse> {
  const response = await fetch('/api/ai/evaluate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
    signal,
  });
  if (!response.ok) {
    throw new Error(`Server merespons status ${response.status}`);
  }
  const raw: unknown = await response.json();
  const parsed = evaluateResponseSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error('Format rapor AI Mentor Mamak tidak valid.');
  }
  return parsed.data;
}

type SettlementBodyProps = Omit<SettlementModalProps, 'open'>;

function SettlementBody({
  mode,
  isGameOver,
  gameOverReason,
  finalDay,
  ownerSharePct = DEFAULT_OWNER_SHARE_PCT,
  settlement = null,
  financialInput,
  calculateSettlement = defaultCalculateSettlement,
  onChangeOwnerSharePct,
  teamMorale,
  totalFoodWastePortions,
  katoCorrectCount,
  katoTotalCount,
  unlockedLoreCount,
  decisionLog,
  initialEvaluation = null,
  onEvaluationLoaded,
  onPlayAgain,
  onOpenTambo,
  fetchEvaluation,
}: SettlementBodyProps) {
  const [selectedSharePct, setSelectedSharePct] = useState<number>(
    settlement?.ownerSharePct ?? ownerSharePct,
  );
  const [expandedEmployees, setExpandedEmployees] = useState<
    Partial<Record<EmployeeId, boolean>>
  >({});
  const [evaluation, setEvaluation] = useState<EvaluateResponse | null>(
    initialEvaluation,
  );
  const [evalStatus, setEvalStatus] = useState<'loading' | 'ready' | 'error'>(
    initialEvaluation ? 'ready' : 'loading',
  );
  const [evalError, setEvalError] = useState<string | null>(null);

  const onEvaluationLoadedRef = useRef(onEvaluationLoaded);
  useEffect(() => {
    onEvaluationLoadedRef.current = onEvaluationLoaded;
  }, [onEvaluationLoaded]);

  const fetchEvaluationRef = useRef(fetchEvaluation);
  useEffect(() => {
    fetchEvaluationRef.current = fetchEvaluation;
  }, [fetchEvaluation]);

  const resolvedFinancialInput = useMemo(
    () => extractFinancialInput(financialInput, settlement),
    [financialInput, settlement],
  );

  const activeSettlement = useMemo<MatoSettlement>(() => {
    if (settlement && settlement.ownerSharePct === selectedSharePct) {
      return settlement;
    }
    return calculateSettlement({
      ...resolvedFinancialInput,
      ownerSharePct: selectedSharePct,
    });
  }, [
    settlement,
    selectedSharePct,
    calculateSettlement,
    resolvedFinancialInput,
  ]);

  // Snapshot canonical settlement (initial ratio) so toggling 50:50 vs 55:45 does NOT re-call AI
  const [evaluateRequest] = useState<EvaluateRequest>(() => {
    const base =
      settlement ??
      calculateSettlement({
        ...extractFinancialInput(financialInput, settlement),
        ownerSharePct,
      });
    return {
      mode,
      isGameOver,
      gameOverReason: isGameOver ? gameOverReason : null,
      finalDay: Math.max(0, Math.min(TOTAL_DAYS, Math.round(finalDay))),
      settlementSummary: {
        grossProfit: Math.round(base.grossProfit),
        zakatAmount: Math.max(0, Math.round(base.zakatAmount)),
        netProfit: Math.round(base.netProfit),
        valuePerMato: Math.max(0, Math.round(base.valuePerMato)),
      },
      teamMorale: Math.max(0, Math.min(100, Math.round(teamMorale))),
      totalFoodWastePortions: Math.max(0, Math.round(totalFoodWastePortions)),
      katoCorrectCount: Math.max(0, Math.round(katoCorrectCount)),
      katoTotalCount: Math.max(0, Math.round(katoTotalCount)),
      unlockedLoreCount: Math.max(
        0,
        Math.min(TOTAL_LORE_CARDS, Math.round(unlockedLoreCount)),
      ),
      decisionLog: decisionLog.slice(-30),
    };
  });

  useEffect(() => {
    if (initialEvaluation) return;
    const controller = new AbortController();
    let cancelled = false;

    const load = async () => {
      try {
        const customFetcher = fetchEvaluationRef.current;
        const data = customFetcher
          ? await customFetcher(evaluateRequest)
          : await defaultFetchEvaluation(evaluateRequest, controller.signal);
        if (cancelled) return;
        setEvaluation(data);
        setEvalStatus('ready');
        onEvaluationLoadedRef.current?.(data);
      } catch (err) {
        if (cancelled) return;
        if (err instanceof Error && err.name === 'AbortError') return;
        setEvalError(
          err instanceof Error
            ? err.message
            : 'Gagal memuat evaluasi AI Mentor Mamak.',
        );
        setEvalStatus('error');
      }
    };

    void load();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [initialEvaluation, evaluateRequest]);

  const handleRetryEval = async () => {
    setEvalStatus('loading');
    setEvalError(null);
    try {
      const customFetcher = fetchEvaluationRef.current;
      const data = customFetcher
        ? await customFetcher(evaluateRequest)
        : await defaultFetchEvaluation(evaluateRequest);
      setEvaluation(data);
      setEvalStatus('ready');
      onEvaluationLoadedRef.current?.(data);
    } catch (err) {
      setEvalError(
        err instanceof Error
          ? err.message
          : 'Gagal memuat evaluasi AI Mentor Mamak.',
      );
      setEvalStatus('error');
    }
  };

  const handleToggleRatio = (pct: number) => {
    setSelectedSharePct(pct);
    onChangeOwnerSharePct?.(pct);
  };

  const toggleEmployeePanjar = (id: EmployeeId) => {
    setExpandedEmployees((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const katoAccuracyPct =
    katoTotalCount > 0 ? Math.round((katoCorrectCount / katoTotalCount) * 100) : 0;

  const gameOverCopy = gameOverReason ? GAME_OVER_COPY[gameOverReason] : null;

  return (
    <DialogContent
      showCloseButton={false}
      className="flex max-h-[94vh] flex-col gap-0 overflow-hidden border-[#E7E0D6] bg-[#FAF8F5] p-0 text-[#1C1917] sm:max-w-4xl"
    >
      {/* Songket accent bar */}
      <div
        className={cn(
          'h-1.5 w-full shrink-0',
          isGameOver
            ? 'bg-gradient-to-r from-[#7F1D1D] via-[#B91C1C] to-[#7F1D1D]'
            : 'bg-gradient-to-r from-[#8B1E1E] via-[#C89B3C] to-[#8B1E1E]',
        )}
      />

      {/* Header */}
      <DialogHeader className="shrink-0 border-b border-[#E7E0D6] bg-white px-5 py-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              className={cn(
                'text-white tabular-nums',
                isGameOver ? 'bg-[#B91C1C]' : 'bg-[#8B1E1E]',
              )}
            >
              {isGameOver ? (
                <AlertTriangle className="size-3.5" />
              ) : (
                <Scale className="size-3.5 text-[#F7DC98]" />
              )}
              {isGameOver
                ? `Kongsi Bubar · Hari ${finalDay}/${TOTAL_DAYS}`
                : `Tutup Buku Sistem Mato · Hari ${finalDay}/${TOTAL_DAYS}`}
            </Badge>
            <Badge
              variant="outline"
              className="border-[#E7E0D6] bg-[#FAF8F5] text-xs text-[#57534E]"
            >
              {MODE_CONFIG[mode].label}
            </Badge>
          </div>

          {evaluation?.isFallback && (
            <Badge
              variant="outline"
              className="border-amber-300 bg-amber-50 text-amber-900"
            >
              <ShieldAlert className="size-3" />
              Mode Cadangan
            </Badge>
          )}
        </div>

        <DialogTitle className="mt-1 text-lg font-extrabold text-[#1C1917] sm:text-xl">
          {isGameOver
            ? 'Evaluasi Dini Perantauan'
            : 'Papan Tutup Buku 100 Hari & Bagi Hasil Sistem Mato'}
        </DialogTitle>
        <DialogDescription className="text-xs text-[#57534E]">
          {isGameOver
            ? 'Perjalanan kongsi terhenti sebelum Hari ke-100. Pelajari catatan keuangan dan nasihat Mamak untuk perantauan berikutnya.'
            : 'Seluruh perhitungan laba, Zakat Usaha 2,5%, nilai 1 Mato, dan potongan panjar dihitung deterministik dan transparan.'}
        </DialogDescription>
      </DialogHeader>

      {/* Scrollable Body */}
      <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
        {/* Game Over Reason Alert */}
        {isGameOver && gameOverCopy && (
          <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4">
            <AlertTriangle className="mt-0.5 size-5 shrink-0 text-[#B91C1C]" />
            <div>
              <p className="text-sm font-bold text-[#B91C1C]">
                {gameOverCopy.title}
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-[#7F1D1D]">
                {gameOverCopy.detail}
              </p>
            </div>
          </div>
        )}

        {/* Kartu perayaan: bintang, gelar, angka besar & piring bagi hasil (tampilan saja) */}
        <SettlementHero
          isGameOver={isGameOver}
          settlement={activeSettlement}
          katoCorrectCount={katoCorrectCount}
          katoTotalCount={katoTotalCount}
        />

        {/* Section 1: Deterministic P&L + Zakat + Ratio Toggle */}
        <section className="grid gap-4 lg:grid-cols-12">
          {/* Left: Laporan Laba Rugi */}
          <div className="rounded-xl border border-[#E7E0D6] bg-white p-4 lg:col-span-6">
            <h3 className="text-xs font-bold tracking-wider text-[#57534E] uppercase">
              Laporan Pembukuan {isGameOver ? `s.d. Hari ${finalDay}` : '100 Hari'}
            </h3>

            <dl className="mt-3 space-y-2 text-xs sm:text-sm tabular-nums">
              <div className="flex items-center justify-between">
                <dt className="text-[#57534E]">Total Omzet Penjualan</dt>
                <dd className="font-semibold text-[#1C1917]">
                  {formatRupiah(activeSettlement.totalSalesRevenue)}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-[#57534E]">Belanja Bahan Masak</dt>
                <dd className="font-medium text-[#B91C1C]">
                  -{formatRupiah(activeSettlement.totalIngredientCost)}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-[#57534E]">Biaya Operasional Tetap</dt>
                <dd className="font-medium text-[#B91C1C]">
                  -{formatRupiah(activeSettlement.totalFixedOpsCost)}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-[#57534E]">Penyesuaian Event &amp; Tips</dt>
                <dd
                  className={cn(
                    'font-medium',
                    activeSettlement.totalOtherNetRp >= 0
                      ? 'text-emerald-700'
                      : 'text-[#B91C1C]',
                  )}
                >
                  {formatSignedRupiah(activeSettlement.totalOtherNetRp)}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-[#57534E]">Biaya Investasi Usaha (Perabot)</dt>
                <dd className="font-medium text-[#B91C1C]">
                  -{formatRupiah(activeSettlement.totalUpgradeCost ?? 0)}
                </dd>
              </div>

              <div className="flex items-center justify-between border-t border-[#E7E0D6] pt-2 font-bold">
                <dt className="text-[#1C1917]">Laba Kotor</dt>
                <dd
                  className={
                    activeSettlement.grossProfit >= 0
                      ? 'text-[#1C1917]'
                      : 'text-[#B91C1C]'
                  }
                >
                  {formatRupiah(activeSettlement.grossProfit)}
                </dd>
              </div>

              <div className="flex items-center justify-between rounded-lg bg-[#FDF8EC] px-2.5 py-1.5 ring-1 ring-[#E8D49E]">
                <dt className="font-semibold text-[#7A5915]">
                  Zakat Usaha 2,5%{' '}
                  <span className="text-[11px] font-normal">(ABS-SBK)</span>
                </dt>
                <dd className="font-bold text-[#7A5915]">
                  {activeSettlement.zakatAmount > 0
                    ? `-${formatRupiah(activeSettlement.zakatAmount)}`
                    : 'Rp 0'}
                </dd>
              </div>

              <div className="flex items-center justify-between border-t border-[#E7E0D6] pt-2 text-sm font-extrabold sm:text-base">
                <dt className="text-[#8B1E1E]">Laba Bersih Kongsi</dt>
                <dd
                  className={
                    activeSettlement.netProfit >= 0
                      ? 'text-[#8B1E1E]'
                      : 'text-[#B91C1C]'
                  }
                >
                  {formatRupiah(activeSettlement.netProfit)}
                </dd>
              </div>
            </dl>
          </div>

          {/* Right: Rasio Simulasi 50:50 vs 55:45 + Nilai 1 Mato */}
          <div className="flex flex-col justify-between gap-3 rounded-xl border border-[#E7E0D6] bg-white p-4 lg:col-span-6">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-bold tracking-wider text-[#57534E] uppercase">
                    Simulasi Rasio Pemodal : Pengelola
                  </h3>
                  <p className="text-[11px] text-[#57534E]">
                    Bandingkan pembagian adat 50:50 vs 55:45 secara langsung.
                  </p>
                </div>

                {/* Toggle buttons */}
                <div
                  role="group"
                  aria-label="Simulasi rasio Pemodal banding Pengelola"
                  className="inline-flex rounded-lg bg-[#FAF8F5] p-0.5 ring-1 ring-[#E7E0D6]"
                >
                  {OWNER_SHARE_OPTIONS.map((pct) => {
                    const active = activeSettlement.ownerSharePct === pct;
                    const label = `${pct}:${100 - pct}`;
                    return (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => handleToggleRatio(pct)}
                        aria-pressed={active}
                        className={cn(
                          'rounded-md px-3 py-1 text-xs font-bold transition-all tabular-nums',
                          active
                            ? 'bg-[#8B1E1E] text-white shadow-xs'
                            : 'text-[#57534E] hover:text-[#1C1917]',
                        )}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 tabular-nums">
                <div className="rounded-xl border border-[#E7E0D6] bg-[#FAF8F5] p-3">
                  <p className="text-[11px] font-medium text-[#57534E]">
                    Bagian Pemodal ({activeSettlement.ownerSharePct}%)
                  </p>
                  <p className="mt-1 text-sm font-bold text-[#1C1917] sm:text-base">
                    {formatRupiah(activeSettlement.ownerShare)}
                  </p>
                </div>
                <div className="rounded-xl border border-[#E7E0D6] bg-[#FAF8F5] p-3">
                  <p className="text-[11px] font-medium text-[#57534E]">
                    Kolam Pengelola ({100 - activeSettlement.ownerSharePct}%)
                  </p>
                  <p className="mt-1 text-sm font-bold text-[#1C1917] sm:text-base">
                    {formatRupiah(activeSettlement.employeePool)}
                  </p>
                </div>
              </div>
            </div>

            {/* Highlight Nilai 1 Mato */}
            <div className="rounded-xl border border-[#C89B3C] bg-gradient-to-br from-[#8B1E1E] to-[#6E1616] p-4 text-white shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold tracking-wider text-[#F7DC98] uppercase">
                  Nilai 1 Mato ({activeSettlement.totalMatoPoints.toFixed(1)} Total Mato)
                </span>
                <Sparkles className="size-4 text-[#F7DC98]" />
              </div>
              <p className="mt-1 text-2xl font-extrabold tracking-tight text-white sm:text-3xl tabular-nums">
                {formatRupiah(activeSettlement.valuePerMato)}
              </p>
              <p className="mt-1 text-[11px] text-white/80">
                {activeSettlement.grossProfit <= 0
                  ? 'Laba kotor tidak positif — Zakat 2,5% dan Nilai 1 Mato bernilai Rp 0.'
                  : 'Kolam pengelola dibagi total bobot poin Mato seluruh karyawan kongsi.'}
              </p>
            </div>
          </div>
        </section>

        {/* Section 2: Tabel 4 Karyawan & Riwayat Panjar */}
        <section className="rounded-xl border border-[#E7E0D6] bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold tracking-wider text-[#57534E] uppercase">
                Rincian Bagi Hasil 4 Karyawan Kongsi &amp; Potongan Panjar
              </h3>
              <p className="text-[11px] text-[#57534E]">
                Panjar adalah uang muka pribadi karyawan—dipotong dari hak terima bersih, bukan dari Laba Kotor atau Zakat.
              </p>
            </div>
            <Badge
              variant="outline"
              className="border-[#E8D49E] bg-[#FDF8EC] text-xs font-semibold text-[#7A5915] tabular-nums"
            >
              Total Bobot: {activeSettlement.totalMatoPoints.toFixed(1)} Mato
            </Badge>
          </div>

          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[540px] border-collapse text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-[#E7E0D6] text-[11px] font-bold tracking-wide text-[#57534E] uppercase">
                  <th className="py-2 pr-3">Karyawan</th>
                  <th className="px-2 py-2 text-right">Mato</th>
                  <th className="px-2 py-2 text-right">Hak Kotor</th>
                  <th className="px-2 py-2 text-right">Total Panjar</th>
                  <th className="py-2 pl-2 text-right">Terima Bersih</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7E0D6]/80">
                {activeSettlement.employees.map((emp) => {
                  const hasHistory = emp.panjarHistory.length > 0;
                  const isExpanded = Boolean(expandedEmployees[emp.id]);

                  return (
                    <tr key={emp.id} className="align-top">
                      <td className="py-2.5 pr-3">
                        <p className="font-bold text-[#1C1917]">{emp.name}</p>
                        <p className="text-[11px] text-[#57534E]">{emp.role}</p>

                        {hasHistory ? (
                          <button
                            type="button"
                            onClick={() => toggleEmployeePanjar(emp.id)}
                            aria-expanded={isExpanded}
                            className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[#8B1E1E] hover:underline"
                          >
                            <HandCoins className="size-3 text-[#C89B3C]" />
                            Riwayat Panjar ({emp.panjarHistory.length})
                            {isExpanded ? (
                              <ChevronUp className="size-3" />
                            ) : (
                              <ChevronDown className="size-3" />
                            )}
                          </button>
                        ) : (
                          <span className="mt-0.5 block text-[11px] text-[#57534E]/80">
                            Tanpa panjar
                          </span>
                        )}

                        {hasHistory && isExpanded && (
                          <ul className="mt-2 space-y-1 rounded-lg border border-[#E8D49E] bg-[#FDF8EC] p-2 text-[11px] text-[#57534E]">
                            {emp.panjarHistory.map((entry, idx) => (
                              <li
                                key={`${emp.id}-panjar-${idx}`}
                                className="flex items-center justify-between gap-2 tabular-nums"
                              >
                                <span>
                                  <strong className="text-[#1C1917]">
                                    Hari {entry.day}:
                                  </strong>{' '}
                                  {entry.reason}
                                </span>
                                <span className="shrink-0 font-semibold text-[#7A5915]">
                                  {formatRupiah(entry.amount)}
                                </span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </td>

                      <td className="px-2 py-2.5 text-right font-semibold text-[#1C1917] tabular-nums">
                        {emp.mato.toFixed(1)}
                      </td>
                      <td className="px-2 py-2.5 text-right font-medium text-[#1C1917] tabular-nums">
                        {formatRupiah(emp.grossEntitlement)}
                      </td>
                      <td className="px-2 py-2.5 text-right font-medium text-[#7A5915] tabular-nums">
                        {emp.totalPanjar > 0
                          ? `-${formatRupiah(emp.totalPanjar)}`
                          : 'Rp 0'}
                      </td>
                      <td className="py-2.5 pl-2 text-right tabular-nums">
                        <div className="flex flex-col items-end gap-1">
                          <span
                            className={cn(
                              'font-bold',
                              emp.hasRemainingPanjarDebt
                                ? 'text-[#B91C1C]'
                                : 'text-emerald-700',
                            )}
                          >
                            {formatRupiah(emp.netTakeHome)}
                          </span>
                          {emp.hasRemainingPanjarDebt && (
                            <Badge
                              variant="outline"
                              className="border-red-300 bg-red-50 text-[10px] font-bold text-[#B91C1C]"
                            >
                              Sisa Panjar
                            </Badge>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* Section 3: Compact KPI Strip */}
        <section className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 tabular-nums">
          <div className="rounded-xl border border-[#E7E0D6] bg-white p-3 text-center">
            <p className="text-[11px] text-[#57534E]">Kato Nan Ampek</p>
            <p className="mt-0.5 text-base font-bold text-[#8B1E1E]">
              {katoCorrectCount}/{katoTotalCount}{' '}
              <span className="text-xs font-normal text-[#57534E]">
                ({katoAccuracyPct}%)
              </span>
            </p>
          </div>
          <div className="rounded-xl border border-[#E7E0D6] bg-white p-3 text-center">
            <p className="text-[11px] text-[#57534E]">Moral Tim Akhir</p>
            <p className="mt-0.5 text-base font-bold text-[#1C1917]">
              {Math.round(teamMorale)}/100
            </p>
          </div>
          <div className="rounded-xl border border-[#E7E0D6] bg-white p-3 text-center">
            <p className="text-[11px] text-[#57534E]">Total Sisa Lauk</p>
            <p className="mt-0.5 text-base font-bold text-[#1C1917]">
              {totalFoodWastePortions} porsi
            </p>
          </div>
          <div className="rounded-xl border border-[#E7E0D6] bg-white p-3 text-center">
            <p className="text-[11px] text-[#57534E]">Buku Tambo</p>
            <p className="mt-0.5 text-base font-bold text-[#9A7424]">
              {unlockedLoreCount}/{TOTAL_LORE_CARDS}
            </p>
          </div>
        </section>

        {/* Section 4: AI Mentor Mamak Evaluation */}
        <section className="rounded-xl border border-[#C89B3C]/60 bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E7E0D6] pb-3">
            <div className="flex items-center gap-2">
              <Award className="size-4 text-[#C89B3C]" />
              <h3 className="text-xs font-bold tracking-wider text-[#8B1E1E] uppercase">
                Rapor Kepemimpinan · AI Mentor Mamak
              </h3>
            </div>
            {evaluation?.isFallback && (
              <Badge
                variant="outline"
                className="border-amber-300 bg-amber-50 text-[11px] text-amber-900"
              >
                <ShieldAlert className="size-3" />
                Mode Cadangan
              </Badge>
            )}
          </div>

          {evalStatus === 'loading' && (
            <div className="flex items-center gap-3 py-6">
              <Loader2 className="size-5 shrink-0 animate-spin text-[#8B1E1E]" />
              <p className="text-xs text-[#57534E]">
                Mamak sedang membaca pembukuan 100 hari dan riwayat keputusanmu...
              </p>
            </div>
          )}

          {evalStatus === 'error' && (
            <div className="flex flex-wrap items-center justify-between gap-3 py-4">
              <p className="text-xs text-[#B91C1C]">
                {evalError ?? 'Rapor Mamak gagal dimuat.'}
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleRetryEval}
                className="border-[#8B1E1E] text-[#8B1E1E] hover:bg-[#8B1E1E]/10"
              >
                <RefreshCw className="size-3.5" />
                Muat Ulang Rapor
              </Button>
            </div>
          )}

          {evalStatus === 'ready' && evaluation && (
            <div className="mt-3.5 space-y-4">
              {/* Portrait + Rank + Mamak Speech */}
              <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
                <div className="shrink-0 overflow-hidden rounded-2xl border-2 border-[#C89B3C] bg-[#FDF8EC] p-1">
                  <Image
                    src="/assets/portraits/mamak.png"
                    alt="Mamak Mentor Minangkabau"
                    width={128}
                    height={128}
                    unoptimized
                    className="size-24 rounded-xl object-cover [image-rendering:pixelated]"
                  />
                </div>
                <div className="flex-1 space-y-2 text-center sm:text-left">
                  <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                    <span className="text-[11px] font-semibold tracking-wider text-[#57534E] uppercase">
                      Gelar Saudagar:
                    </span>
                    <Badge className="bg-[#C89B3C] px-2.5 py-0.5 text-xs font-extrabold text-[#1C1917] hover:bg-[#C89B3C]">
                      {evaluation.titleRank}
                    </Badge>
                  </div>
                  <p className="text-sm leading-relaxed text-[#1C1917]">
                    &ldquo;{evaluation.mamakSpeech}&rdquo;
                  </p>
                </div>
              </div>

              {/* Strengths & Improvements */}
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3">
                  <p className="flex items-center gap-1.5 text-xs font-bold text-emerald-900">
                    <CheckCircle2 className="size-3.5 text-emerald-700" />
                    Kekuatan Kepemimpinan
                  </p>
                  <ul className="mt-2 space-y-1.5 text-xs text-emerald-950">
                    {evaluation.strengths.map((point, idx) => (
                      <li key={`str-${idx}`} className="flex items-start gap-1.5">
                        <span className="mt-1 size-1.5 shrink-0 rounded-full bg-emerald-600" />
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3">
                  <p className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                    <Lightbulb className="size-3.5 text-amber-700" />
                    Catatan Perbaikan
                  </p>
                  <ul className="mt-2 space-y-1.5 text-xs text-amber-950">
                    {evaluation.improvements.map((point, idx) => (
                      <li key={`imp-${idx}`} className="flex items-start gap-1.5">
                        <span className="mt-1 size-1.5 shrink-0 rounded-full bg-amber-600" />
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Petatah-Petitih Minang */}
              <div className="rounded-xl border border-[#C89B3C] bg-[#FDF8EC] p-4">
                <div className="flex items-start gap-2.5">
                  <Quote className="mt-0.5 size-5 shrink-0 text-[#C89B3C]" />
                  <div>
                    <p className="text-[11px] font-bold tracking-wider text-[#7A5915] uppercase">
                      Petatah-Petitih Penutup
                    </p>
                    <p className="mt-1 text-sm font-bold italic text-[#8B1E1E]">
                      &ldquo;{evaluation.petatahPetitih.minang}&rdquo;
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[#57534E]">
                      Arti: {evaluation.petatahPetitih.arti}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Footer */}
      <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[#E7E0D6] bg-white px-5 py-3">
        {onOpenTambo ? (
          <Button
            type="button"
            variant="outline"
            onClick={onOpenTambo}
            className="border-[#C89B3C]/70 bg-[#FDF8EC] text-[#7A5915] hover:bg-[#F6E9C9]"
          >
            <BookOpen className="size-4 text-[#9A7424]" />
            Buku Tambo ({unlockedLoreCount}/{TOTAL_LORE_CARDS})
          </Button>
        ) : (
          <span className="text-xs text-[#57534E]">
            Terima kasih telah menjaga tradisi Kongsi 100 Hari.
          </span>
        )}

        <Button
          type="button"
          onClick={onPlayAgain}
          className="h-10 rounded-xl bg-[#8B1E1E] px-5 text-sm font-bold text-white hover:bg-[#731818]"
        >
          <RotateCcw className="size-4 text-[#F7DC98]" />
          {isGameOver ? 'Coba Merantau Lagi' : 'Main Lagi'}
        </Button>
      </footer>
    </DialogContent>
  );
}

export function SettlementModal({ open, ...props }: SettlementModalProps) {
  return (
    <Dialog open={open} disablePointerDismissal>
      {open && (
        <SettlementBody
          key={`${props.mode}-${props.isGameOver ? 'over' : 'win'}-${props.finalDay}`}
          {...props}
        />
      )}
    </Dialog>
  );
}
