/**
 * Helper TAMPILAN murni untuk kartu Event Sore (tanpa React/DOM).
 * Efek tetap diterapkan persis oleh store; di kartu hanya arah & besar-kecilnya yang ditunjukkan,
 * angka pastinya baru terbuka setelah kartu dipilih ("dibalik").
 */
import type { EventChoiceEffects } from '@/lib/types';

export type EffectKey = 'kas' | 'reputasi' | 'moral';

export interface EffectHint {
  key: EffectKey;
  direction: 'up' | 'down';
  /** 1 = kecil, 2 = besar. */
  strength: 1 | 2;
}

export const BIG_CASH_DELTA = 500_000;
export const BIG_STAT_DELTA = 5;

export function getEffectHints(effects: EventChoiceEffects): EffectHint[] {
  const hints: EffectHint[] = [];
  const push = (key: EffectKey, delta: number, big: number) => {
    if (delta === 0) return;
    hints.push({ key, direction: delta > 0 ? 'up' : 'down', strength: Math.abs(delta) >= big ? 2 : 1 });
  };
  push('kas', effects.cashDelta, BIG_CASH_DELTA);
  push('reputasi', effects.reputationDelta, BIG_STAT_DELTA);
  push('moral', effects.moraleDelta, BIG_STAT_DELTA);
  return hints;
}

export const EFFECT_LABEL: Record<EffectKey, string> = {
  kas: 'Kas',
  reputasi: 'Reputasi',
  moral: 'Moral',
};
