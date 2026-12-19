import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import {
  easeOutCubic,
  getProfitSlices,
  getRankTitle,
  getRoundReport,
  getStarRating,
} from '@/components/phases/settlement/settlement-view';
import { SettlementHero } from '@/components/phases/settlement/SettlementHero';
import { RoundReport } from '@/components/phases/settlement/RoundReport';
import { DISH_IDS } from '@/lib/constants';
import type { DishId, MatoSettlement, RoundSummary } from '@/lib/types';

afterEach(() => cleanup());

function perDish(values: number[]): Record<DishId, number> {
  return Object.fromEntries(DISH_IDS.map((id, i) => [id, values[i] ?? 0])) as Record<DishId, number>;
}

const SETTLEMENT: MatoSettlement = {
  totalSalesRevenue: 120_000_000,
  totalIngredientCost: 40_000_000,
  totalFixedOpsCost: 22_000_000,
  totalOtherNetRp: 2_000_000,
  totalUpgradeCost: 0,
  grossProfit: 60_000_000,
  zakatAmount: 1_500_000,
  netProfit: 58_500_000,
  ownerSharePct: 50,
  ownerShare: 29_250_000,
  employeePool: 29_250_000,
  totalMatoPoints: 16,
  valuePerMato: 1_828_125,
  employees: [],
};

const ROUND: RoundSummary = {
  daysInRound: 33,
  startingCash: 15_000_000,
  endingCash: 21_400_000,
  totalSalesRevenue: 39_000_000,
  totalIngredientCost: 25_000_000,
  totalFixedOpsCost: 7_260_000,
  cookedPortions: perDish([990, 660, 600, 825, 495]),
  soldPortions: perDish([960, 600, 450, 825, 300]),
  wastedPortions: perDish([30, 60, 150, 0, 195]),
  foodWastePortions: 435,
  crowdMultiplier: 1.1,
};

describe('settlement-view helpers (pure, display only)', () => {
  it('getStarRating counts the three criteria independently', () => {
    const all = getStarRating({ isGameOver: false, valuePerMato: 2_500_000, katoCorrect: 8, katoTotal: 10 });
    expect(all.stars).toBe(3);
    expect(all.criteria.map((c) => c.met)).toEqual([true, true, true]);

    const two = getStarRating({ isGameOver: false, valuePerMato: 1_800_000, katoCorrect: 8, katoTotal: 10 });
    expect(two.stars).toBe(2);
    expect(two.criteria[1].met).toBe(false);

    const none = getStarRating({ isGameOver: true, valuePerMato: 0, katoCorrect: 0, katoTotal: 0 });
    expect(none.stars).toBe(0);
  });

  it('getRankTitle maps stars to a rising Minang trader rank', () => {
    expect(getRankTitle(0)).toBe('Perantau Pemula');
    expect(getRankTitle(1)).toBe('Pedagang Kaki Lima');
    expect(getRankTitle(2)).toBe('Juragan Lapau');
    expect(getRankTitle(3)).toBe('Saudagar Gadang');
  });

  it('getProfitSlices splits gross profit into zakat, pemodal, and pengelola that add up', () => {
    const slices = getProfitSlices(SETTLEMENT);
    expect(slices.map((s) => s.key)).toEqual(['zakat', 'pemodal', 'pengelola']);
    expect(slices.reduce((sum, s) => sum + s.amount, 0)).toBe(SETTLEMENT.grossProfit);
    expect(Math.round(slices.reduce((sum, s) => sum + s.pct, 0))).toBe(100);
    expect(getProfitSlices({ ...SETTLEMENT, grossProfit: -5_000_000 })).toEqual([]);
  });

  it('getRoundReport derives profit, sell-through, and the most-wasted dish from the summary', () => {
    const report = getRoundReport(ROUND);
    expect(report.profit).toBe(6_400_000);
    expect(report.sellThroughPct).toBe(88);
    expect(report.mostWasted).toBe('kakap');
    expect(report.dishes.find((d) => d.id === 'ayam_pop')?.sellPct).toBe(100);
  });

  it('easeOutCubic goes from 0 to 1', () => {
    expect(easeOutCubic(0)).toBe(0);
    expect(easeOutCubic(1)).toBe(1);
    expect(easeOutCubic(0.5)).toBeGreaterThan(0.5);
  });
});

describe('SettlementHero', () => {
  it('shows stars, rank title, criteria, final values, and the profit plate', () => {
    render(
      <SettlementHero
        isGameOver={false}
        settlement={{ ...SETTLEMENT, valuePerMato: 2_400_000 }}
        katoCorrectCount={7}
        katoTotalCount={10}
      />,
    );
    const hero = screen.getByTestId('settlement-hero');
    expect(hero.getAttribute('data-stars')).toBe('3');
    expect(within(hero).getByText('Saudagar Gadang')).toBeTruthy();
    expect(within(hero).getAllByTestId('star-filled')).toHaveLength(3);
    expect(hero.textContent).toContain('Rp 58.500.000');
    expect(hero.textContent).toContain('Rp 2.400.000');
    expect(within(hero).getAllByTestId(/^plate-slice-/)).toHaveLength(3);
  });

  it('shows zero stars and no plate when the kongsi bubar with a loss', () => {
    render(
      <SettlementHero
        isGameOver
        settlement={{ ...SETTLEMENT, grossProfit: -2_000_000, netProfit: -2_000_000, valuePerMato: 0 }}
        katoCorrectCount={0}
        katoTotalCount={0}
      />,
    );
    const hero = screen.getByTestId('settlement-hero');
    expect(hero.getAttribute('data-stars')).toBe('0');
    expect(within(hero).queryAllByTestId('star-filled')).toHaveLength(0);
    expect(within(hero).queryAllByTestId(/^plate-slice-/)).toHaveLength(0);
    expect(within(hero).getByText('Perantau Pemula')).toBeTruthy();
  });
});

describe('RoundReport', () => {
  it('shows the round profit, sell-through bars per dish, and the most-wasted warning', () => {
    render(<RoundReport round={1} summary={ROUND} />);
    const card = screen.getByTestId('round-report');
    expect(card.textContent).toContain('Rp 6.400.000');
    expect(card.textContent).toContain('88%');
    expect(within(card).getAllByTestId(/^round-dish-/)).toHaveLength(5);
    expect(within(card).getByTestId('round-dish-ayam_pop').getAttribute('data-sell')).toBe('100');
    expect(card.textContent).toMatch(/Gulai Kepala Kakap/);
  });

  it('renders nothing without a summary', () => {
    const { container } = render(<RoundReport round={1} summary={null} />);
    expect(container.textContent).toBe('');
  });
});
