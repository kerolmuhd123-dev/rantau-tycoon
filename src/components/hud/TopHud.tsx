'use client';

import {
  BookOpen,
  CalendarDays,
  Coins,
  HeartHandshake,
  Home,
  Star,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  MODE_CONFIG,
  MORALE_HIGH_THRESHOLD,
  MORALE_LOW_THRESHOLD,
  TOTAL_DAYS,
  TOTAL_LORE_CARDS,
} from '@/lib/constants';
import type { GameMode, GamePhase } from '@/lib/types';
import { cn } from '@/lib/utils';

export interface TopHudProps {
  day: number;
  round: number;
  totalRounds: number;
  mode: GameMode;
  phase: GamePhase;
  cash: number;
  reputation: number;
  teamMorale: number;
  unlockedLoreCount: number;
  muted: boolean;
  onOpenTambo: () => void;
  onToggleMute: () => void;
  onReturnTitle?: () => void;
}

const PHASE_LABELS: Record<GamePhase, string> = {
  title: 'Beranda',
  morning: 'Fase Pagi',
  noon: 'Fase Siang',
  evening: 'Fase Sore',
  settlement: 'Tutup Buku',
  gameover: 'Kongsi Bubar',
};

function formatRupiah(amount: number): string {
  const abs = new Intl.NumberFormat('id-ID').format(Math.abs(Math.round(amount)));
  return amount < 0 ? `-Rp ${abs}` : `Rp ${abs}`;
}

