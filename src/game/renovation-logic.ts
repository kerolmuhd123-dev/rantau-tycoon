/**
 * [Eksperimen Mode Renovasi] Data hotspot perabot untuk klik/ketuk langsung di Lapau.
 *
 * Tidak mengimpor `phaser` agar bisa dites di Vitest dan aman SSR.
 * Semua koordinat memakai kanvas 960x540 (`public/assets/bg/lapau-interior.png`).
 */
import type { UpgradeId } from '@/lib/types';
import { getUpgradeHighlightRects } from '@/game/upgrade-visuals';

export interface Point {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Hotspot {
  id: UpgradeId;
  /** Area benda asli (level 0) yang bisa diklik/diketuk dan diberi sorotan. */
  highlight: readonly Rect[];
}

export const HOTSPOTS: readonly Hotspot[] = [
  {
    id: 'meja_kursi',
    highlight: [
      { x: 318, y: 288, w: 154, h: 116 },
      { x: 515, y: 360, w: 155, h: 116 },
      { x: 688, y: 288, w: 154, h: 116 },
    ],
  },
  { id: 'dapur', highlight: [{ x: 76, y: 230, w: 172, h: 98 }] },
  { id: 'etalase', highlight: [{ x: 468, y: 92, w: 232, h: 170 }] },
  { id: 'lampu', highlight: [{ x: 280, y: 56, w: 40, h: 56 }] },
  { id: 'kipas', highlight: [{ x: 822, y: 118, w: 48, h: 48 }] },
  { id: 'lantai', highlight: [{ x: 238, y: 440, w: 104, h: 56 }] },
];

const inRect = (p: Point, r: Rect): boolean =>
  p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;

/** Area highlight aktif untuk satu perabot (menyesuaikan ukuran benda baru bila level >= 1). */
export function getHotspotHighlights(id: UpgradeId, level: number = 0): readonly Rect[] {
  const upgraded = level > 0 ? getUpgradeHighlightRects(id, level) : null;
  if (upgraded) return upgraded;
  return HOTSPOTS.find((h) => h.id === id)?.highlight ?? [];
}

/** Hotspot yang area highlight-nya memuat titik (untuk hover & klik/ketuk langsung). */
export function hotspotAt(
  p: Point,
  owned?: Partial<Record<UpgradeId, number>>,
): UpgradeId | null {
  for (const h of HOTSPOTS) {
    const rects = owned ? getHotspotHighlights(h.id, owned[h.id] ?? 0) : h.highlight;
    if (rects.some((r) => inRect(p, r))) return h.id;
  }
  return null;
}
