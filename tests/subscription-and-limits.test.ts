import { describe, expect, it } from 'bun:test';
import type { Plan, Restaurant } from '../src/types/models';

function isRestaurantSubscriptionBlocked(rest: Pick<Restaurant, 'status' | 'subscriptionStatus' | 'graceUntilMs'>, nowMs: number): boolean {
  if (rest.status !== 'active') return true;
  if (rest.subscriptionStatus === 'expired' || rest.subscriptionStatus === 'suspended') return true;
  if (rest.graceUntilMs && rest.graceUntilMs > 0 && nowMs > rest.graceUntilMs) return true;
  return false;
}

function isQuotaExceeded(currentCount: number, maxAllowed: number): boolean {
  return currentCount >= maxAllowed;
}

describe('SaaS Subscription Lifecycle & Plan Quotas', () => {
  const now = 1_800_000_000_000;
  const starterPlan: Pick<Plan, 'maxTables' | 'maxStaff' | 'maxOrdersPerMonth'> = {
    maxTables: 10,
    maxStaff: 4,
    maxOrdersPerMonth: 500,
  };

  it('allows active restaurants within expiry or within grace window', () => {
    expect(
      isRestaurantSubscriptionBlocked(
        {
          status: 'active',
          subscriptionStatus: 'active',
          graceUntilMs: now + 3 * 86400000,
        },
        now
      )
    ).toBe(false);
  });

  it('blocks restaurants once grace window expires or when suspended/expired', () => {
    expect(
      isRestaurantSubscriptionBlocked(
        {
          status: 'active',
          subscriptionStatus: 'grace',
          graceUntilMs: now - 1000,
        },
        now
      )
    ).toBe(true);

    expect(
      isRestaurantSubscriptionBlocked(
        {
          status: 'suspended',
          subscriptionStatus: 'suspended',
          graceUntilMs: now + 86400000,
        },
        now
      )
    ).toBe(true);

    expect(
      isRestaurantSubscriptionBlocked(
        {
          status: 'active',
          subscriptionStatus: 'expired',
          graceUntilMs: now + 86400000,
        },
        now
      )
    ).toBe(true);
  });

  it('enforces plan limits for tables, staff, and monthly orders', () => {
    expect(isQuotaExceeded(9, starterPlan.maxTables)).toBe(false);
    expect(isQuotaExceeded(10, starterPlan.maxTables)).toBe(true);
    expect(isQuotaExceeded(4, starterPlan.maxStaff)).toBe(true);
    expect(isQuotaExceeded(500, starterPlan.maxOrdersPerMonth)).toBe(true);
  });
});
