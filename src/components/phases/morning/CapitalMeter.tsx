'use client';

import { Wallet } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatRupiahShort, getCapitalMeter } from './morning-view';

export interface CapitalMeterProps {
  dailyCost: number;
  cash: number;
  invalid: boolean;
}

const TONE_BAR = {
  green: 'bg-emerald-500',
  yellow: 'bg-[#C89B3C]',
  red: 'bg-[#B91C1C]',
} as const;

/** Meteran modal: seberapa besar kas terpakai untuk belanja bahan 1 hari. */
export function CapitalMeter({ dailyCost, cash, invalid }: CapitalMeterProps) {
  const meter = getCapitalMeter(dailyCost, cash);
  return (
    <div data-testid="capital-meter" data-tone={meter.tone} className="min-w-0 flex-1">
      <div className="mb-1 flex items-center justify-between gap-2 text-xs">
        <span className="flex items-center gap-1 font-semibold text-[#57534E]">
          <Wallet className="size-3.5" aria-hidden />
          Modal belanja hari ini
        </span>
        <span className="font-bold tabular-nums">
          <span className={meter.tone === 'red' ? 'text-[#B91C1C]' : 'text-[#1C1917]'}>
            {formatRupiahShort(dailyCost)}
          </span>
          <span className="font-normal text-[#57534E]"> / {formatRupiahShort(cash)}</span>
        </span>
      </div>
      <div
        role="meter"
        aria-label="Modal belanja bahan 1 hari dibanding kas"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={meter.pct}
        className="h-3.5 w-full overflow-hidden rounded-full bg-[#E7E0D6] ring-1 ring-black/5"
      >
        <div
          className={cn(
            'h-full rounded-full transition-[width,background-color] duration-300 motion-reduce:transition-none',
            TONE_BAR[meter.tone],
            invalid && meter.tone === 'red' && 'animate-pulse motion-reduce:animate-none',
          )}
          style={{ width: `${Math.max(meter.pct, dailyCost > 0 ? 3 : 0)}%` }}
        />
      </div>
    </div>
  );
}
