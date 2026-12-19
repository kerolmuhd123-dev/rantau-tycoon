import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MorningModal, type MorningModalProps } from '@/components/phases/MorningModal';
import {
  getCapitalMeter,
  getCrowdLevel,
  getMarginBadge,
  getPlateLevel,
  getPriceTrend,
  PLATE_STACK_MAX,
} from '@/components/phases/morning/morning-view';
import { calculateDishHpp, validateDailyPlan } from '@/lib/game-engine';
import { DISH_IDS, MAX_PORTIONS_PER_DISH } from '@/lib/constants';
import type { DishId, IngredientPriceMap } from '@/lib/types';

vi.mock('next/image', () => ({
  default: (props: React.ImgHTMLAttributes<HTMLImageElement> & { unoptimized?: boolean }) => {
    const { unoptimized, alt, ...rest } = props;
    void unoptimized;
    // eslint-disable-next-line @next/next/no-img-element
    return <img alt={alt ?? ''} {...rest} />;
  },
}));

const PRICES: IngredientPriceMap = { cabai: 72_000, daging: 140_000, kelapa: 11_000, ayam_ikan: 42_000 };
const PREVIOUS: IngredientPriceMap = { cabai: 60_000, daging: 140_000, kelapa: 12_000, ayam_ikan: 42_000 };

function portionsOf(value: number): Record<DishId, number> {
  return Object.fromEntries(DISH_IDS.map((id) => [id, value])) as Record<DishId, number>;
}

function renderModal(overrides: Partial<MorningModalProps> = {}) {
  const props: MorningModalProps = {
    open: true,
    round: 1,
    totalRounds: 3,
    day: 0,
    daysInRound: 33,
    mode: 'demo',
    cash: 15_000_000,
    marketPrices: PRICES,
    previousPrices: PREVIOUS,
    crowdMultiplier: 1.14,
    initialPortions: portionsOf(20),
    calculateDishHpp,
    validateDailyPlan: (p, prices, cash) => validateDailyPlan(p, prices, cash),
    onSubmit: vi.fn(),
    ...overrides,
  };
  render(<MorningModal {...props} />);
  return props;
}

afterEach(() => cleanup());

describe('morning-view helpers (pure)', () => {
  it('getPriceTrend: up / down / stable with rounded percent and sharp-rise flag at >= 15%', () => {
    expect(getPriceTrend(72_000, 60_000)).toEqual({ direction: 'up', pct: 20, sharp: true });
    expect(getPriceTrend(66_000, 60_000)).toEqual({ direction: 'up', pct: 10, sharp: false });
    expect(getPriceTrend(11_000, 12_000)).toEqual({ direction: 'down', pct: -8, sharp: false });
    expect(getPriceTrend(42_000, 42_000)).toEqual({ direction: 'stable', pct: 0, sharp: false });
  });

  it('getCrowdLevel maps the demand multiplier to 1..5 crowd icons with a short label', () => {
    expect(getCrowdLevel(0.7)).toMatchObject({ icons: 1, label: 'Sepi' });
    expect(getCrowdLevel(0.9)).toMatchObject({ icons: 2 });
    expect(getCrowdLevel(1.0)).toMatchObject({ icons: 3, label: 'Normal' });
    expect(getCrowdLevel(1.14)).toMatchObject({ icons: 4, label: 'Ramai!' });
    expect(getCrowdLevel(1.3)).toMatchObject({ icons: 5 });
  });

  it('getCapitalMeter: green < 60%, yellow 60–90%, red > 90% or over cash', () => {
    expect(getCapitalMeter(5_000_000, 10_000_000)).toMatchObject({ pct: 50, tone: 'green' });
    expect(getCapitalMeter(6_000_000, 10_000_000)).toMatchObject({ pct: 60, tone: 'yellow' });
    expect(getCapitalMeter(9_000_000, 10_000_000)).toMatchObject({ pct: 90, tone: 'yellow' });
    expect(getCapitalMeter(9_100_000, 10_000_000)).toMatchObject({ pct: 91, tone: 'red' });
    expect(getCapitalMeter(12_000_000, 10_000_000)).toMatchObject({ pct: 100, tone: 'red', over: true });
    expect(getCapitalMeter(100, 0)).toMatchObject({ tone: 'red', over: true });
  });

  it('getPlateLevel scales portions to 0..PLATE_STACK_MAX plates', () => {
    expect(getPlateLevel(0, 150)).toBe(0);
    expect(getPlateLevel(1, 150)).toBe(1);
    expect(getPlateLevel(34, 150)).toBe(4);
    expect(getPlateLevel(75, 150)).toBe(6);
    expect(getPlateLevel(20, 150)).toBeLessThan(getPlateLevel(40, 150));
    expect(getPlateLevel(150, 150)).toBe(PLATE_STACK_MAX);
    expect(getPlateLevel(999, 150)).toBe(PLATE_STACK_MAX);
  });

  it('getMarginBadge keeps the existing margin thresholds (40% / 25%)', () => {
    expect(getMarginBadge(45).tone).toBe('good');
    expect(getMarginBadge(40).tone).toBe('good');
    expect(getMarginBadge(30).tone).toBe('mid');
    expect(getMarginBadge(10)).toMatchObject({ tone: 'low', label: 'Untung tipis' });
  });
});

