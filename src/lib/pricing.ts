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
