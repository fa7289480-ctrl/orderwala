import type {
  BrandAd,
  BrandAdPlacement,
  Plan,
  PlanFeatureFlags,
  PlanFeatureKey,
  Restaurant,
} from '../types/models';

export const PLAN_FEATURE_KEYS: PlanFeatureKey[] = [
  'hasKitchenDisplay',
  'hasWaiterDashboard',
  'hasReports',
  'hasInventory',
  'hasDelivery',
  'hasReservations',
  'hasLoyalty',
  'showAds',
];

export interface FeatureMeta {
  key: PlanFeatureKey;
  label: string;
  description: string;
  category: 'module' | 'monetization';
}

export const FEATURE_META: FeatureMeta[] = [
  {
    key: 'hasKitchenDisplay',
    label: 'Kitchen Display (KDS)',
    description: 'Live kitchen ticket board and prep timer alerts.',
    category: 'module',
  },
  {
    key: 'hasWaiterDashboard',
    label: 'Waiter Station',
    description: 'Floor table map, call-waiter alerts, and table billing.',
    category: 'module',
  },
  {
    key: 'hasReports',
    label: 'Reports & P&L',
    description: 'Sales charts, profit & loss ledger, CSV exports, and audit log.',
    category: 'module',
  },
  {
    key: 'hasInventory',
    label: 'Inventory & Recipes',
    description: 'Raw ingredient stock, suppliers, purchases, and recipe auto-deduction.',
    category: 'module',
  },
  {
    key: 'hasDelivery',
    label: 'Delivery Dispatch',
    description: 'Rider roster, delivery order queue, and rider assignment.',
    category: 'module',
  },
  {
    key: 'hasReservations',
    label: 'Table Reservations',
    description: 'Advance guest bookings and table assignment schedule.',
    category: 'module',
  },
  {
    key: 'hasLoyalty',
    label: 'Customer Loyalty',
    description: 'Points enrollment, accrual, and capped bill redemption.',
    category: 'module',
  },
  {
    key: 'showAds',
    label: 'Sponsor Brand Ads (Free Plan)',
    description: 'Display platform-managed third-party brand ads on customer QR menu & order tracker.',
    category: 'monetization',
  },
];

export function isFreePlan(plan?: Pick<Plan, 'priceMonthly'> | null): boolean {
  return Boolean(plan && plan.priceMonthly === 0);
}

export function resolveRestaurantFeatures(
  plan: Plan | null | undefined,
  restaurant?: Pick<Restaurant, 'featureOverrides'> | null
): PlanFeatureFlags {
  const base: PlanFeatureFlags = plan
    ? {
        hasKitchenDisplay: Boolean(plan.hasKitchenDisplay),
        hasWaiterDashboard: Boolean(plan.hasWaiterDashboard),
        hasReports: Boolean(plan.hasReports),
        hasInventory: plan.hasInventory ?? Boolean(plan.hasReports),
        hasDelivery: plan.hasDelivery ?? Boolean(plan.hasReports),
        hasReservations: plan.hasReservations ?? Boolean(plan.hasReports),
        hasLoyalty: plan.hasLoyalty ?? (plan.priceMonthly > 0 && Boolean(plan.hasReports)),
        showAds: plan.showAds ?? plan.priceMonthly === 0,
      }
    : {
        hasKitchenDisplay: true,
        hasWaiterDashboard: true,
        hasReports: true,
        hasInventory: true,
        hasDelivery: true,
        hasReservations: true,
        hasLoyalty: true,
        showAds: false,
      };

  const overrides = restaurant?.featureOverrides;
  if (!overrides) return base;

  const resolved: PlanFeatureFlags = { ...base };
  for (const key of PLAN_FEATURE_KEYS) {
    const val = overrides[key];
    if (typeof val === 'boolean') {
      resolved[key] = val;
    }
  }
  return resolved;
}

export function isValidHttpUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 300) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function filterAdsForPlacement(
  ads: BrandAd[],
  placement: Exclude<BrandAdPlacement, 'both'>
): BrandAd[] {
  return ads.filter(
    (ad) => ad.active && (ad.placement === 'both' || ad.placement === placement)
  );
}
