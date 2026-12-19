'use client';

import { useState } from 'react';
import { ChevronLeft, ChevronRight, Minus, Plus } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { KatoStyle } from '@/lib/types';
import {
  TOUR_MATO_SAMPLE,
  TOUR_PORTION_MAX,
  TOUR_PORTION_STEP,
  TOUR_STEPS,
  checkKatoAnswer,
  getPortionVerdict,
} from './tour-steps';

const VERDICT_TEXT = {
  sedikit: { text: 'Terlalu sedikit — pelanggan bisa pulang kecewa.', tone: 'text-amber-700' },
  pas: { text: 'Pas! Laris tanpa banyak sisa.', tone: 'text-emerald-700' },
  banyak: { text: 'Kebanyakan — lauk bisa bersisa & terbuang.', tone: 'text-[#B91C1C]' },
} as const;

const QUIZ_OPTIONS: Array<{ style: KatoStyle; label: string }> = [
  { style: 'mandaki', label: 'Mandaki ⬆' },
  { style: 'mandata', label: 'Mandata ➡' },
  { style: 'manurun', label: 'Manurun ⬇' },
  { style: 'malereang', label: 'Malereang ↗' },
];

function PortionPractice() {
  const [count, setCount] = useState(0);
  const verdict = getPortionVerdict(count);
  const plates = Math.min(8, Math.ceil(count / 10));
  return (
    <div data-testid="tour-portion" data-verdict={verdict} className="flex items-center gap-4">
      <div aria-hidden className="flex h-12 w-12 flex-col-reverse items-center gap-[2px]">
        {Array.from({ length: 8 }, (_, i) => (
          <span
            key={i}
            className={cn('block h-1 rounded-full transition-all', i < plates ? 'w-11 bg-[#FDF8EC] ring-1 ring-[#C89B3C]' : 'w-9 bg-[#E7E0D6]/60')}
          />
        ))}
      </div>
      <button
        type="button"
        aria-label="Kurangi porsi latihan"
        onClick={() => setCount((c) => Math.max(0, c - TOUR_PORTION_STEP))}
        className="flex size-9 items-center justify-center rounded-full border border-[#E7E0D6] bg-white active:scale-90"
      >
        <Minus className="size-4" />
      </button>
      <span className="w-12 text-center text-2xl font-black tabular-nums">{count}</span>
      <button
        type="button"
        aria-label="Tambah porsi latihan"
        onClick={() => setCount((c) => Math.min(TOUR_PORTION_MAX, c + TOUR_PORTION_STEP))}
        className="flex size-9 items-center justify-center rounded-full bg-[#8B1E1E] text-white active:scale-90"
      >
        <Plus className="size-4" />
      </button>
      <p className={cn('min-w-0 flex-1 text-xs font-semibold', count > 0 ? VERDICT_TEXT[verdict].tone : 'text-[#57534E]')}>
        {count > 0 ? VERDICT_TEXT[verdict].text : 'Coba tekan + untuk menakar porsi Rendang.'}
      </p>
    </div>
  );
}

function KatoQuiz() {
  const [answer, setAnswer] = useState<KatoStyle | null>(null);
  const correct = answer ? checkKatoAnswer(answer) : null;
  return (
    <div data-testid="tour-quiz" data-result={correct === null ? 'belum' : correct ? 'benar' : 'salah'} className="space-y-2">
      <p className="text-sm font-semibold">👴 Datuak menyapamu di lapau. Kato apa yang tepat?</p>
      <div className="grid grid-cols-2 gap-2">
        {QUIZ_OPTIONS.map((opt) => (
          <button
            key={opt.style}
            type="button"
            onClick={() => setAnswer(opt.style)}
            className={cn(
              'rounded-xl border px-3 py-2 text-sm font-bold transition active:scale-95',
              answer === opt.style
                ? checkKatoAnswer(opt.style)
                  ? 'border-emerald-400 bg-emerald-50 text-emerald-800'
                  : 'border-red-300 bg-red-50 text-[#B91C1C]'
                : 'border-[#E7E0D6] bg-white hover:border-[#C89B3C]',
            )}
          >
            {opt.label}
          </button>
        ))}
      </div>
      {correct !== null && (
        <p role="status" className={cn('text-xs font-semibold', correct ? 'text-emerald-700' : 'text-[#B91C1C]')}>
          {correct
            ? '😊 Tepat! Mandaki = bertutur "mendaki" kepada yang lebih tua.'
            : '😐 Belum tepat. Datuak lebih tua dan dituakan — tutur kita "mendaki".'}
        </p>
      )}
    </div>
  );
}

