'use client';

import { useEffect, useState } from 'react';

export interface TypewriterTextProps {
  text: string;
  /** Jeda per huruf (ms). 0 = tampil langsung. */
  delayMs: number;
  className?: string;
}

/**
 * Teks yang muncul huruf demi huruf seperti diketik. Klik untuk melewati.
 * Teks lengkap selalu ada untuk pembaca layar (sr-only).
 */
export function TypewriterText({ text, delayMs, className }: TypewriterTextProps) {
  const [state, setState] = useState({ text, count: delayMs > 0 ? 0 : text.length });
  // Teks baru (mis. balasan NPC) → mulai mengetik ulang.
  if (state.text !== text) setState({ text, count: delayMs > 0 ? 0 : text.length });
  const count = state.text === text ? state.count : 0;
  const done = count >= text.length;

  useEffect(() => {
    if (done || delayMs <= 0) return;
    const id = setTimeout(() => setState((s) => ({ ...s, count: Math.min(s.text.length, s.count + 1) })), delayMs);
    return () => clearTimeout(id);
  }, [count, done, delayMs]);

  return (
    <span
      data-testid="typewriter"
      data-done={done ? 'true' : 'false'}
      onClick={() => setState({ text, count: text.length })}
      className={className}
    >
      {done ? (
        <span data-testid="typewriter-visible">{text}</span>
      ) : (
        <>
          <span aria-hidden data-testid="typewriter-visible">
            {text.slice(0, count)}
          </span>
          <span aria-hidden className="ml-0.5 inline-block w-1.5 animate-pulse text-[#C89B3C] motion-reduce:animate-none">
            ▍
          </span>
          <span className="sr-only">{text}</span>
        </>
      )}
    </span>
  );
}
