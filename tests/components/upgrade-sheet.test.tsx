import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { UpgradeSheet, type UpgradeSheetProps } from '@/components/shop/UpgradeSheet';

function renderSheet(overrides: Partial<UpgradeSheetProps> = {}) {
  const props: UpgradeSheetProps = {
    open: true,
    upgradeId: 'etalase',
    ownedUpgrades: {},
    cash: 30_000_000,
    onBuy: vi.fn(),
    onClose: vi.fn(),
    ...overrides,
  };
  render(<UpgradeSheet {...props} />);
  return props;
}

const panel = () => screen.getByRole('dialog', { name: /Etalase Kaca Baru|Meja|Dapur|Lampu|Kipas|Lantai/ });
const buyButton = () => screen.getByRole('button', { name: /^Beli/ });

describe('UpgradeSheet', () => {
  afterEach(() => cleanup());

  it('renders nothing when closed or without an item', () => {
    renderSheet({ open: false });
    expect(screen.queryByRole('dialog')).toBeNull();
    cleanup();
    renderSheet({ upgradeId: null });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('shows only the selected item with level, next effect, price, and cash', () => {
    renderSheet({ ownedUpgrades: { etalase: 1 } });
    const p = panel();
    expect(p.textContent).toContain('Etalase Kaca Baru');
    expect(p.textContent).toContain('Lv 1/3');
    expect(p.textContent).toContain('Sisa lauk terbuang −30%');
    expect(p.textContent).toContain('Rp 6.000.000');
    expect(p.textContent).toContain('Rp 30.000.000');
    expect(p.textContent).not.toContain('Kipas Angin');
    expect(p.querySelectorAll('[data-level-dot="on"]').length).toBe(1);
  });

  it('calls onBuy with the item id', () => {
    const props = renderSheet();
    fireEvent.click(buyButton());
    expect(props.onBuy).toHaveBeenCalledWith('etalase');
  });

  it('disables Beli and shows the reason when cash is short', () => {
    renderSheet({ upgradeId: 'dapur', cash: 4_000_000 });
    expect((buyButton() as HTMLButtonElement).disabled).toBe(true);
    expect(panel().textContent).toMatch(/Kas tidak cukup/);
  });

  it('disables Beli when the capital reserve would be broken', () => {
    renderSheet({ upgradeId: 'dapur', cash: 6_000_000 });
    expect((buyButton() as HTMLButtonElement).disabled).toBe(true);
    expect(panel().textContent).toMatch(/cadangan modal/);
  });

  it('shows Maksimal and no Beli button at level 3', () => {
    renderSheet({ ownedUpgrades: { etalase: 3 } });
    expect(screen.queryByRole('button', { name: /^Beli/ })).toBeNull();
    expect(panel().textContent).toContain('Maksimal');
  });

  it('Tutup and Escape call onClose', () => {
    const props = renderSheet();
    fireEvent.click(screen.getByRole('button', { name: 'Tutup' }));
    expect(props.onClose).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(props.onClose).toHaveBeenCalledTimes(2);
  });

  it('allows switching visual level among unlocked levels while keeping unowned levels locked', () => {
    const onSelectVisual = vi.fn();
    renderSheet({
      ownedUpgrades: { etalase: 2 },
      displayedLevel: 2,
      onSelectVisual,
    });
    const asliBtn = screen.getByRole('button', { name: /^Asli$/i }) as HTMLButtonElement;
    const lv1Btn = screen.getByRole('button', { name: /^Lv 1$/i }) as HTMLButtonElement;
    const lv2Btn = screen.getByRole('button', { name: /^Lv 2$/i }) as HTMLButtonElement;
    const lv3Btn = screen.getByRole('button', { name: /^Lv 3$/i }) as HTMLButtonElement;

    expect(asliBtn.disabled).toBe(false);
    expect(lv1Btn.disabled).toBe(false);
    expect(lv2Btn.disabled).toBe(false);
    expect(lv3Btn.disabled).toBe(true);
    expect(lv2Btn.getAttribute('aria-pressed')).toBe('true');

    fireEvent.click(lv1Btn);
    expect(onSelectVisual).toHaveBeenCalledWith('etalase', 1);
    fireEvent.click(asliBtn);
    expect(onSelectVisual).toHaveBeenCalledWith('etalase', 0);
  });
});
