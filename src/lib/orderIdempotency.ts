export function normalizeOrderIdempotencyKey(value?: string): string | undefined {
  const key = value?.trim() || '';
  if (!key) return undefined;
  if (key.length > 120 || !/^[a-zA-Z0-9_-]+$/.test(key)) {
    throw new Error('Invalid order submission key.');
  }
  return key;
}
