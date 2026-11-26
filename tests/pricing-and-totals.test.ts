import { describe, expect, it } from 'bun:test';
import {
  calculateOrderTotals,
  computeCappedLoyaltyRedemption,
  computePnlSummary,
  formatRs,
  getRangeCutoffMs,
} from '../src/lib/pricing';

describe('Pricing, Tax, Discount, Loyalty, and P&L Math', () => {
  it('computes exact integer PKR totals with tax and service charge', () => {
    const totals = calculateOrderTotals(
      [
        { price: 1450, qty: 2 },
        { price: 320, qty: 1 },
      ],
      16,
      5,
      0
    );
    // subtotal = 2900 + 320 = 3220
    // tax = Math.round(3220 * 0.16) = Math.round(515.2) = 515
    // serviceCharge = Math.round(3220 * 0.05) = Math.round(161) = 161
    // total = 3220 + 515 + 161 = 3896
    expect(totals.subtotal).toBe(3220);
    expect(totals.tax).toBe(515);
    expect(totals.serviceCharge).toBe(161);
    expect(totals.discount).toBe(0);
    expect(totals.total).toBe(3896);
    expect(totals.total).toBe(
      totals.subtotal + totals.tax + totals.serviceCharge - totals.discount
    );
  });

  it('clamps discount strictly to gross total and never produces negative totals', () => {
    const totals = calculateOrderTotals([{ price: 500, qty: 1 }], 16, 0, 99999);
    // gross = 500 + 80 = 580
    expect(totals.discount).toBe(580);
    expect(totals.total).toBe(0);
  });

  it('clamps negative item price, negative qty, negative tax, and negative discount to zero', () => {
    const totals = calculateOrderTotals(
      [{ price: -250, qty: -2 }],
      -10,
      -5,
      -100
    );
    expect(totals.subtotal).toBe(0);
    expect(totals.tax).toBe(0);
    expect(totals.serviceCharge).toBe(0);
    expect(totals.discount).toBe(0);
    expect(totals.total).toBe(0);
  });

  it('formats PKR currency safely for finite and non-finite inputs', () => {
    expect(formatRs(1250)).toContain('Rs');
    expect(formatRs(1250)).toContain('1,250');
    expect(formatRs(Number.NaN)).toBe('Rs 0');
  });

  it('filters refunds, purchases, and expenses by the selected report date range cutoff', () => {
    const now = new Date('2026-11-25T14:00:00').getTime();
    const todayCutoff = getRangeCutoffMs('today', now);
    const yesterdayMs = now - 36 * 3600 * 1000;

    const todayPnl = computePnlSummary({
      grossSales: 5000,
      cutoffMs: todayCutoff,
      refunds: [
        { amount: 500, createdAtMs: now - 1000 },
        { amount: 1200, createdAtMs: yesterdayMs },
      ],
      purchases: [
        { totalCost: 1000, createdAtMs: now - 2000 },
        { totalCost: 3000, createdAtMs: yesterdayMs },
      ],
      expenses: [
        { amount: 800, dateKey: '2026-11-25', createdAtMs: now - 3000 },
        { amount: 2500, dateKey: '2026-11-20', createdAtMs: yesterdayMs },
      ],
    });

    expect(todayPnl.totalRefunds).toBe(500);
    expect(todayPnl.totalPurchases).toBe(1000);
    expect(todayPnl.totalOpExpenses).toBe(800);
    expect(todayPnl.netProfit).toBe(2700);

    const allTimePnl = computePnlSummary({
      grossSales: 5000,
      cutoffMs: getRangeCutoffMs('all', now),
      refunds: [
        { amount: 500, createdAtMs: now - 1000 },
        { amount: 1200, createdAtMs: yesterdayMs },
      ],
      purchases: [
        { totalCost: 1000, createdAtMs: now - 2000 },
        { totalCost: 3000, createdAtMs: yesterdayMs },
      ],
      expenses: [
        { amount: 800, dateKey: '2026-11-25', createdAtMs: now - 3000 },
        { amount: 2500, dateKey: '2026-11-20', createdAtMs: yesterdayMs },
      ],
    });
    expect(allTimePnl.totalRefunds).toBe(1700);
    expect(allTimePnl.totalPurchases).toBe(4000);
    expect(allTimePnl.totalOpExpenses).toBe(3300);
    expect(allTimePnl.netProfit).toBe(-4000);
  });

  it('caps loyalty point redemption to bill total and allocates discounts across multiple orders', () => {
    const res = computeCappedLoyaltyRedemption({
      availablePoints: 500,
      requestedPoints: 400, // 400 * 5 = Rs 2000, should cap to Math.floor(650 / 5) = 130 pts (Rs 650)
      billOrders: [
        { id: 'ord_1', subtotal: 300, tax: 0, serviceCharge: 0, discount: 0, total: 300 },
        { id: 'ord_2', subtotal: 350, tax: 0, serviceCharge: 0, discount: 0, total: 350 },
      ],
      pointValueRs: 5,
    });

    expect(res.redeemedPoints).toBe(130);
    expect(res.discountRs).toBe(650);
    expect(res.allocations).toEqual([
      { orderId: 'ord_1', addedDiscountRs: 300, nextDiscountRs: 300, nextTotalRs: 0 },
      { orderId: 'ord_2', addedDiscountRs: 350, nextDiscountRs: 350, nextTotalRs: 0 },
    ]);
  });
});

