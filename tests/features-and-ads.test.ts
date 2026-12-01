import { describe, expect, it } from 'bun:test';
import {
  filterAdsForPlacement,
  isFreePlan,
  isValidHttpUrl,
  resolveRestaurantFeatures,
} from '../src/lib/features';
import type { BrandAd, Plan } from '../src/types/models';

// Local test fixtures replacing the removed production seedService
const FREE_PLAN_TEMPLATE: Plan = {
  id: 'plan_free',
  name: 'Free',
  priceMonthly: 0,
  priceYearly: 0,
  maxTables: 10,
  maxStaff: 3,
  maxOrdersPerMonth: 200,
  showAds: true,
  hasKitchenDisplay: false,
  hasWaiterDashboard: true,
  hasInventory: false,
  hasDelivery: false,
  hasReservations: false,
  hasLoyalty: false,
  hasReports: false,
  features: [],
};

const DEMO_PLANS: Plan[] = [
  FREE_PLAN_TEMPLATE,
  {
    id: 'plan_basic',
    name: 'Basic',
    priceMonthly: 2999,
    priceYearly: 29990,
    maxTables: 25,
    maxStaff: 10,
    maxOrdersPerMonth: 2000,
    showAds: false,
    hasKitchenDisplay: true,
    hasWaiterDashboard: true,
    hasInventory: false,
    hasDelivery: false,
    hasReservations: false,
    hasLoyalty: false,
    hasReports: false,
    features: [],
  },
  {
    id: 'plan_pro',
    name: 'Pro',
    priceMonthly: 6999,
    priceYearly: 69990,
    maxTables: 100,
    maxStaff: 50,
    maxOrdersPerMonth: 10000,
    showAds: false,
    hasKitchenDisplay: true,
    hasWaiterDashboard: true,
    hasInventory: true,
    hasDelivery: true,
    hasReservations: true,
    hasLoyalty: true,
    hasReports: true,
    features: [],
  },
];

describe('Free Plan, Feature Toggles & Brand Ads', () => {
  it('defines a Rs 0 ad-supported Free Plan template inside DEMO_PLANS', () => {
    expect(FREE_PLAN_TEMPLATE.id).toBe('plan_free');
    expect(FREE_PLAN_TEMPLATE.priceMonthly).toBe(0);
    expect(FREE_PLAN_TEMPLATE.priceYearly).toBe(0);
    expect(FREE_PLAN_TEMPLATE.showAds).toBe(true);
    expect(isFreePlan(FREE_PLAN_TEMPLATE)).toBe(true);
    expect(DEMO_PLANS.some((p) => p.id === 'plan_free')).toBe(true);
  });

  it('resolves plan defaults accurately across Free, Basic, and Pro tiers', () => {
    const basicPlan = DEMO_PLANS.find((p) => p.id === 'plan_basic');
    const proPlan = DEMO_PLANS.find((p) => p.id === 'plan_pro');

    const freeFeatures = resolveRestaurantFeatures(FREE_PLAN_TEMPLATE);
    expect(freeFeatures.showAds).toBe(true);
    expect(freeFeatures.hasKitchenDisplay).toBe(false);
    expect(freeFeatures.hasInventory).toBe(false);
    expect(freeFeatures.hasLoyalty).toBe(false);

    const basicFeatures = resolveRestaurantFeatures(basicPlan);
    expect(basicFeatures.showAds).toBe(false);
    expect(basicFeatures.hasReports).toBe(false);

    const proFeatures = resolveRestaurantFeatures(proPlan);
    expect(proFeatures.showAds).toBe(false);
    expect(proFeatures.hasKitchenDisplay).toBe(true);
    expect(proFeatures.hasWaiterDashboard).toBe(true);
    expect(proFeatures.hasInventory).toBe(true);
    expect(proFeatures.hasDelivery).toBe(true);
    expect(proFeatures.hasReservations).toBe(true);
    expect(proFeatures.hasLoyalty).toBe(true);
    expect(proFeatures.hasReports).toBe(true);
  });

  it('applies per-restaurant featureOverrides to enable or disable individual features', () => {
    const proPlan = DEMO_PLANS.find((p) => p.id === 'plan_pro');

    const upgradedFree = resolveRestaurantFeatures(FREE_PLAN_TEMPLATE, {
      featureOverrides: {
        hasKitchenDisplay: true,
        hasInventory: true,
        showAds: false,
      },
    });
    expect(upgradedFree.hasKitchenDisplay).toBe(true);
    expect(upgradedFree.hasInventory).toBe(true);
    expect(upgradedFree.showAds).toBe(false);
    expect(upgradedFree.hasDelivery).toBe(false);

    const restrictedPro = resolveRestaurantFeatures(proPlan, {
      featureOverrides: {
        hasLoyalty: false,
        showAds: true,
      },
    });
    expect(restrictedPro.hasLoyalty).toBe(false);
    expect(restrictedPro.showAds).toBe(true);
    expect(restrictedPro.hasKitchenDisplay).toBe(true);
  });

  it('validates sponsor ad destination URLs and rejects unsafe schemes', () => {
    expect(isValidHttpUrl('https://pakola.com.pk/promo')).toBe(true);
    expect(isValidHttpUrl('http://brand.pk')).toBe(true);
    expect(isValidHttpUrl('javascript:alert(1)')).toBe(false);
    expect(isValidHttpUrl('data:text/html,<script>')).toBe(false);
    expect(isValidHttpUrl('')).toBe(false);
  });

  it('filters active brand ads by placement slot correctly', () => {
    const ads: BrandAd[] = [
      {
        id: 'a1',
        brandName: 'Pakola',
        title: 'Menu only',
        tagline: 'Fresh',
        ctaLabel: 'Visit',
        targetUrl: 'https://pakola.com.pk',
        placement: 'menu_banner',
        monthlyRateRs: 5000,
        active: true,
        impressions: 10,
        clicks: 2,
      },
      {
        id: 'a2',
        brandName: 'Meezan',
        title: 'Status only',
        tagline: 'Pay fast',
        ctaLabel: 'Open',
        targetUrl: 'https://example.com',
        placement: 'order_status',
        monthlyRateRs: 8000,
        active: true,
        impressions: 20,
        clicks: 4,
      },
      {
        id: 'a3',
        brandName: 'Paused Brand',
        title: 'Both slots',
        tagline: 'Paused',
        ctaLabel: 'Go',
        targetUrl: 'https://example.com',
        placement: 'both',
        monthlyRateRs: 3000,
        active: false,
        impressions: 0,
        clicks: 0,
      },
      {
        id: 'a4',
        brandName: 'Tapal',
        title: 'Both active',
        tagline: 'Danedar Chai',
        ctaLabel: 'Taste',
        targetUrl: 'https://example.com',
        placement: 'both',
        monthlyRateRs: 9000,
        active: true,
        impressions: 30,
        clicks: 5,
      },
    ];

    const menuAds = filterAdsForPlacement(ads, 'menu_banner').map((a) => a.id);
    expect(menuAds).toEqual(['a1', 'a4']);

    const statusAds = filterAdsForPlacement(ads, 'order_status').map((a) => a.id);
    expect(statusAds).toEqual(['a2', 'a4']);
  });
});
