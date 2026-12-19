import { describe, it, expect } from 'vitest';
import { calculateMatoSettlement } from '@/lib/mato-calc';
import { INITIAL_EMPLOYEES } from '@/lib/constants';
import type { EmployeeState } from '@/lib/types';

const freshEmployees = (): EmployeeState[] => structuredClone(INITIAL_EMPLOYEES);

/** Komponen P&L yang menghasilkan grossProfit = 61_538_462 (contoh API_CONTRACT). */
const profitableTotals = {
  totalSalesRevenue: 100_000_000,
  totalIngredientCost: 30_000_000,
  totalFixedOpsCost: 22_000_000,
  totalOtherNetRp: 13_538_462,
};

describe('calculateMatoSettlement', () => {
  it('test_profitable_cycle_50_50', () => {
    const employees = freshEmployees();
    employees[2].panjarHistory.push({ round: 1, day: 33, amount: 500_000, reason: 'Kuliah adik' });

    const s = calculateMatoSettlement({ ...profitableTotals, employees });

    expect(s.grossProfit).toBe(61_538_462);
    expect(s.zakatAmount).toBe(1_538_462);
    expect(s.netProfit).toBe(60_000_000);
    expect(s.ownerSharePct).toBe(50);
    expect(s.ownerShare).toBe(30_000_000);
    expect(s.employeePool).toBe(30_000_000);
    expect(s.totalMatoPoints).toBe(16);
    expect(s.valuePerMato).toBe(1_875_000);

    const rian = s.employees.find((e) => e.id === 'rian')!;
    expect(rian.grossEntitlement).toBe(5_625_000);
    expect(rian.totalPanjar).toBe(500_000);
    expect(rian.netTakeHome).toBe(5_125_000);
    expect(rian.hasRemainingPanjarDebt).toBe(false);

    const beni = s.employees.find((e) => e.id === 'beni')!;
    expect(beni.grossEntitlement).toBe(11_250_000);
    expect(beni.netTakeHome).toBe(11_250_000);

    // Panjar TIDAK mengurangi grossProfit maupun zakat.
    const withoutPanjar = calculateMatoSettlement({ ...profitableTotals, employees: freshEmployees() });
    expect(withoutPanjar.grossProfit).toBe(s.grossProfit);
    expect(withoutPanjar.zakatAmount).toBe(s.zakatAmount);
    expect(withoutPanjar.valuePerMato).toBe(s.valuePerMato);
  });

  it('test_simulation_55_45_split', () => {
    const s = calculateMatoSettlement({
      ...profitableTotals,
      employees: freshEmployees(),
      ownerSharePct: 55,
    });
    expect(s.ownerSharePct).toBe(55);
    expect(s.ownerShare).toBe(33_000_000);
    expect(s.employeePool).toBe(27_000_000);
    expect(s.ownerShare + s.employeePool).toBe(s.netProfit);
    expect(s.valuePerMato).toBe(1_687_500);
  });

  it('test_negative_gross_profit_clamps_zakat_and_mato_to_zero', () => {
    const s = calculateMatoSettlement({
      totalSalesRevenue: 10_000_000,
      totalIngredientCost: 12_000_000,
      totalFixedOpsCost: 3_000_000,
      totalOtherNetRp: 0,
      employees: freshEmployees(),
    });
    expect(s.grossProfit).toBe(-5_000_000);
    expect(s.zakatAmount).toBe(0);
    expect(s.netProfit).toBe(-5_000_000);
    expect(s.ownerShare).toBe(0);
    expect(s.employeePool).toBe(0);
    expect(s.valuePerMato).toBe(0);
    for (const e of s.employees) {
      expect(e.grossEntitlement).toBe(0);
      expect(e.netTakeHome).toBe(0);
    }
  });

  it('test_zero_gross_profit_pays_no_zakat_and_no_mato', () => {
    const s = calculateMatoSettlement({
      totalSalesRevenue: 5_000_000,
      totalIngredientCost: 3_000_000,
      totalFixedOpsCost: 2_000_000,
      totalOtherNetRp: 0,
      employees: freshEmployees(),
    });
    expect(s.grossProfit).toBe(0);
    expect(s.zakatAmount).toBe(0);
    expect(s.valuePerMato).toBe(0);
  });

  it('test_over_panjar_flags_remaining_debt', () => {
    // netProfit 1_000_000 → pool 500_000 → 1 karyawan bermato 1 → hak kotor 500_000.
    const employees: EmployeeState[] = [
      {
        id: 'rian',
        name: 'Ajo Rian',
        role: 'Palung',
        mato: 1,
        panjarHistory: [
          { round: 1, day: 10, amount: 400_000, reason: 'Ongkos pulang' },
          { round: 2, day: 20, amount: 500_000, reason: 'Kuliah adik' },
        ],
      },
    ];
    const s = calculateMatoSettlement({
      totalSalesRevenue: 1_025_641,
      totalIngredientCost: 0,
      totalFixedOpsCost: 0,
      totalOtherNetRp: 0,
      employees,
    });
    expect(s.netProfit).toBe(1_000_000);
    const rian = s.employees[0];
    expect(rian.grossEntitlement).toBe(500_000);
    expect(rian.totalPanjar).toBe(900_000);
    expect(rian.netTakeHome).toBe(-400_000);
    expect(rian.hasRemainingPanjarDebt).toBe(true);
  });

  it('never distributes more than the employee pool and keeps every number an integer', () => {
    const s = calculateMatoSettlement({
      totalSalesRevenue: 87_654_321,
      totalIngredientCost: 41_234_567,
      totalFixedOpsCost: 22_000_000,
      totalOtherNetRp: 1_234_567,
      employees: freshEmployees(),
      ownerSharePct: 55,
    });
    const distributed = s.employees.reduce((sum, e) => sum + e.grossEntitlement, 0);
    expect(distributed).toBeLessThanOrEqual(s.employeePool);
    for (const v of [s.grossProfit, s.zakatAmount, s.netProfit, s.ownerShare, s.employeePool, s.valuePerMato]) {
      expect(Number.isInteger(v)).toBe(true);
    }
  });

  it('does not mutate the input employees', () => {
    const employees = freshEmployees();
    const snapshot = structuredClone(employees);
    calculateMatoSettlement({ ...profitableTotals, employees });
    expect(employees).toEqual(snapshot);
  });
});
