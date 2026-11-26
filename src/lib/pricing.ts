import type { OrderItem } from '../types/models';

export interface CalculatedTotals {
  subtotal: number;
  tax: number;
  serviceCharge: number;
  discount: number;
  total: number;
}

/**
 * Computes order totals strictly in integer Pakistani Rupees (Rs).
 * Shared between customer checkout, waiter billing, and order verification.
 */
export function calculateOrderTotals(
  items: Pick<OrderItem, 'price' | 'qty'>[],
  taxRatePercent: number,
  serviceChargePercent: number = 0,
  discountRupees: number = 0
): CalculatedTotals {
  const subtotal = items.reduce(
    (sum, item) => sum + Math.max(0, Math.round(item.price)) * Math.max(0, Math.round(item.qty)),
    0
  );
  const tax = Math.round((subtotal * Math.max(0, taxRatePercent)) / 100);
  const serviceCharge = Math.round((subtotal * Math.max(0, serviceChargePercent)) / 100);
  const gross = subtotal + tax + serviceCharge;
  const discount = Math.min(Math.max(0, Math.round(discountRupees)), gross);
  const total = Math.max(0, gross - discount);

  return { subtotal, tax, serviceCharge, discount, total };
}

export function formatRs(amount: number): string {
  const safe = Math.round(Number.isFinite(amount) ? amount : 0);
  return `Rs ${safe.toLocaleString('en-PK')}`;
}

export type ReportRange = 'today' | '7d' | '30d' | 'all';

export function getRangeCutoffMs(range: ReportRange, nowMs: number = Date.now()): number {
  if (range === 'today') {
    const d = new Date(nowMs);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }
  if (range === '7d') return nowMs - 7 * 86400000;
  if (range === '30d') return nowMs - 30 * 86400000;
  return 0;
}

export function parseDateKeyMs(dateKey?: string): number | null {
  if (!dateKey || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return null;
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, m - 1, d).getTime();
}

export interface PnlSummary {
  grossSales: number;
  totalRefunds: number;
  totalPurchases: number;
  totalOpExpenses: number;
  netProfit: number;
}

export function computePnlSummary(params: {
  grossSales: number;
  cutoffMs: number;
  refunds: { amount: number; createdAtMs: number }[];
  purchases: { totalCost: number; createdAtMs: number }[];
  expenses: { amount: number; dateKey?: string; createdAtMs: number }[];
}): PnlSummary {
  const { grossSales, cutoffMs, refunds, purchases, expenses } = params;
  const totalRefunds = refunds
    .filter((r) => cutoffMs === 0 || r.createdAtMs >= cutoffMs)
    .reduce((s, r) => s + Math.max(0, r.amount), 0);
  const totalPurchases = purchases
    .filter((p) => cutoffMs === 0 || p.createdAtMs >= cutoffMs)
    .reduce((s, p) => s + Math.max(0, p.totalCost), 0);
  const totalOpExpenses = expenses
    .filter((ex) => {
      if (cutoffMs === 0) return true;
      const keyMs = parseDateKeyMs(ex.dateKey);
      const effectiveMs = keyMs !== null ? Math.max(keyMs, ex.createdAtMs) : ex.createdAtMs;
      return effectiveMs >= cutoffMs;
    })
    .reduce((s, ex) => s + Math.max(0, ex.amount), 0);
  const netProfit = grossSales - totalRefunds - totalPurchases - totalOpExpenses;
  return { grossSales, totalRefunds, totalPurchases, totalOpExpenses, netProfit };
}

export interface LoyaltyAllocation {
  orderId: string;
  addedDiscountRs: number;
  nextDiscountRs: number;
  nextTotalRs: number;
}

export function computeCappedLoyaltyRedemption(params: {
  availablePoints: number;
  requestedPoints: number;
  billOrders: {
    id: string;
    subtotal: number;
    tax: number;
    serviceCharge: number;
    discount: number;
    total: number;
  }[];
  pointValueRs?: number;
}): {
  redeemedPoints: number;
  discountRs: number;
  allocations: LoyaltyAllocation[];
} {
  const pointValueRs = Math.max(1, params.pointValueRs ?? 5);
  const billTotal = params.billOrders.reduce((s, o) => s + Math.max(0, o.total), 0);
  const maxPointsForBill = Math.floor(billTotal / pointValueRs);
  const requested = Math.max(0, Math.round(Number.isFinite(params.requestedPoints) ? params.requestedPoints : 0));
  const redeemedPoints = Math.min(Math.max(0, Math.floor(params.availablePoints)), requested, maxPointsForBill);
  const discountRs = redeemedPoints * pointValueRs;

  let remaining = discountRs;
  const allocations: LoyaltyAllocation[] = [];
  for (const ord of params.billOrders) {
    if (remaining <= 0) break;
    const gross = ord.subtotal + ord.tax + ord.serviceCharge;
    const room = Math.max(0, gross - ord.discount);
    if (room <= 0) continue;
    const add = Math.min(room, remaining);
    allocations.push({
      orderId: ord.id,
      addedDiscountRs: add,
      nextDiscountRs: ord.discount + add,
      nextTotalRs: Math.max(0, gross - (ord.discount + add)),
    });
    remaining -= add;
  }

  return { redeemedPoints, discountRs, allocations };
}

