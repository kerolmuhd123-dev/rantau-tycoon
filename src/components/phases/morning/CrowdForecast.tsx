'use client';

import { useState } from 'react';
import { CloudRain, Flame, Info, Sun, User } from 'lucide-react';
import { cn } from '@/lib/utils';
import { getCrowdLevel } from './morning-view';

export interface CrowdForecastProps {
  multiplier: number;
}

function getMood(multiplier: number) {
  if (multiplier < 0.9) {
    return {
      Icon: CloudRain,
      tone: 'border-amber-200 bg-amber-50 text-amber-900',
      hint: 'Agak sepi / hujan. Kurangi porsi lauk mahal agar sisa lauk tidak membengkak.',
    };
  }
  if (multiplier > 1.1) {
    return {
      Icon: Flame,
      tone: 'border-emerald-200 bg-emerald-50 text-emerald-900',
      hint: 'Ramai / hari gajian. Permintaan melonjak — tambah porsi lauk andalan bermargin baik.',
    };
  }
  return {
    Icon: Sun,
    tone: 'border-[#E8D49E] bg-[#FDF8EC] text-[#7A5915]',
    hint: 'Permintaan stabil. Sesuaikan porsi dengan bahan yang sedang hemat.',
  };
}

/** Ramalan keramaian sebagai baris ikon: cuaca + orang (1–5) + label singkat. */
export function CrowdForecast({ multiplier }: CrowdForecastProps) {
  const [open, setOpen] = useState(false);
  const level = getCrowdLevel(multiplier);
  const mood = getMood(multiplier);
  const MoodIcon = mood.Icon;

  return (
    <div
      data-testid="crowd-forecast"
      data-icons={level.icons}
      className={cn('rounded-2xl border px-3 py-2', mood.tone)}
    >
      <div className="flex items-center gap-3">
        <MoodIcon className="size-6 shrink-0" aria-hidden />
        <div className="flex items-end gap-0.5" aria-label={`Ramalan keramaian: ${level.label}`}>
          {Array.from({ length: 5 }, (_, i) => (
            <User
              key={i}
              data-testid={i < level.icons ? 'crowd-person' : undefined}
              aria-hidden
              className={cn(
                'size-5 transition-opacity',
                i < level.icons ? 'opacity-100' : 'opacity-20',
              )}
              strokeWidth={2.5}
            />
          ))}
        </div>
        <span className="text-base font-extrabold">{level.label}</span>
        <span className="text-[11px] font-semibold opacity-70 tabular-nums">×{multiplier.toFixed(2)}</span>
        <button
          type="button"
          aria-label="Rincian ramalan keramaian"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="ml-auto rounded-full p-1 opacity-70 hover:bg-white/60 hover:opacity-100"
        >
          <Info className="size-4" />
        </button>
      </div>
      {open && <p className="mt-1 text-xs opacity-90">{mood.hint}</p>}
    </div>
  );
}
