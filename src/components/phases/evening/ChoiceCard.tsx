'use client';

import { BookOpen, Coins, HandCoins, HeartHandshake, Star } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { EventChoice } from '@/lib/types';
import { EFFECT_LABEL, getEffectHints, type EffectKey } from './evening-view';

export interface ChoiceCardProps {
  index: number;
  choice: EventChoice;
  panjarEmployeeName: string | null;
  onSelect: (choice: EventChoice) => void;
}

const EFFECT_ICON: Record<EffectKey, typeof Coins> = {
  kas: Coins,
  reputasi: Star,
  moral: HeartHandshake,
};

const CARD_CSS = `
@keyframes evening-deal { from { transform: translateY(14px) rotate(var(--tilt)); opacity: 0; } to { transform: translateY(0) rotate(0); opacity: 1; } }
.evening-card { animation: evening-deal 420ms cubic-bezier(.2,.8,.3,1.1) both; animation-delay: calc(var(--i) * 120ms); }
@media (prefers-reduced-motion: reduce) { .evening-card { animation: none; } }
`;

/**
 * Kartu keputusan sore yang masih "tertutup": efek hanya ditunjukkan sebagai arah
 * (▲ naik / ▼ turun, dua panah = besar). Angka pasti terbuka setelah dipilih.
 */
export function ChoiceCard({ index, choice, panjarEmployeeName, onSelect }: ChoiceCardProps) {
  const hints = getEffectHints(choice.effects);
  const hasPanjar = (choice.effects.panjarAmount ?? 0) > 0 && Boolean(choice.effects.panjarEmployeeId);

  return (
    <button
      type="button"
      onClick={() => onSelect(choice)}
      style={{ '--i': index, '--tilt': `${(index - 1) * 2}deg` } as React.CSSProperties}
      className="evening-card group relative flex w-full gap-3 overflow-hidden rounded-2xl border-2 border-[#E7E0D6] bg-white p-3.5 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-[#8B1E1E] hover:shadow-md focus-visible:ring-2 focus-visible:ring-[#C89B3C] focus-visible:outline-none active:scale-[0.99] motion-reduce:transition-none"
    >
      <style>{CARD_CSS}</style>
      {/* Punggung kartu bermotif songket */}
      <span
        aria-hidden
        className="flex w-10 shrink-0 flex-col items-center justify-center rounded-xl bg-[#8B1E1E] bg-[repeating-linear-gradient(45deg,rgba(200,155,60,.35)_0_4px,transparent_4px_10px)] text-lg font-black text-[#F7DC98] tabular-nums group-hover:bg-[#731818]"
      >
        {index + 1}
      </span>

      <span className="min-w-0 flex-1 space-y-2">
        <span className="block">
          <span className="block text-sm font-bold text-[#1C1917] group-hover:text-[#8B1E1E]">{choice.label}</span>
          {choice.katoHint && (
            <span className="mt-0.5 block text-[11px] font-medium text-[#7A5915]">{choice.katoHint}</span>
          )}
        </span>

        <span className="flex flex-wrap items-center gap-1.5">
          {hints.map((hint) => {
            const Icon = EFFECT_ICON[hint.key];
            const up = hint.direction === 'up';
            const word = `${EFFECT_LABEL[hint.key]} ${up ? 'naik' : 'turun'}${hint.strength === 2 ? ' banyak' : ''}`;
            return (
              <span
                key={hint.key}
                data-testid={`effect-hint-${hint.key}`}
                data-direction={hint.direction}
                aria-label={word}
                title={word}
                className={cn(
                  'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ring-1',
                  up ? 'bg-emerald-50 text-emerald-800 ring-emerald-200' : 'bg-red-50 text-[#B91C1C] ring-red-200',
                )}
              >
                <Icon className="size-3" aria-hidden />
                <span aria-hidden>{(up ? '▲' : '▼').repeat(hint.strength)}</span>
              </span>
            );
          })}

          {hasPanjar && panjarEmployeeName && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#FDF8EC] px-2 py-0.5 text-[11px] font-bold text-[#7A5915] ring-1 ring-[#C89B3C]">
              <HandCoins className="size-3 text-[#C89B3C]" aria-hidden />
              Panjar {panjarEmployeeName}
            </span>
          )}

          {choice.effects.unlockLoreId && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#8B1E1E]/5 px-2 py-0.5 text-[11px] font-semibold text-[#8B1E1E] ring-1 ring-[#8B1E1E]/30">
              <BookOpen className="size-3" aria-hidden />
              Kartu Tambo
            </span>
          )}

          <span className="ml-auto text-[10px] font-semibold text-[#A8A29E] italic">angka terbuka setelah dipilih</span>
        </span>
      </span>
    </button>
  );
}
