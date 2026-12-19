'use client';

import { useEffect } from 'react';
import { Check, Lock, Palette, Wallet, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  MAX_UPGRADE_LEVEL,
  UPGRADE_CATALOG,
  getOwnedLevel,
  validatePurchase,
} from '@/lib/upgrades';
import type { OwnedUpgrades, UpgradeId, UpgradeVisualLevel } from '@/lib/types';

export interface UpgradeSheetProps {
  open: boolean;
  upgradeId: UpgradeId | null;
  ownedUpgrades: OwnedUpgrades;
  /** Level tampilan yang sedang dipasang (0..owned); default = level tertinggi yang dimiliki. */
  displayedLevel?: UpgradeVisualLevel;
  cash: number;
  onBuy: (id: UpgradeId) => void;
  /** Ganti tampilan visual ke level yang sudah terbuka (0..owned) tanpa mengubah bonus. */
  onSelectVisual?: (id: UpgradeId, level: UpgradeVisualLevel) => void;
  onClose: () => void;
}

const VISUAL_LEVELS: readonly UpgradeVisualLevel[] = [0, 1, 2, 3];

function formatRupiah(amount: number): string {
  const abs = new Intl.NumberFormat('id-ID').format(Math.abs(Math.round(amount)));
  return amount < 0 ? `-Rp ${abs}` : `Rp ${abs}`;
}

/**
 * [Eksperimen Tata & Dekor Lapau] Panel bawah untuk SATU perabot yang diklik/diketuk di Lapau.
 * Tidak modal agar interior Lapau tetap terlihat saat meng-upgrade atau mengganti tampilan.
 */
export function UpgradeSheet({
  open,
  upgradeId,
  ownedUpgrades,
  displayedLevel,
  cash,
  onBuy,
  onSelectVisual,
  onClose,
}: UpgradeSheetProps) {
  const visible = open && upgradeId !== null;

  useEffect(() => {
    if (!visible) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [visible, onClose]);

  if (!visible || upgradeId === null) return null;

  const def = UPGRADE_CATALOG[upgradeId];
  const level = getOwnedLevel(upgradeId, ownedUpgrades);
  const activeVisual: UpgradeVisualLevel =
    displayedLevel !== undefined && displayedLevel <= level
      ? displayedLevel
      : (level as UpgradeVisualLevel);
  const maxed = level >= MAX_UPGRADE_LEVEL;
  const check = maxed ? null : validatePurchase(upgradeId, ownedUpgrades, cash);
  const titleId = `upgrade-sheet-${upgradeId}`;

  return (
    <section
      role="dialog"
      aria-modal="false"
      aria-labelledby={titleId}
      className="fixed inset-x-0 bottom-0 z-40 mx-auto max-h-[45dvh] w-full max-w-xl animate-in slide-in-from-bottom-6 overflow-y-auto rounded-t-2xl border border-b-0 border-[#E7E0D6] bg-[#FAF8F5] px-4 pt-3 pb-4 text-[#1C1917] shadow-[0_-8px_30px_rgba(28,25,23,0.18)]"
    >
      <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-[#E7E0D6]" aria-hidden="true" />
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="size-4 shrink-0 rounded-sm ring-1 ring-black/10"
            style={{ backgroundColor: def.placeholderColor }}
          />
          <h2 id={titleId} className="text-base font-bold text-[#8B1E1E]">
            {def.name}
          </h2>
          <span className="text-xs font-semibold text-[#57534E] tabular-nums">
            Lv {level}/{MAX_UPGRADE_LEVEL}
          </span>
          <span className="flex gap-1" aria-hidden="true">
            {[1, 2, 3].map((n) => (
              <span
                key={n}
                data-level-dot={n <= level ? 'on' : 'off'}
                className={`size-2 rounded-full ${n <= level ? 'bg-[#C89B3C]' : 'bg-[#E7E0D6]'}`}
              />
            ))}
          </span>
        </div>
        <Button type="button" variant="ghost" size="sm" onClick={onClose} aria-label="Tutup" className="text-[#57534E]">
          <X className="size-4" />
        </Button>
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm">
        {maxed ? (
          <p className="flex items-center gap-1 font-semibold text-emerald-700">
            <Check className="size-4" />
            Maksimal · {def.effectLabels[MAX_UPGRADE_LEVEL - 1]}
          </p>
        ) : (
          <p className="text-[#57534E]">
            Lv {level + 1}: <span className="font-medium text-[#1C1917]">{def.effectLabels[level]}</span>
          </p>
        )}
        <p className="flex items-center gap-1 text-xs text-[#57534E]">
          <Wallet className="size-3.5 text-[#C89B3C]" />
          Kas <span className="font-semibold text-[#1C1917] tabular-nums">{formatRupiah(cash)}</span>
        </p>
      </div>

      {level >= 1 && onSelectVisual && (
        <div className="mt-3 rounded-xl border border-[#E7E0D6] bg-white px-3 py-2">
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1 text-xs">
            <span className="flex items-center gap-1.5 font-semibold text-[#1C1917]">
              <Palette className="size-3.5 text-[#C89B3C]" />
              Tampilan Terpasang
            </span>
            {activeVisual !== level && (
              <span className="text-[11px] text-[#57534E]">
                Tampil {activeVisual === 0 ? 'Asli' : `Lv ${activeVisual}`} · bonus tetap Lv {level}
              </span>
            )}
          </div>
          <div role="group" aria-label="Pilih tampilan perabot" className="grid grid-cols-4 gap-1.5">
            {VISUAL_LEVELS.map((lv) => {
              const unlocked = lv <= level;
              const selected = activeVisual === lv;
              return (
                <Button
                  key={lv}
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!unlocked}
                  aria-pressed={selected}
                  onClick={() => onSelectVisual(upgradeId, lv)}
                  className={
                    selected
                      ? 'h-8 border-[#8B1E1E] bg-[#8B1E1E] text-xs font-bold text-white hover:bg-[#731818] hover:text-white'
                      : unlocked
                        ? 'h-8 border-[#E7E0D6] bg-[#FAF8F5] text-xs font-medium text-[#1C1917] hover:bg-[#F5EFE6]'
                        : 'h-8 border-[#E7E0D6] bg-[#F5F5F4] text-xs text-[#57534E]/70'
                  }
                >
                  {!unlocked && <Lock className="size-3" />}
                  {lv === 0 ? 'Asli' : `Lv ${lv}`}
                </Button>
              );
            })}
          </div>
        </div>
      )}

      {!maxed && (
        <div className="mt-3 flex items-center justify-between gap-3">
          <span className="text-lg font-bold tabular-nums">{formatRupiah(def.prices[level] ?? 0)}</span>
          <Button
            type="button"
            disabled={!check?.ok}
            onClick={() => onBuy(upgradeId)}
            className="bg-[#8B1E1E] px-6 text-white hover:bg-[#731818] disabled:bg-[#E7E0D6] disabled:text-[#57534E]"
          >
            Beli Lv {level + 1}
          </Button>
        </div>
      )}
      {check && !check.ok && <p className="mt-1.5 text-xs leading-snug text-[#8B1E1E]">{check.reason}</p>}
      <p className="mt-2 text-[11px] text-[#57534E]">
        Dicatat sebagai Biaya Investasi Usaha · Esc untuk menutup
      </p>
    </section>
  );
}