function FlipPractice() {
  const [flipped, setFlipped] = useState(false);
  return (
    <button
      type="button"
      aria-label="Balik kartu latihan"
      aria-pressed={flipped}
      onClick={() => setFlipped(true)}
      className={cn(
        'flex w-full items-center gap-3 rounded-2xl border-2 p-3 text-left transition-all motion-reduce:transition-none',
        flipped ? 'border-[#C89B3C] bg-white' : 'border-[#E7E0D6] bg-white hover:border-[#8B1E1E]',
      )}
      style={{ transform: flipped ? 'perspective(700px) rotateY(0deg)' : undefined }}
    >
      <span
        aria-hidden
        className="flex h-12 w-9 shrink-0 items-center justify-center rounded-lg bg-[#8B1E1E] bg-[repeating-linear-gradient(45deg,rgba(200,155,60,.35)_0_4px,transparent_4px_10px)] font-black text-[#F7DC98]"
      >
        ?
      </span>
      <span className="min-w-0 text-sm">
        <span className="block font-bold">Olah sisa lauk untuk makan karyawan</span>
        {flipped ? (
          <span className="block text-xs font-bold text-emerald-700 tabular-nums">Kas +Rp 200.000 · Moral +4 · Reputasi −2</span>
        ) : (
          <span className="block text-xs text-[#57534E]">💰▲ ❤️▲ ⭐▼ — ketuk untuk membalik</span>
        )}
      </span>
    </button>
  );
}

function MatoPractice() {
  const total = TOUR_MATO_SAMPLE.reduce((sum, e) => sum + e.mato, 0);
  return (
    <ul className="space-y-1.5">
      {TOUR_MATO_SAMPLE.map((e) => (
        <li key={e.name} className="flex items-center gap-2 text-xs">
          <span className="w-16 shrink-0 font-semibold">{e.name}</span>
          <span className="h-3 flex-1 overflow-hidden rounded-full bg-[#F5EFE6]">
            <span
              data-testid="tour-mato-bar"
              className="block h-full rounded-full bg-[#C89B3C]"
              style={{ width: `${(e.mato / total) * 100}%` }}
            />
          </span>
          <span className="w-12 text-right font-bold tabular-nums">{e.mato} mato</span>
        </li>
      ))}
    </ul>
  );
}

const PRACTICE = [PortionPractice, KatoQuiz, FlipPractice, MatoPractice];

/** Tutorial "Cara Main" interaktif: 4 langkah, masing-masing dengan latihan kecil. */
export function HowToPlayTour() {
  const [step, setStep] = useState(0);
  const current = TOUR_STEPS[step];
  const Practice = PRACTICE[step];
  const last = step === TOUR_STEPS.length - 1;

  return (
    <div data-testid="tour" data-step={step} className="space-y-3">
      <div className="flex items-center justify-center gap-1.5">
        {TOUR_STEPS.map((s, i) => (
          <button
            key={s.phase}
            type="button"
            data-testid="tour-dot"
            aria-label={`Langkah ${i + 1}: ${s.phase}`}
            aria-current={i === step ? 'step' : undefined}
            onClick={() => setStep(i)}
            className={cn('h-2 rounded-full transition-all', i === step ? 'w-6 bg-[#8B1E1E]' : 'w-2 bg-[#D6CEC2]')}
          />
        ))}
      </div>

      <div key={step} className="animate-in fade-in slide-in-from-right-4 space-y-3 rounded-2xl border border-[#E7E0D6] bg-white p-4 duration-300 motion-reduce:animate-none">
        <div className="flex items-center gap-3">
          <span aria-hidden className="flex size-12 items-center justify-center rounded-2xl bg-[#FDF8EC] text-3xl ring-1 ring-[#E8D49E]">
            {current.emoji}
          </span>
          <div>
            <p className="text-[11px] font-bold tracking-wider text-[#8B1E1E] uppercase tabular-nums">
              {step + 1}/{TOUR_STEPS.length} · {current.phase}
            </p>
            <p className="text-base font-extrabold">{current.title}</p>
          </div>
        </div>
        <p className="text-xs leading-relaxed text-[#57534E]">{current.line}</p>
        <div className="rounded-xl bg-[#FAF8F5] p-3 ring-1 ring-[#E7E0D6]">
          <p className="mb-2 text-[10px] font-bold tracking-wider text-[#9A7424] uppercase">Coba sekarang</p>
          <Practice />
        </div>
      </div>

      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => setStep((s) => Math.max(0, s - 1))}
          disabled={step === 0}
          className="flex items-center gap-1 rounded-full px-3 py-1.5 text-sm font-semibold text-[#57534E] hover:bg-[#F5EFE6] disabled:opacity-30"
        >
          <ChevronLeft className="size-4" /> Sebelumnya
        </button>
        {!last && (
          <button
            type="button"
            onClick={() => setStep((s) => Math.min(TOUR_STEPS.length - 1, s + 1))}
            className="flex items-center gap-1 rounded-full bg-[#8B1E1E] px-4 py-1.5 text-sm font-bold text-white hover:bg-[#731818] active:scale-95"
          >
            Berikutnya <ChevronRight className="size-4" />
          </button>
        )}
      </div>
    </div>
  );
}
