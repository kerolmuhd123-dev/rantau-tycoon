'use client';

/**
 * PhaserContainer — host kanvas Phaser 3 (960x540, Scale.FIT) untuk Next.js App Router.
 *
 * SSR safety (berlapis):
 * 1. Komponen yang diekspor dibungkus `next/dynamic(..., { ssr: false })` sehingga tidak pernah dirender di server.
 * 2. `phaser` TIDAK diimpor statis di file ini — modul `@/game/config` (yang mengimpor Phaser) baru dimuat
 *    lewat `import()` di dalam `useEffect`, yang hanya berjalan di browser.
 *
 * React StrictMode (mount -> unmount -> remount):
 * - Flag `cancelled` mencegah game dibuat oleh effect yang sudah di-cleanup saat `import()` masih berjalan.
 * - Cleanup memancarkan `PHASER_TEARDOWN_EVENT` (scene melepas listener `gameEventBus` secara sinkron)
 *   lalu memanggil `game.destroy(true)` sehingga tidak ada kanvas ganda maupun event `customer:select` ganda.
 *
 * Pemakaian (dari Client Component):
 *   import PhaserContainer from '@/components/game/PhaserContainer';
 *   <PhaserContainer className="w-full" />
 */
import dynamic from 'next/dynamic';
import { useEffect, useRef, useState } from 'react';
import type Phaser from 'phaser';
import { gameEventBus, PHASER_TEARDOWN_EVENT } from '@/game/event-bus';

export interface PhaserContainerProps {
  className?: string;
  /** Tampilkan overlay "Membuka Lapau…" sampai Signal `scene:ready` diterima. Default `true`. */
  showLoadingOverlay?: boolean;
}

function LoadingOverlay() {
  return (
    <div className="absolute inset-0 flex items-center justify-center bg-[#1C1917] text-sm font-semibold tracking-wide text-[#C89B3C]">
      Membuka Lapau…
    </div>
  );
}

export function PhaserCanvas({ className, showLoadingOverlay = true }: PhaserContainerProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let cancelled = false;
    let game: Phaser.Game | null = null;

    const offReady = gameEventBus.on('scene:ready', () => {
      if (!cancelled) setReady(true);
    });

    import('@/game/config')
      .then(({ createGame }) => {
        if (cancelled) return;
        game = createGame(host);
      })
      .catch((error: unknown) => {
        console.error('[PhaserContainer] Gagal memuat Phaser:', error);
      });

    return () => {
      cancelled = true;
      offReady();
      setReady(false);
      if (game) {
        game.events.emit(PHASER_TEARDOWN_EVENT);
        game.destroy(true);
        game = null;
      }
    };
  }, []);

  return (
    <div
      className={`relative aspect-video w-full overflow-hidden rounded-lg bg-[#1C1917] ${className ?? ''}`}
      data-testid="phaser-container"
    >
      <div ref={hostRef} className="absolute inset-0" />
      {showLoadingOverlay && !ready ? <LoadingOverlay /> : null}
    </div>
  );
}

/** Kanvas Phaser client-only (tanpa SSR). */
export const PhaserContainer = dynamic(() => Promise.resolve(PhaserCanvas), {
  ssr: false,
  loading: () => (
    <div className="relative aspect-video w-full overflow-hidden rounded-lg bg-[#1C1917]">
      <LoadingOverlay />
    </div>
  ),
});

export default PhaserContainer;
