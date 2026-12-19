import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { getEffectHints } from '@/components/phases/evening/evening-view';
import { ChoiceCard } from '@/components/phases/evening/ChoiceCard';
import type { EventChoice } from '@/lib/types';

afterEach(() => cleanup());

const CHOICE: EventChoice = {
  id: 'c1',
  label: 'Tonjolkan lauk yang hemat bahan ini',
  katoHint: 'Kato Mandata — jelaskan jujur ke pelanggan',
  outcomeText: 'Pelanggan memahami.',
  effects: { cashDelta: 750_000, reputationDelta: -1, moraleDelta: 0 },
};

describe('evening-view helpers (display only)', () => {
  it('turns exact deltas into direction + strength, skipping zero effects', () => {
    expect(getEffectHints(CHOICE.effects)).toEqual([
      { key: 'kas', direction: 'up', strength: 2 },
      { key: 'reputasi', direction: 'down', strength: 1 },
    ]);
    expect(
      getEffectHints({ cashDelta: -100_000, reputationDelta: 6, moraleDelta: -8 }).map((h) => [h.key, h.direction, h.strength]),
    ).toEqual([
      ['kas', 'down', 1],
      ['reputasi', 'up', 2],
      ['moral', 'down', 2],
    ]);
    expect(getEffectHints({ cashDelta: 0, reputationDelta: 0, moraleDelta: 0 })).toEqual([]);
  });
});

describe('ChoiceCard', () => {
  it('hides exact numbers but shows effect directions, and selects on click', () => {
    const onSelect = vi.fn();
    render(<ChoiceCard index={0} choice={CHOICE} panjarEmployeeName={null} onSelect={onSelect} />);
    const card = screen.getByRole('button', { name: /Tonjolkan lauk yang hemat bahan ini/i });
    expect(card.textContent).not.toMatch(/Rp\s?[\d.]+/);
    expect(card.textContent).not.toContain('750');
    const hints = within(card).getAllByTestId(/^effect-hint-/);
    expect(hints).toHaveLength(2);
    expect(within(card).getByTestId('effect-hint-kas').getAttribute('data-direction')).toBe('up');
    expect(within(card).getByTestId('effect-hint-kas').getAttribute('aria-label')).toMatch(/Kas naik/i);
    fireEvent.click(card);
    expect(onSelect).toHaveBeenCalledWith(CHOICE);
  });

  it('still names the employee for panjar (without the amount) and marks Tambo unlocks', () => {
    render(
      <ChoiceCard
        index={1}
        choice={{
          ...CHOICE,
          label: 'Bantu Ajo Rian',
          effects: { cashDelta: -500_000, reputationDelta: 0, moraleDelta: 5, panjarEmployeeId: 'rian', panjarAmount: 500_000, unlockLoreId: 'lore-kakap' },
        }}
        panjarEmployeeName="Ajo Rian"
        onSelect={() => {}}
      />,
    );
    const card = screen.getByRole('button', { name: /Bantu Ajo Rian/i });
    expect(card.textContent).toContain('Panjar Ajo Rian');
    expect(card.textContent).not.toContain('500.000');
    expect(card.textContent).toContain('Kartu Tambo');
  });
});
