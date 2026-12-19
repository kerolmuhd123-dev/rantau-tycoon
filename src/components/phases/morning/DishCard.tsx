'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { Info, Minus, Plus } from 'lucide-react';
import { cn } from '@/lib/utils';
import { getMarginBadge, getPlateLevel, PLATE_STACK_MAX } from './morning-view';

export interface DishCardProps {
  id: string;
  name: string;
  description: string;
  price: number;
  count: number;
  cap: number;
  hpp: number;
  marginRp: number;
  marginPct: number;
  step?: number;
  onChange: (next: number) => void;
}

function formatRp(n: number) {
  const abs = new Intl.NumberFormat('id-ID').format(Math.abs(Math.round(n)));
  return n < 0 ? `-Rp ${abs}` : `Rp ${abs}`;
}

const HOLD_DELAY_MS = 350;
const HOLD_REPEAT_MS = 90;

/** Ketuk = sekali; tekan-tahan = berulang cepat. Timer dibersihkan saat lepas/unmount. */
function useHoldRepeat(action: () => void) {
  const actionRef = useRef(action);
  const delayRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const repeatRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const repeatedRef = useRef(false);

  useEffect(() => {
    actionRef.current = action;
  }, [action]);

  const stop = useCallback(() => {
    if (delayRef.current) clearTimeout(delayRef.current);
    if (repeatRef.current) clearInterval(repeatRef.current);
    delayRef.current = null;
    repeatRef.current = null;
  }, []);

  useEffect(() => stop, [stop]);

  const start = useCallback(() => {
    stop();
    repeatedRef.current = false;
    delayRef.current = setTimeout(() => {
      repeatedRef.current = true;
      repeatRef.current = setInterval(() => actionRef.current(), HOLD_REPEAT_MS);
    }, HOLD_DELAY_MS);
  }, [stop]);

  const onClick = useCallback(() => {
    if (repeatedRef.current) {
      repeatedRef.current = false;
      return;
    }
    actionRef.current();
  }, []);

  return {
    onPointerDown: start,
    onPointerUp: stop,
    onPointerLeave: stop,
    onPointerCancel: stop,
    onClick,
  };
}

const MARGIN_TONE = {
  good: 'bg-emerald-100 text-emerald-800 ring-emerald-200',
  mid: 'bg-amber-100 text-amber-800 ring-amber-200',
  low: 'bg-red-100 text-red-800 ring-red-200',
} as const;

/** Kartu lauk: ikon besar, angka porsi besar, −/+, tumpukan piring, rincian di ⓘ. */
export function DishCard({
  id,
  name,
  description,
  price,
  count,
  cap,
  hpp,
  marginRp,
  marginPct,
  step = 5,
  onChange,
}: DishCardProps) {
  const [showDetail, setShowDetail] = useState(false);
  const countRef = useRef(count);
  useEffect(() => {
    countRef.current = count;
  }, [count]);

  // countRef diperbarui langsung agar klik cepat / tekan-tahan tidak membaca nilai lama.
  const applyDelta = useCallback(
    (delta: number) => {
      const next = Math.max(0, Math.min(cap, countRef.current + delta));
      countRef.current = next;
      onChange(next);
    },
    [onChange, cap],
  );
  const dec = useCallback(() => applyDelta(-step), [applyDelta, step]);
  const inc = useCallback(() => applyDelta(step), [applyDelta, step]);
  const decHandlers = useHoldRepeat(dec);
  const incHandlers = useHoldRepeat(inc);

  const level = getPlateLevel(count, cap);
  const badge = getMarginBadge(marginPct);

  return (
    <div
      data-testid={`dish-card-${id}`}
      className="flex flex-col rounded-2xl border border-[#E7E0D6] bg-white p-3 shadow-sm transition-colors hover:border-[#C89B3C]/70"
    >
      <div className="flex items-start gap-2.5">
        <Image
          src={`/assets/icons/${id}.png`}
          alt={name}
          width={48}
          height={48}
          unoptimized
          className="size-12 shrink-0 rounded-xl bg-[#FAF8F5] object-contain p-1 ring-1 ring-[#E7E0D6] [image-rendering:pixelated]"
        />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold text-[#1C1917]">{name}</p>
          <p className="text-xs font-semibold text-[#8B1E1E] tabular-nums">{formatRp(price)}</p>
          <span
            className={cn(
              'mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ring-1',
              MARGIN_TONE[badge.tone],
            )}
          >
            {badge.label}
          </span>
        </div>
        <button
          type="button"
          aria-label={`Rincian ${name}`}
          aria-expanded={showDetail}
          onClick={() => setShowDetail((v) => !v)}
          className="rounded-full p-1 text-[#57534E] hover:bg-[#F5EFE6] hover:text-[#1C1917]"
        >
          <Info className="size-4" />
        </button>
      </div>

      {showDetail && (
        <div
          data-testid={`dish-detail-${id}`}
          className="mt-2 space-y-0.5 rounded-xl bg-[#FAF8F5] p-2 text-[11px] text-[#57534E] ring-1 ring-[#E7E0D6] tabular-nums"
        >
          <p>{description}</p>
          <p>
            HPP <strong className="text-[#1C1917]">{formatRp(hpp)}</strong> · Margin{' '}
            <strong className="text-[#1C1917]">{marginPct}%</strong> (+{formatRp(marginRp)})
          </p>
          <p>
            Bahan/hari: <strong className="text-[#1C1917]">{formatRp(count * hpp)}</strong>
          </p>
        </div>
      )}

      <div className="mt-3 flex items-end gap-3">
        {/* Tumpukan piring */}
        <div
          data-testid={`plate-stack-${id}`}
          data-level={level}
          aria-hidden
          className="flex h-[52px] w-12 shrink-0 flex-col-reverse items-center gap-[2px]"
        >
          {Array.from({ length: PLATE_STACK_MAX }, (_, i) => (
            <span
              key={i}
              className={cn(
                'block h-1 rounded-full transition-all duration-200 motion-reduce:transition-none',
                i < level
                  ? 'w-11 bg-[#FDF8EC] shadow-[0_1px_0_#C89B3C] ring-1 ring-[#C89B3C]/70'
                  : 'w-9 bg-[#E7E0D6]/50',
              )}
            />
          ))}
        </div>

        <div className="flex flex-1 items-center justify-end gap-2">
          <button
            type="button"
            aria-label={`Kurangi 5 porsi ${name}`}
            disabled={count <= 0}
            {...decHandlers}
            className="flex size-10 touch-none items-center justify-center rounded-full border border-[#E7E0D6] bg-[#FAF8F5] text-[#1C1917] transition active:scale-90 enabled:hover:bg-[#F5EFE6] disabled:opacity-40 motion-reduce:transition-none"
          >
            <Minus className="size-4" />
          </button>
          <div className="min-w-[3.5rem] text-center" data-testid={`portion-count-${id}`}>
            <span className="block text-2xl leading-none font-black text-[#1C1917] tabular-nums">
              {count}
            </span>
            <span className="text-[10px] text-[#57534E]">porsi/hari</span>
          </div>
          <button
            type="button"
            aria-label={`Tambah 5 porsi ${name}`}
            disabled={count >= cap}
            {...incHandlers}
            className="flex size-10 touch-none items-center justify-center rounded-full bg-[#8B1E1E] text-white shadow-sm transition active:scale-90 enabled:hover:bg-[#731818] disabled:opacity-40 motion-reduce:transition-none"
          >
            <Plus className="size-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
