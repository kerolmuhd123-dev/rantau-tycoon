'use client';

import { ArrowDown, ArrowRight, ArrowUp, ArrowUpRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { KatoStyle } from '@/lib/types';
import { getKatoVisual, type KatoDirection } from './dialogue-view';

export interface KatoCardProps {
  style: KatoStyle;
  label: string;
  description: string;
  selected: boolean;
  disabled: boolean;
  onSelect: (style: KatoStyle) => void;
}

const DIRECTION_ICON: Record<KatoDirection, typeof ArrowUp> = {
  naik: ArrowUp,
  datar: ArrowRight,
  turun: ArrowDown,
  miring: ArrowUpRight,
};

/** Kartu pilihan Kato Nan Ampek: ikon arah tutur + sasaran, deskripsi singkat tetap ada. */
export function KatoCard({ style, label, description, selected, disabled, onSelect }: KatoCardProps) {
  const visual = getKatoVisual(style);
  const Icon = DIRECTION_ICON[visual.direction];
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onSelect(style)}
      aria-pressed={selected}
      data-direction={visual.direction}
      className={cn(
        'group flex items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-all outline-none focus-visible:ring-2 focus-visible:ring-[#C89B3C] active:scale-[0.98] motion-reduce:transition-none',
        selected
          ? 'border-[#8B1E1E] bg-[#8B1E1E] text-white shadow-md ring-2 ring-[#C89B3C]/60'
          : 'border-[#E7E0D6] bg-white text-[#1C1917] hover:-translate-y-0.5 hover:border-[#C89B3C] hover:bg-[#FDF8EC] hover:shadow-sm',
      )}
    >
      <span
        aria-hidden
        className={cn(
          'relative flex size-11 shrink-0 items-center justify-center rounded-xl text-xl',
          selected ? 'bg-white/15' : 'bg-[#FDF8EC] ring-1 ring-[#E8D49E]',
        )}
      >
        <span>{visual.emoji}</span>
        <Icon
          className={cn(
            'absolute -right-1.5 -bottom-1.5 size-5 rounded-full p-0.5',
            selected ? 'bg-[#C89B3C] text-white' : 'bg-[#8B1E1E] text-white',
          )}
          strokeWidth={3}
        />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-bold">{label}</span>
        <span className={cn('block text-[11px] font-semibold', selected ? 'text-[#F7DC98]' : 'text-[#8B1E1E]')}>
          {visual.meaning} · {visual.target}
        </span>
        <span className={cn('block text-[11px]', selected ? 'text-white/80' : 'text-[#57534E]')}>
          {description}
        </span>
      </span>
    </button>
  );
}
