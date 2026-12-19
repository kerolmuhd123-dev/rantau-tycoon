/**
 * Kalkulator Tutup Buku Hari ke-100 — Sistem Mato (100% deterministik).
 *
 * Rumus persis `docs/SPEC.md` §5.4. Panjar adalah uang muka hak bagi hasil,
 * sehingga TIDAK mengurangi `grossProfit` maupun Zakat 2,5%; panjar hanya
 * dipotong dari `netTakeHome` karyawan yang bersangkutan.
 */
import { DEFAULT_OWNER_SHARE_PCT, ZAKAT_RATE } from './constants';
import type { EmployeeState, MatoEmployeeShare, MatoSettlement } from './types';

export interface MatoSettlementInput {
  totalSalesRevenue: number;
  totalIngredientCost: number;
  totalFixedOpsCost: number;
  /** Tip dialog + `event.cashDelta` (tanpa panjar). */
  totalOtherNetRp: number;
  employees: EmployeeState[];
  /** [Eksperimen Toko] Biaya Investasi Usaha (belanja perabot), mengurangi grossProfit. */
  totalUpgradeCost?: number;
  /** Persentase bagian Pemodal (default 50; simulasi 55). */
  ownerSharePct?: number;
}

const clampPct = (pct: number): number =>
  Number.isFinite(pct) ? Math.min(100, Math.max(0, pct)) : DEFAULT_OWNER_SHARE_PCT;

export function calculateMatoSettlement(input: MatoSettlementInput): MatoSettlement {
  const {
    totalSalesRevenue,
    totalIngredientCost,
    totalFixedOpsCost,
    totalOtherNetRp,
    employees,
  } = input;
  const ownerSharePct = clampPct(input.ownerSharePct ?? DEFAULT_OWNER_SHARE_PCT);

  const totalUpgradeCost = Math.max(0, Math.round(input.totalUpgradeCost ?? 0));
  const grossProfit =
    totalSalesRevenue - totalIngredientCost - totalFixedOpsCost + totalOtherNetRp - totalUpgradeCost;
  const zakatAmount = grossProfit > 0 ? Math.round(grossProfit * ZAKAT_RATE) : 0;
  const netProfit = grossProfit - zakatAmount;
  const ownerShare = netProfit > 0 ? Math.round(netProfit * (ownerSharePct / 100)) : 0;
  const employeePool = netProfit > 0 ? netProfit - ownerShare : 0;
  const totalMatoPoints = employees.reduce((sum, e) => sum + e.mato, 0);
  const valuePerMato = totalMatoPoints > 0 ? Math.floor(employeePool / totalMatoPoints) : 0;

  const shares: MatoEmployeeShare[] = employees.map((emp) => {
    const totalPanjar = emp.panjarHistory.reduce((sum, p) => sum + p.amount, 0);
    const grossEntitlement = Math.round(emp.mato * valuePerMato);
    const netTakeHome = grossEntitlement - totalPanjar;
    return {
      id: emp.id,
      name: emp.name,
      role: emp.role,
      mato: emp.mato,
      panjarHistory: emp.panjarHistory.map((p) => ({ ...p })),
      totalPanjar,
      grossEntitlement,
      netTakeHome,
      hasRemainingPanjarDebt: netTakeHome < 0,
    };
  });

  return {
    totalSalesRevenue,
    totalIngredientCost,
    totalFixedOpsCost,
    totalOtherNetRp,
    totalUpgradeCost,
    grossProfit,
    zakatAmount,
    netProfit,
    ownerSharePct,
    ownerShare,
    employeePool,
    totalMatoPoints,
    valuePerMato,
    employees: shares,
  };
}
