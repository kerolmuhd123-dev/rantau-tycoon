'use client';

import Image from 'next/image';
import { cn } from '@/lib/utils';
import type { PriceTrend } from './morning-view';

export interface MarketStallProps {
  id: string;
  name: string;
  unit: string;
  price: number;
  trend: PriceTrend;
}

function formatRp(n: number) {
  return `Rp ${new Intl.NumberFormat('id-ID').format(Math.round(n))}`;
}

/** Satu "lapak" pasar: ikon bahan besar, papan harga kayu, panah tren berwarna. */
export function MarketStall({ id, name, unit, price, trend }: MarketStallProps) {
  const arrow =
    trend.direction === 'up' ? (
      <span className="text-2xl leading-none font-black text-[#B91C1C]" aria-hidden>
        ▲
      </span>
    ) : trend.direction === 'down' ? (
      <span className="text-2xl leading-none font-black text-emerald-600" aria-hidden>
        ▼
      </span>
    ) : (
      <span className="text-xl leading-none font-black text-[#A8A29E]" aria-hidden>
        ●
      </span>
    );

  const trendLabel =
    trend.direction === 'up'
      ? `naik ${trend.pct}%`
      : trend.direction === 'down'
        ? `turun ${Math.abs(trend.pct)}%`
        : 'stabil';

  return (
    <div
      data-testid={`market-stall-${id}`}
      data-trend={trend.direction}
      data-sharp={trend.sharp ? 'true' : 'false'}
      aria-label={`${name}: ${formatRp(price)} per ${unit}, ${trendLabel}`}
      className={cn(
        'morning-stall relative flex min-w-[9.5rem] shrink-0 snap-start flex-col items-center overflow-hidden rounded-2xl border bg-white pt-3 pb-2 shadow-sm sm:min-w-0',
        trend.direction === 'up' && 'border-red-200',
        trend.direction === 'down' && 'border-emerald-200',
        trend.direction === 'stable' && 'border-[#E7E0D6]',
        trend.sharp && 'morning-shake',
      )}
    >
      {/* Atap lapak bergaris */}
      <div
        aria-hidden
        className="absolute inset-x-0 top-0 h-2 bg-[repeating-linear-gradient(90deg,#8B1E1E_0_10px,#F5DFA6_10px_20px)]"
      />
      <Image
        src={`/assets/icons/${id}.png`}
        alt=""
        width={48}
        height={48}
        unoptimized
        className="mt-1 size-12 object-contain [image-rendering:pixelated]"
      />
      <span className="mt-1 max-w-full truncate px-2 text-xs font-semibold text-[#57534E]">{name}</span>
      {/* Papan harga gaya kayu */}
      <div className="mt-1.5 flex items-center gap-1.5 rounded-lg bg-[#5B3A1E] px-2.5 py-1 shadow-inner">
        <span className="text-sm font-bold text-[#FDF8EC] tabular-nums">
          {formatRp(price)}
          <span className="text-[10px] font-normal text-[#F5DFA6]">/{unit}</span>
        </span>
      </div>
      <div className="mt-1.5 flex items-center gap-1">
        {arrow}
        {trend.direction !== 'stable' && (
          <span
            className={cn(
              'text-[11px] font-bold tabular-nums',
              trend.direction === 'up' ? 'text-[#B91C1C]' : 'text-emerald-700',
            )}
          >
            {trend.pct > 0 ? '+' : ''}
            {trend.pct}%
          </span>
        )}
      </div>
    </div>
  );
}
