'use client';

import { useEffect, useState } from 'react';
import { useSettingsStore } from '@/lib/settings';
import { easeOutCubic, formatRupiah } from './settlement-view';

export interface CountUpProps {
  value: number;
  durationMs?: number;
  className?: string;
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false;
}

/**
 * Angka Rupiah yang "menghitung naik". Nilai akhir selalu ada untuk pembaca layar (sr-only),
 * sehingga test & aksesibilitas tidak bergantung pada animasi.
 */
export function CountUp({ value, durationMs = 1200, className }: CountUpProps) {
  const speed = useSettingsStore((s) => s.animationSpeed);
  const [shown, setShown] = useState(value);

  useEffect(() => {
    if (typeof requestAnimationFrame !== 'function' || prefersReducedMotion()) return;
    const total = durationMs * (speed === 'cepat' ? 0.5 : 1);
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = (now - start) / total;
      setShown(Math.round(value * easeOutCubic(t)));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, durationMs, speed]);

  return (
    <span className={className}>
      <span aria-hidden className="tabular-nums">
        {formatRupiah(shown)}
      </span>
      <span className="sr-only">{formatRupiah(value)}</span>
    </span>
  );
}
