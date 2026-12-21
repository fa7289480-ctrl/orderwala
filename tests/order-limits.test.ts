import { describe, expect, it } from 'bun:test';
import { assertOrderLineItemLimit, MAX_ORDER_LINE_ITEMS } from '../src/lib/orderLimits';

describe('Order line-item limit', () => {
  it('allows orders up to the Firestore-enforced line-item limit', () => {
    assertOrderLineItemLimit(Array(MAX_ORDER_LINE_ITEMS).fill({}));
  });

  it('rejects orders above the Firestore-enforced line-item limit before submission', () => {
    let errorMessage: string | null = null;
    try {
      assertOrderLineItemLimit(Array(MAX_ORDER_LINE_ITEMS + 1).fill({}));
    } catch (error) {
      if (error instanceof Error) errorMessage = error.message;
    }
    expect(errorMessage).toBe('An order can contain at most 9 different line items.');
  });
});
