'use client';

/**
 * Intro "Pulang ka Lapau": overlay layar penuh di atas game. Rumah Gadang dilukis dengan garis
 * emas, barisan itiak pulang patang lewat bersama satu pepatah rantau, lalu pintu tengah
 * terbuka (overlay terbelah kiri–kanan) memperlihatkan Lapau yang sudah dimuat di belakangnya.
 * Bisa dilewati kapan saja (tombol Lewati, klik di mana saja, Enter/Esc/Space).
 */
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  getIntroTimeline,
  pickPepatah,
  type IntroAnimationSpeed,
  type IntroPhaseName,
  type IntroVariant,
} from './intro-logic';
import { RumahGadangSvg } from './RumahGadangSvg';
import { playTalempong } from './talempong';

export interface IntroTransitionProps {
  variant: Exclude<IntroVariant, 'mati'>;
  onDone: () => void;
  animationSpeed?: IntroAnimationSpeed;
  /** Indeks pepatah di PEPATAH_INTRO (dibungkus otomatis). */
  pepatahIndex?: number;
  /** Volume efek 0..100; 0 = tanpa bunyi talempong. */
  soundVolume?: number;
}

const SKIP_KEYS = new Set(['Enter', 'Escape', ' ', 'Spacebar']);

const INTRO_CSS = `
.intro-root { position: fixed; inset: 0; z-index: 200; cursor: pointer; overflow: hidden; }
.intro-half {
  position: absolute; top: 0; bottom: 0; width: 50%; overflow: hidden;
  background-color: #8B1E1E;
  background-image:
    radial-gradient(circle at 50% 42%, rgba(200,155,60,0.22), transparent 62%),
    repeating-linear-gradient(45deg, rgba(255,255,255,0.035) 0 2px, transparent 2px 14px),
    repeating-linear-gradient(-45deg, rgba(0,0,0,0.05) 0 2px, transparent 2px 14px);
  background-size: 200% 100%, auto, auto;
  transition: transform var(--intro-open-ms) cubic-bezier(0.7, 0, 0.25, 1);
  will-change: transform;
}
.intro-half-left { left: 0; background-position: 0 0, 0 0, 0 0; }
.intro-half-right { right: 0; background-position: 100% 0, 0 0, 0 0; }
.intro-root[data-phase="open"] .intro-half-left { box-shadow: inset -3px 0 0 rgba(232,199,122,0.9); }
.intro-root[data-phase="open"] .intro-half-right { box-shadow: inset 3px 0 0 rgba(232,199,122,0.9); }
.intro-root[data-phase="open"] .intro-half-left { transform: translateX(-102%); }
.intro-root[data-phase="open"] .intro-half-right { transform: translateX(102%); }
.intro-scene {
  position: absolute; top: 0; bottom: 0; width: 200%;
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  gap: clamp(0.5rem, 2.5vh, 1.5rem); padding: 1.5rem;
}
.intro-half-left .intro-scene { left: 0; }
.intro-half-right .intro-scene { right: 0; }
.intro-svg { width: min(86vw, 640px); height: auto; filter: drop-shadow(0 0 10px rgba(200,155,60,0.35)); }
.intro-stroke {
  stroke-dasharray: 1; stroke-dashoffset: 1;
  animation: intro-draw var(--intro-stroke-ms) ease-out forwards;
  animation-delay: calc(var(--i, 0) * var(--intro-stagger-ms));
}
.intro-root[data-static="true"] .intro-stroke { animation: none; stroke-dashoffset: 0; }
.intro-motif { opacity: 0; transition: opacity 400ms ease-out; }
.intro-root[data-phase="motif"] .intro-motif,
.intro-root[data-phase="open"] .intro-motif { opacity: 1; }
.intro-ducks { animation: intro-march 2.4s linear infinite; }
.intro-pepatah {
  max-width: min(86vw, 640px); text-align: center; color: #FAF8F5;
  opacity: 0; transform: translateY(6px);
  transition: opacity 450ms ease-out, transform 450ms ease-out;
}
.intro-root[data-phase="motif"] .intro-pepatah { opacity: 1; transform: none; }
.intro-root[data-phase="open"] .intro-pepatah { opacity: 0; transition-duration: 200ms; }
.intro-door { transition: stroke 200ms; }
.intro-root[data-phase="open"] .intro-door { stroke: #FAF8F5; }
.intro-root[data-variant="fade"] { animation: intro-fade var(--intro-fade-ms) ease-out forwards; }
@keyframes intro-draw { to { stroke-dashoffset: 0; } }
@keyframes intro-march { from { transform: translateX(0); } to { transform: translateX(30px); } }
@keyframes intro-fade { from { opacity: 1; } to { opacity: 0; } }
@media (prefers-reduced-motion: reduce) {
  .intro-stroke { animation: none; stroke-dashoffset: 0; }
  .intro-ducks { animation: none; }
}
`;

