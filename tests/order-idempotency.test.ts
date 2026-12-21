import { describe, expect, it } from 'bun:test';
import { normalizeOrderIdempotencyKey } from '../src/lib/orderIdempotency';

describe('Order idempotency keys', () => {
  it('trims and preserves safe keys for stable order document IDs', () => {
    expect(normalizeOrderIdempotencyKey('  123e4567-e89b-12d3-a456-426614174000  ')).toBe(
      '123e4567-e89b-12d3-a456-426614174000'
    );
  });

  it('rejects keys that cannot safely be used as Firestore document IDs', () => {
    let errorMessage: string | null = null;
    try {
      normalizeOrderIdempotencyKey('bad/key');
    } catch (error) {
      if (error instanceof Error) errorMessage = error.message;
    }
    expect(errorMessage).toBe('Invalid order submission key.');
  });
});
