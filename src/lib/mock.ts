export const PLATFORM_NAME = 'OrderWala';

export const DEMO_RESTAURANT_ID = 'rest_gulberg_lahore';

const DEMO_RESTAURANT_NAME = 'Desi Dastarkhwan';

export const restaurant = {
  name: DEMO_RESTAURANT_NAME,
  slug: 'desi-dastarkhwan',
  tagline: 'Authentic Pakistani Taste',
  receiptFooter: `Shukriya! Thank you for dining at ${DEMO_RESTAURANT_NAME}.`,
  demoDomain: 'orderwala.pk',
} as const;

export const STORAGE_KEYS = {
  theme: 'orderwala-theme',
  lang: 'orderwala-lang',
  session: (slug: string, tableLabel: string) => `orderwala-session-${slug}-${tableLabel}`,
  cart: (slug: string, tableLabel: string) => `orderwala-cart-${slug}-${tableLabel}`,
  lastOrder: (restaurantId: string, sessionId: string) =>
    `orderwala-last-order-${restaurantId}-${sessionId}`,
} as const;