describe('MorningModal — Pasar Pagi', () => {
  it('keeps the title and shows 4 market stalls with trend direction', () => {
    renderModal();
    expect(screen.getByText(/Pasar Pagi & Takar Masak Harian/i)).toBeTruthy();
    const stalls = screen.getAllByTestId(/^market-stall-/);
    expect(stalls).toHaveLength(4);
    expect(screen.getByTestId('market-stall-cabai').getAttribute('data-trend')).toBe('up');
    expect(screen.getByTestId('market-stall-cabai').getAttribute('data-sharp')).toBe('true');
    expect(screen.getByTestId('market-stall-kelapa').getAttribute('data-trend')).toBe('down');
    expect(screen.getByTestId('market-stall-daging').getAttribute('data-trend')).toBe('stable');
  });

  it('crowd forecast shows the matching number of crowd icons', () => {
    renderModal({ crowdMultiplier: 1.14 });
    const forecast = screen.getByTestId('crowd-forecast');
    expect(forecast.getAttribute('data-icons')).toBe('4');
    expect(within(forecast).getAllByTestId('crowd-person')).toHaveLength(4);
    expect(within(forecast).getByText('Ramai!')).toBeTruthy();
  });

  it('+ / − change portions within 0..portion cap (including Dapur bonus) and move the plate stack', () => {
    renderModal({ initialPortions: portionsOf(5), maxPortionsPerDish: MAX_PORTIONS_PER_DISH + 25 });
    const count = screen.getByTestId('portion-count-rendang');
    const plates = screen.getByTestId('plate-stack-rendang');
    expect(count.textContent).toContain('5');
    const before = Number(plates.getAttribute('data-level'));

    fireEvent.click(screen.getByRole('button', { name: /Tambah 5 porsi Rendang Daging/i }));
    expect(count.textContent).toContain('10');
    expect(Number(plates.getAttribute('data-level'))).toBeGreaterThanOrEqual(before);

    fireEvent.click(screen.getByRole('button', { name: /Kurangi 5 porsi Rendang Daging/i }));
    fireEvent.click(screen.getByRole('button', { name: /Kurangi 5 porsi Rendang Daging/i }));
    expect(count.textContent).toContain('0');
    expect(plates.getAttribute('data-level')).toBe('0');
    expect(
      (screen.getByRole('button', { name: /Kurangi 5 porsi Rendang Daging/i }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it('rapid consecutive taps on + each add 5 portions', () => {
    renderModal({ initialPortions: portionsOf(10) });
    const plus = screen.getByRole('button', { name: /Tambah 5 porsi Rendang Daging/i });
    // Klik native beruntun dalam satu batch (tanpa render di antaranya), seperti tekan-tahan.
    act(() => {
      for (let i = 0; i < 4; i += 1) plus.click();
    });
    expect(screen.getByTestId('portion-count-rendang').textContent).toContain('30');
  });

  it('cannot exceed the portion cap including the Dapur bonus', () => {
    const cap = MAX_PORTIONS_PER_DISH + 25;
    renderModal({ initialPortions: portionsOf(cap - 3), maxPortionsPerDish: cap });
    fireEvent.click(screen.getByRole('button', { name: /Tambah 5 porsi Rendang Daging/i }));
    expect(screen.getByTestId('portion-count-rendang').textContent).toContain(String(cap));
    expect(screen.getByTestId('plate-stack-rendang').getAttribute('data-level')).toBe(String(PLATE_STACK_MAX));
  });

  it('the ⓘ detail shows the same HPP and margin as calculateDishHpp', () => {
    renderModal();
    const { hpp, marginPct } = calculateDishHpp('rendang', PRICES);
    const toggle = screen.getByRole('button', { name: /Rincian Rendang Daging/i });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    const detail = screen.getByTestId('dish-detail-rendang');
    const hppText = new Intl.NumberFormat('id-ID').format(hpp);
    expect(detail.textContent).toContain(hppText);
    expect(detail.textContent).toContain(`${marginPct}%`);
  });

  it('capital meter is green for a light plan and red with the validation reason when over cash', () => {
    renderModal({ initialPortions: portionsOf(5) });
    expect(screen.getByTestId('capital-meter').getAttribute('data-tone')).toBe('green');
    cleanup();

    renderModal({ cash: 500_000, initialPortions: portionsOf(20) });
    const meter = screen.getByTestId('capital-meter');
    expect(meter.getAttribute('data-tone')).toBe('red');
    expect((screen.getByRole('button', { name: /Buka Lapau!/i }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByRole('alert').textContent).toMatch(/melebihi kas/i);
  });

  it('"Terapkan Saran Porsi" still applies suggested portions and "Buka Lapau!" submits them', () => {
    const props = renderModal({ initialPortions: portionsOf(5) });
    fireEvent.click(screen.getByRole('button', { name: /Terapkan Saran Porsi/i }));
    expect(screen.getByTestId('portion-count-rendang').textContent).not.toContain(' 5');
    fireEvent.click(screen.getByRole('button', { name: /Buka Lapau!/i }));
    expect(props.onSubmit).toHaveBeenCalledTimes(1);
    const submitted = (props.onSubmit as ReturnType<typeof vi.fn>).mock.calls[0][0] as Record<DishId, number>;
    expect(submitted.rendang).toBeGreaterThan(5);
  });

  it('shows low/high reputation traffic hints when reputation crosses thresholds', () => {
    renderModal({ reputation: 25 });
    expect(screen.getByTestId('morning-reputation-hint').textContent).toMatch(/Reputasi rendah/i);
    cleanup();

    renderModal({ reputation: 82 });
    expect(screen.getByTestId('morning-reputation-hint').textContent).toMatch(/Reputasi harum/i);
    cleanup();

    renderModal({ reputation: 50 });
    expect(screen.queryByTestId('morning-reputation-hint')).toBeNull();
  });
});
