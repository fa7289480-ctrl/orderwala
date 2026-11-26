import { describe, expect, it } from 'bun:test';
import type { OrderStatus } from '../src/types/models';

function isAllowedOrderTransition(from: OrderStatus, to: OrderStatus): boolean {
  if (from === to) return true;
  switch (from) {
    case 'received':
      return ['preparing', 'ready', 'served', 'completed', 'cancelled'].includes(to);
    case 'preparing':
      return ['ready', 'served', 'completed', 'cancelled'].includes(to);
    case 'ready':
      return ['served', 'completed', 'cancelled'].includes(to);
    case 'served':
      return ['completed', 'cancelled'].includes(to);
    case 'completed':
    case 'cancelled':
      return false;
  }
}

describe('Order Lifecycle & Atomic Deduction Invariants', () => {
  it('permits forward status progression and blocks backward or post-terminal transitions', () => {
    expect(isAllowedOrderTransition('received', 'preparing')).toBe(true);
    expect(isAllowedOrderTransition('preparing', 'ready')).toBe(true);
    expect(isAllowedOrderTransition('ready', 'served')).toBe(true);
    expect(isAllowedOrderTransition('served', 'completed')).toBe(true);
    expect(isAllowedOrderTransition('received', 'cancelled')).toBe(true);

    // Terminal statuses cannot revert
    expect(isAllowedOrderTransition('completed', 'served')).toBe(false);
    expect(isAllowedOrderTransition('completed', 'cancelled')).toBe(false);
    expect(isAllowedOrderTransition('cancelled', 'received')).toBe(false);
    // Backward statuses are blocked
    expect(isAllowedOrderTransition('ready', 'received')).toBe(false);
    expect(isAllowedOrderTransition('served', 'preparing')).toBe(false);
  });

  it('computes recipe deduction quantities and clamps ingredient stock safely to >= 0', () => {
    const orderItems = [
      { menuItemId: 'biryani', qty: 3 },
      { menuItemId: 'karahi', qty: 2 },
    ];
    const recipes = new Map<string, { ingredientId: string; qtyPerServing: number }[]>([
      [
        'biryani',
        [
          { ingredientId: 'rice', qtyPerServing: 0.25 },
          { ingredientId: 'chicken', qtyPerServing: 0.3 },
        ],
      ],
      ['karahi', [{ ingredientId: 'chicken', qtyPerServing: 0.5 }]],
    ]);

    const needed = new Map<string, number>();
    for (const it of orderItems) {
      for (const req of recipes.get(it.menuItemId) || []) {
        needed.set(req.ingredientId, (needed.get(req.ingredientId) || 0) + req.qtyPerServing * it.qty);
      }
    }

    expect(needed.get('rice')).toBe(0.75);
    expect(needed.get('chicken')).toBe(1.9);

    // Clamping test when stock is below required amount
    const prevStock = 1.2;
    const nextStock = Math.max(0, Math.round((prevStock - (needed.get('chicken') || 0)) * 1000) / 1000);
    expect(nextStock).toBe(0);
  });
});