export function TopHud({
  day,
  round,
  totalRounds,
  mode,
  phase,
  cash,
  reputation,
  teamMorale,
  unlockedLoreCount,
  muted,
  onOpenTambo,
  onToggleMute,
  onReturnTitle,
}: TopHudProps) {
  const safeDay = Math.max(0, Math.min(TOTAL_DAYS, Math.round(day)));
  const safeRep = Math.max(0, Math.min(100, Math.round(reputation)));
  const safeMorale = Math.max(0, Math.min(100, Math.round(teamMorale)));
  const safeLore = Math.max(0, Math.min(TOTAL_LORE_CARDS, unlockedLoreCount));

  const cashTone =
    cash < 0
      ? 'text-[#B91C1C]'
      : cash < 2_000_000
        ? 'text-[#B45309]'
        : 'text-[#1C1917]';

  const repBarColor =
    safeRep <= 25
      ? 'bg-[#B91C1C]'
      : safeRep >= 75
        ? 'bg-emerald-600'
        : 'bg-[#C89B3C]';

  const moraleBarColor =
    safeMorale < MORALE_LOW_THRESHOLD
      ? 'bg-[#B91C1C]'
      : safeMorale >= MORALE_HIGH_THRESHOLD
        ? 'bg-emerald-600'
        : 'bg-[#C89B3C]';

  return (
    <header className="sticky top-0 z-30 w-full border-b border-[#E7E0D6] bg-white/95 shadow-xs backdrop-blur-xs">
      {/* Subtle Songket line */}
      <div className="h-1 w-full bg-gradient-to-r from-[#8B1E1E] via-[#C89B3C] to-[#8B1E1E]" />

      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-3 py-2 sm:px-4">
        {/* Left: Day / Round / Phase */}
        <div className="flex flex-wrap items-center gap-2">
          {onReturnTitle && (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={onReturnTitle}
              aria-label="Kembali ke layar judul"
              className="text-[#57534E] hover:bg-[#FAF8F5] hover:text-[#8B1E1E]"
            >
              <Home className="size-4" />
            </Button>
          )}

          <Badge className="h-7 gap-1.5 rounded-lg bg-[#8B1E1E] px-2.5 text-xs font-bold text-white tabular-nums">
            <CalendarDays className="size-3.5 text-[#F7DC98]" />
            Hari {safeDay} / {TOTAL_DAYS}
          </Badge>

          <div className="hidden items-center gap-1.5 sm:flex">
            <Badge
              variant="outline"
              className="h-6 border-[#E7E0D6] bg-[#FAF8F5] text-[11px] font-medium text-[#57534E] tabular-nums"
            >
              Babak {round}/{totalRounds}
            </Badge>
            <Badge
              variant="outline"
              className="h-6 border-[#C89B3C]/50 bg-[#FDF8EC] text-[11px] font-medium text-[#7A5915]"
            >
              {PHASE_LABELS[phase]}
            </Badge>
            <span className="hidden text-[11px] text-[#57534E] lg:inline">
              · {MODE_CONFIG[mode].label}
            </span>
          </div>
        </div>

        {/* Center: Cash, Reputation, Team Morale */}
        <div className="order-3 flex w-full flex-wrap items-center justify-between gap-2 border-t border-[#E7E0D6]/70 pt-2 sm:order-2 sm:w-auto sm:flex-nowrap sm:gap-3 sm:border-t-0 sm:pt-0">
          {/* Kas */}
          <div className="flex items-center gap-2 rounded-lg border border-[#E7E0D6] bg-[#FAF8F5] px-2.5 py-1">
            <Coins className="size-4 shrink-0 text-[#C89B3C]" />
            <div className="leading-tight">
              <p className="text-[10px] font-medium tracking-wide text-[#57534E] uppercase">
                Kas Lapau
              </p>
              <p className={cn('text-xs font-bold sm:text-sm tabular-nums', cashTone)}>
                {formatRupiah(cash)}
              </p>
            </div>
          </div>

          {/* Reputasi */}
          <div className="flex min-w-[104px] items-center gap-2 rounded-lg border border-[#E7E0D6] bg-[#FAF8F5] px-2.5 py-1">
            <Star className="size-4 shrink-0 text-[#C89B3C]" />
            <div className="flex-1 leading-tight">
              <div className="flex items-baseline justify-between gap-1.5">
                <span className="text-[10px] font-medium tracking-wide text-[#57534E] uppercase">
                  Reputasi
                </span>
                <span className="text-xs font-bold text-[#1C1917] tabular-nums">
                  {safeRep}
                  <span className="font-normal text-[#57534E]">/100</span>
                </span>
              </div>
              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#E7E0D6]">
                <div
                  className={cn('h-full rounded-full transition-all', repBarColor)}
                  style={{ width: `${safeRep}%` }}
                />
              </div>
            </div>
          </div>

          {/* Moral Tim */}
          <div className="flex min-w-[118px] items-center gap-2 rounded-lg border border-[#E7E0D6] bg-[#FAF8F5] px-2.5 py-1">
            <HeartHandshake className="size-4 shrink-0 text-[#8B1E1E]" />
            <div className="flex-1 leading-tight">
              <div className="flex items-baseline justify-between gap-1.5">
                <span className="text-[10px] font-medium tracking-wide text-[#57534E] uppercase">
                  Moral Tim
                </span>
                <span className="flex items-center gap-1 text-xs font-bold text-[#1C1917] tabular-nums">
                  {safeMorale}
                  <span className="font-normal text-[#57534E]">/100</span>
                  {safeMorale >= MORALE_HIGH_THRESHOLD && (
                    <span
                      title="Moral tinggi: bonus +5% permintaan harian"
                      className="rounded bg-emerald-100 px-1 text-[9px] font-semibold text-emerald-800"
                    >
                      +5%
                    </span>
                  )}
                  {safeMorale < MORALE_LOW_THRESHOLD && (
                    <span
                      title="Moral rendah: penalti -15% permintaan harian"
                      className="rounded bg-red-100 px-1 text-[9px] font-semibold text-red-800"
                    >
                      -15%
                    </span>
                  )}
                </span>
              </div>
              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#E7E0D6]">
                <div
                  className={cn('h-full rounded-full transition-all', moraleBarColor)}
                  style={{ width: `${safeMorale}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Right: Buku Tambo & Mute */}
        <div className="order-2 flex items-center gap-1.5 sm:order-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onOpenTambo}
            className="h-8 border-[#C89B3C]/70 bg-[#FDF8EC] px-2.5 text-xs font-semibold text-[#7A5915] hover:bg-[#F6E9C9] hover:text-[#5E430E]"
          >
            <BookOpen className="size-3.5 text-[#9A7424]" />
            <span>Buku Tambo</span>
            <span className="rounded-md bg-white/90 px-1.5 py-0.5 text-[11px] font-bold text-[#8B1E1E] ring-1 ring-[#E8D49E] tabular-nums">
              {safeLore}/{TOTAL_LORE_CARDS}
            </span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            onClick={onToggleMute}
            aria-label={muted ? 'Nyalakan audio' : 'Bisukan audio'}
            aria-pressed={muted}
            className="size-8 border-[#E7E0D6] bg-white text-[#1C1917] hover:bg-[#FAF8F5]"
          >
            {muted ? (
              <VolumeX className="size-4 text-[#8B1E1E]" />
            ) : (
              <Volume2 className="size-4 text-[#8B1E1E]" />
            )}
          </Button>
        </div>
      </div>
    </header>
  );
}
