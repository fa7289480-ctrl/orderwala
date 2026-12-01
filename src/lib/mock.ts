export const PLATFORM_NAME = 'OrderWala';

export const STORAGE_KEYS = {
  theme: 'orderwala-theme',
  lang: 'orderwala-lang',
  session: (slug: string, tableLabel: string) => `orderwala-session-${slug}-${tableLabel}`,
  cart: (slug: string, tableLabel: string) => `orderwala-cart-${slug}-${tableLabel}`,
  lastOrder: (restaurantId: string, sessionId: string) =>
    `orderwala-last-order-${restaurantId}-${sessionId}`,
} as const;
