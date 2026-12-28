export const MAX_ORDER_LINE_ITEMS = 9;

export function assertOrderLineItemLimit(items: readonly unknown[]): void {
  if (items.length > MAX_ORDER_LINE_ITEMS) {
    throw new Error(`An order can contain at most ${MAX_ORDER_LINE_ITEMS} different line items.`);
  }
}