function phaseDuration(phases: { name: IntroPhaseName; startMs: number; endMs: number }[], name: IntroPhaseName) {
  const p = phases.find((x) => x.name === name);
  return p ? p.endMs - p.startMs : 0;
}

export function IntroTransition({
  variant,
  onDone,
  animationSpeed = 'normal',
  pepatahIndex = 0,
  soundVolume = 0,
}: IntroTransitionProps) {
  const timeline = useMemo(() => getIntroTimeline(variant, animationSpeed), [variant, animationSpeed]);
  const [phase, setPhase] = useState<IntroPhaseName>(timeline.phases[0]?.name ?? 'fade');
  const doneRef = useRef(false);
  const soundPlayedRef = useRef(false);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const onDoneRef = useRef(onDone);
  const skipButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);

  const clearTimers = useCallback(() => {
    for (const t of timersRef.current) clearTimeout(t);
    timersRef.current = [];
  }, []);

  const finish = useCallback(() => {
    if (doneRef.current) return;
    doneRef.current = true;
    clearTimers();
    onDoneRef.current();
  }, [clearTimers]);

  // Linimasa fase + selesai otomatis. Timer dibersihkan saat unmount (aman StrictMode).
  useEffect(() => {
    if (doneRef.current) return undefined;
    for (const p of timeline.phases.slice(1)) {
      timersRef.current.push(setTimeout(() => setPhase(p.name), p.startMs));
    }
    timersRef.current.push(setTimeout(finish, timeline.totalMs));
    return clearTimers;
  }, [timeline, finish, clearTimers]);

  // Lewati dengan keyboard.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!SKIP_KEYS.has(event.key)) return;
      event.preventDefault();
      finish();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [finish]);

  // Fokus ke tombol Lewati + bunyi talempong sekali di awal.
  useEffect(() => {
    skipButtonRef.current?.focus();
    if (!soundPlayedRef.current && variant !== 'fade' && soundVolume > 0) {
      soundPlayedRef.current = true;
      playTalempong(soundVolume);
    }
  }, [variant, soundVolume]);

  const pepatah = variant === 'penuh' ? pickPepatah(pepatahIndex) : null;
  const drawMs = phaseDuration(timeline.phases, 'draw');
  const style = {
    '--intro-open-ms': `${phaseDuration(timeline.phases, 'open')}ms`,
    '--intro-stroke-ms': `${Math.round(drawMs * 0.7)}ms`,
    '--intro-stagger-ms': `${Math.round((drawMs * 0.3) / 9)}ms`,
    '--intro-fade-ms': `${phaseDuration(timeline.phases, 'fade')}ms`,
  } as CSSProperties;

  const renderScene = (copy: 'left' | 'right') => (
    <div className="intro-scene" aria-hidden={copy === 'right' ? true : undefined}>
      <RumahGadangSvg className="intro-svg" showMotif={variant === 'penuh'} />
      {pepatah && (
        <div className="intro-pepatah" aria-live={copy === 'left' ? 'polite' : undefined}>
          <p className="text-base font-semibold italic leading-snug text-[#F5DFA6] sm:text-xl">
            “{pepatah.minang}”
          </p>
          <p className="mt-1 text-xs text-[#FAF8F5]/80 sm:text-sm">{pepatah.arti}</p>
        </div>
      )}
    </div>
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Intro Pulang ka Lapau"
      data-phase={phase}
      data-variant={variant}
      data-static={variant === 'singkat' ? 'true' : undefined}
      className="intro-root"
      style={style}
      onClick={finish}
    >
      <style>{INTRO_CSS}</style>
      <div className="intro-half intro-half-left">{renderScene('left')}</div>
      <div className="intro-half intro-half-right">{renderScene('right')}</div>
      <button
        ref={skipButtonRef}
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          finish();
        }}
        className="absolute bottom-4 right-4 z-10 rounded-full border border-[#C89B3C] bg-[#1C1917]/70 px-4 py-2 text-sm font-semibold text-[#FAF8F5] backdrop-blur-sm transition hover:bg-[#1C1917] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C89B3C] sm:bottom-6 sm:right-6"
      >
        Lewati ›
      </button>
    </div>
  );
}
