'use client';

import Image from 'next/image';
import { TrendingDown, TrendingUp, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { DISHES } from '@/lib/constants';
import type { RoundSummary } from '@/lib/types';
import { CountUp } from './CountUp';
import { getRoundReport } from './settlement-view';

export interface RoundReportProps {
  round: number;
  summary: RoundSummary | null;
}

/** Rapor singkat babak yang baru selesai: laba babak, persentase terjual, dan batang per lauk. */
export function RoundReport({ round, summary }: RoundReportProps) {
  if (!summary) return null;
  const report = getRoundReport(summary);
  const up = report.profit >= 0;

  return (
    <section
      data-testid="round-report"
      aria-label={`Rapor babak ${round}`}
      className="rounded-2xl border border-[#E7E0D6] bg-white p-3 shadow-sm"
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex items-center gap-2">
          <span
            className={cn(
              'flex size-9 items-center justify-center rounded-full',
              up ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-[#B91C1C]',
            )}
          >
            {up ? <TrendingUp className="size-5" aria-hidden /> : <TrendingDown className="size-5" aria-hidden />}
          </span>
          <div>
            <p className="text-[11px] font-semibold tracking-wide text-[#57534E] uppercase">
              Rapor Babak {round} · Kas {up ? 'naik' : 'turun'}
            </p>
            <CountUp
              value={report.profit}
              className={cn('block text-lg font-black', up ? 'text-emerald-700' : 'text-[#B91C1C]')}
            />
          </div>
        </div>
        <div className="ml-auto text-right">
          <p className="text-[11px] font-semibold text-[#57534E]">Porsi terjual</p>
          <p className="text-lg font-black text-[#1C1917] tabular-nums">{report.sellThroughPct}%</p>
        </div>
      </div>

      <ul className="mt-2 grid grid-cols-5 gap-1.5">
        {report.dishes.map((dish) => (
          <li
            key={dish.id}
            data-testid={`round-dish-${dish.id}`}
            data-sell={dish.sellPct}
            title={`${DISHES[dish.id].name}: terjual ${dish.sold}/${dish.cooked}, sisa ${dish.wasted}`}
            className="flex flex-col items-center gap-1"
          >
            <div className="relative flex h-14 w-full items-end overflow-hidden rounded-md bg-[#F5EFE6]">
              <div
                className={cn(
                  'w-full rounded-md transition-[height] duration-700 motion-reduce:transition-none',
                  dish.sellPct >= 90 ? 'bg-emerald-500' : dish.sellPct >= 70 ? 'bg-[#C89B3C]' : 'bg-[#B91C1C]',
                )}
                style={{ height: `${Math.max(4, dish.sellPct)}%` }}
              />
              <span className="absolute inset-x-0 top-0.5 text-center text-[10px] font-bold text-[#1C1917] tabular-nums">
                {dish.sellPct}%
              </span>
            </div>
            <Image
              src={`/assets/icons/${dish.id}.png`}
              alt={DISHES[dish.id].name}
              width={24}
              height={24}
              unoptimized
              className="size-6 object-contain [image-rendering:pixelated]"
            />
          </li>
        ))}
      </ul>

      {report.mostWasted && (
        <p className="mt-2 flex items-center gap-1.5 text-xs text-[#7F1D1D]">
          <Trash2 className="size-3.5 shrink-0" aria-hidden />
          Paling banyak sisa: <strong>{DISHES[report.mostWasted].name}</strong>
          <span className="tabular-nums">
            ({summary.wastedPortions[report.mostWasted]} porsi) — kurangi besok.
          </span>
        </p>
      )}
    </section>
  );
}
