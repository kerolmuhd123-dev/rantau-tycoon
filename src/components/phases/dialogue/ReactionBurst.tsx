'use client';

import { cn } from '@/lib/utils';
import type { KatoGrade } from '@/lib/types';
import { getReaction } from './dialogue-view';

export interface ReactionBurstProps {
  grade: KatoGrade;
  tipRp: number;
}

const BURST_CSS = `
@keyframes reaction-pop { 0% { transform: scale(0.2); opacity: 0; } 60% { transform: scale(1.25); opacity: 1; } 100% { transform: scale(1); opacity: 1; } }
.reaction-emoji { animation: reaction-pop 480ms cubic-bezier(.2,.8,.3,1.3) both; }
@keyframes reaction-coin { 0% { transform: translate(0, 0) scale(0.6); opacity: 0; } 20% { opacity: 1; } 100% { transform: translate(var(--dx), -46px) scale(1); opacity: 0; } }
.reaction-coin { animation: reaction-coin 1100ms ease-out both; animation-delay: calc(var(--i) * 110ms + 250ms); }
@keyframes reaction-shake { 0%,100% { transform: translateX(0); } 25% { transform: translateX(-4px); } 75% { transform: translateX(4px); } }
.reaction-bad .reaction-emoji { animation: reaction-pop 400ms ease-out both, reaction-shake 300ms ease-in-out 400ms 2; }
@media (prefers-reduced-motion: reduce) { .reaction-emoji, .reaction-coin, .reaction-bad .reaction-emoji { animation: none; } .reaction-coin { opacity: 1; } }
`;

const TONE_STYLE = {
  good: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  mid: 'border-amber-200 bg-amber-50 text-amber-800',
  bad: 'border-red-200 bg-red-50 text-[#B91C1C] reaction-bad',
} as const;

/** Reaksi besar setelah balasan dinilai: emoji yang "meletup" dan koin tip beterbangan. */
export function ReactionBurst({ grade, tipRp }: ReactionBurstProps) {
  const reaction = getReaction(grade, tipRp);
  return (
    <div
      data-testid="reaction-burst"
      data-tone={reaction.tone}
      role="status"
      className={cn('relative flex items-center gap-3 overflow-visible rounded-xl border px-4 py-3', TONE_STYLE[reaction.tone])}
    >
      <style>{BURST_CSS}</style>
      <span aria-hidden className="reaction-emoji relative text-4xl leading-none">
        {reaction.emoji}
        {Array.from({ length: reaction.coins }, (_, i) => (
          <span
            key={i}
            data-testid="reaction-coin"
            className="reaction-coin absolute top-0 left-1/2 text-lg"
            style={{ '--i': i, '--dx': `${(i - (reaction.coins - 1) / 2) * 16}px` } as React.CSSProperties}
          >
            🪙
          </span>
        ))}
      </span>
      <span className="text-base font-extrabold">{reaction.label}</span>
    </div>
  );
}
