'use client';

import { Check, Star, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { MatoSettlement } from '@/lib/types';
import { CountUp } from './CountUp';
import { formatRupiah, getProfitSlices, getRankTitle, getStarRating } from './settlement-view';

export interface SettlementHeroProps {
  isGameOver: boolean;
  settlement: MatoSettlement;
  katoCorrectCount: number;
  katoTotalCount: number;
}

const SLICE_COLOR = {
  zakat: '#15803D',
  pemodal: '#8B1E1E',
  pengelola: '#C89B3C',
} as const;

const HERO_CSS = `
@keyframes settle-star-pop { 0% { transform: scale(0) rotate(-40deg); opacity: 0; } 70% { transform: scale(1.25) rotate(8deg); opacity: 1; } 100% { transform: scale(1) rotate(0); opacity: 1; } }
.settle-star { animation: settle-star-pop 520ms cubic-bezier(.2,.8,.3,1.3) both; animation-delay: calc(var(--i) * 260ms + 200ms); }
@keyframes settle-plate-in { from { stroke-dashoffset: var(--len); } to { stroke-dashoffset: 0; } }
.settle-slice { animation: settle-plate-in 900ms ease-out both; animation-delay: calc(var(--i) * 180ms + 300ms); }
@media (prefers-reduced-motion: reduce) { .settle-star, .settle-slice { animation: none; } }
`;

/** "Piring" laba kotor: donut SVG dengan potongan Zakat / Pemodal / Pengelola. */
function ProfitPlate({ settlement }: { settlement: MatoSettlement }) {
  const slices = getProfitSlices(settlement);
  if (slices.length === 0) return null;
  const r = 38;
  const circumference = 2 * Math.PI * r;
  const starts = slices.map((_, i) => slices.slice(0, i).reduce((sum, s) => sum + s.pct, 0));
  return (
    <div className="flex items-center gap-4">
      <svg viewBox="0 0 100 100" className="size-20 shrink-0 -rotate-90 sm:size-28" aria-hidden>
        {/* bibir piring */}
        <circle cx="50" cy="50" r="48" fill="#FDF8EC" stroke="#E8D49E" strokeWidth="2" />
        <circle cx="50" cy="50" r={r} fill="none" stroke="#F5EFE6" strokeWidth="16" />
        {slices.map((slice, i) => {
          const len = (slice.pct / 100) * circumference;
          return (
            <circle
              key={slice.key}
              data-testid={`plate-slice-${slice.key}`}
              className="settle-slice"
              cx="50"
              cy="50"
              r={r}
              fill="none"
              stroke={SLICE_COLOR[slice.key]}
              strokeWidth="16"
              strokeDasharray={`${len} ${circumference - len}`}
              strokeDashoffset={0}
              transform={`rotate(${(starts[i] / 100) * 360} 50 50)`}
              style={{ '--i': i, '--len': `${len}` } as React.CSSProperties}
            />
          );
        })}
        <circle cx="50" cy="50" r="24" fill="#FFFFFF" stroke="#E8D49E" strokeWidth="1.5" />
      </svg>
      <ul className="min-w-0 flex-1 space-y-1.5 text-xs tabular-nums">
        {slices.map((slice) => (
          <li key={slice.key} className="flex items-start gap-2">
            <span className="mt-1 size-2.5 shrink-0 rounded-full" style={{ background: SLICE_COLOR[slice.key] }} />
            <div className="min-w-0 sm:flex sm:flex-1 sm:items-center sm:gap-3">
              <p className="text-[#57534E]">{slice.label}</p>
              <p className="font-bold whitespace-nowrap text-[#1C1917] sm:ml-auto">{formatRupiah(slice.amount)}</p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Kartu perayaan di puncak Tutup Buku: bintang, gelar, angka besar, dan piring bagi hasil. */
export function SettlementHero({ isGameOver, settlement, katoCorrectCount, katoTotalCount }: SettlementHeroProps) {
  const rating = getStarRating({
    isGameOver,
    valuePerMato: settlement.valuePerMato,
    katoCorrect: katoCorrectCount,
    katoTotal: katoTotalCount,
  });
  const rank = getRankTitle(rating.stars);

  return (
    <section
      data-testid="settlement-hero"
      data-stars={rating.stars}
      aria-label={`Hasil akhir: ${rating.stars} dari 3 bintang, gelar ${rank}`}
      className={cn(
        'relative overflow-hidden rounded-2xl border p-4 sm:p-5',
        isGameOver
          ? 'border-red-200 bg-gradient-to-br from-red-50 to-white'
          : 'border-[#C89B3C]/60 bg-gradient-to-br from-[#FDF8EC] via-white to-[#FDF8EC]',
      )}
    >
      <style>{HERO_CSS}</style>
      <div className="grid gap-4 md:grid-cols-[1fr_auto] md:items-center">
        <div className="space-y-3">
          <div className="flex items-center gap-1.5">
            {[0, 1, 2].map((i) =>
              i < rating.stars ? (
                <Star
                  key={i}
                  data-testid="star-filled"
                  aria-hidden
                  className="settle-star size-9 fill-[#C89B3C] text-[#A67C22] drop-shadow-sm"
                  style={{ '--i': i } as React.CSSProperties}
                />
              ) : (
                <Star key={i} aria-hidden className="size-9 text-[#D6CEC2]" />
              ),
            )}
            <span className="ml-2 text-xl font-black text-[#8B1E1E] sm:text-2xl">{rank}</span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <p className="text-[11px] font-semibold tracking-wide text-[#57534E] uppercase">Laba Bersih</p>
              <CountUp
                value={settlement.netProfit}
                className={cn(
                  'block whitespace-nowrap text-lg font-black sm:text-2xl',
                  settlement.netProfit < 0 ? 'text-[#B91C1C]' : 'text-[#1C1917]',
                )}
              />
            </div>
            <div>
              <p className="text-[11px] font-semibold tracking-wide text-[#57534E] uppercase">Nilai 1 Mato</p>
              <CountUp value={settlement.valuePerMato} className="block whitespace-nowrap text-lg font-black text-[#8B1E1E] sm:text-2xl" />
            </div>
          </div>

          <ul className="flex flex-wrap gap-1.5 text-[11px]">
            {rating.criteria.map((c) => (
              <li
                key={c.label}
                className={cn(
                  'flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold ring-1',
                  c.met ? 'bg-emerald-50 text-emerald-800 ring-emerald-200' : 'bg-[#FAF8F5] text-[#78716C] ring-[#E7E0D6]',
                )}
              >
                {c.met ? <Check className="size-3" aria-hidden /> : <X className="size-3" aria-hidden />}
                {c.label}
              </li>
            ))}
          </ul>
        </div>

        <ProfitPlate settlement={settlement} />
      </div>
    </section>
  );
}
