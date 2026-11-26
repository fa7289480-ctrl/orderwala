import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const rulesPath = resolve(process.cwd(), 'firestore.rules');
const rulesText = readFileSync(rulesPath, 'utf8');

describe('Firestore Security Rules Contract', () => {
  it('contains zero hardcoded super-admin email backdoors and uses strict profile role checks', () => {
    expect(rulesText.toLowerCase()).not.toContain('@gmail.com');
    expect(rulesText).toContain("userProfile().role == 'super_admin'");
    expect(rulesText).toContain('userProfile().active == true');
  });

  it('includes a global default-deny rule at the top of the database match block', () => {
    expect(rulesText).toContain('match /{document=**}');
    expect(rulesText).toContain('allow read, write: if false;');
  });

  it('covers all 24 tenant and platform collections', () => {
    const expectedCollections = [
      'plans',
      'subscriptions',
      'restaurants',
      'users',
      'categories',
      'menuItems',
      'tables',
      'counters',
      'orders',
      'serviceRequests',
      'auditLog',
      'ingredients',
      'suppliers',
      'purchases',
      'recipes',
      'stockMovements',
      'reservations',
      'deliveryRiders',
      'expenses',
      'shifts',
      'cashDrawers',
      'loyaltyAccounts',
      'refunds',
      'brandAds',
    ];
    for (const col of expectedCollections) {
      expect(rulesText).toContain(`match /${col}/`);
    }
  });

  it('enforces order arithmetic, 20-item validation cap, and immutable financial fields', () => {
    expect(rulesText).toContain('items.size() <= 20');
    expect(rulesText).toContain('data.total == data.subtotal + data.tax + data.serviceCharge - data.discount');
    expect(rulesText).toContain('incoming().items == existing().items');
    expect(rulesText).toContain('incoming().subtotal == existing().subtotal');
  });

  it('locks auditLog, purchases, stockMovements, and refunds to append-only', () => {
    expect(rulesText).toMatch(/match \/auditLog\/\{logId\}[\s\S]*?allow update, delete: if false;/);
    expect(rulesText).toMatch(/match \/purchases\/\{purchaseId\}[\s\S]*?allow update, delete: if false;/);
    expect(rulesText).toMatch(/match \/stockMovements\/\{movementId\}[\s\S]*?allow update, delete: if false;/);
    expect(rulesText).toMatch(/match \/refunds\/\{refundId\}[\s\S]*?allow update, delete: if false;/);
  });

  it('enforces actorRole == userProfile().role on auditLog creation', () => {
    expect(rulesText).toContain('data.actorRole == userProfile().role');
  });

  it('locks kitchen ingredient and stockMovement writes strictly to downward prep deductions', () => {
    expect(rulesText).toContain("isRestaurantRole(existing().restaurantId, ['kitchen'])");
    expect(rulesText).toContain('incoming().currentStock <= existing().currentStock');
    expect(rulesText).toContain("incoming().type == 'order_deduction'");
    expect(rulesText).toContain('incoming().qtyDelta <= 0');
    expect(rulesText).toContain('incoming().newStock <= incoming().previousStock');
  });

  it('enforces cashDrawer opening float immutability and owner-only loyalty enrollment', () => {
    expect(rulesText).toContain('incoming().cashierUid == existing().cashierUid');
    expect(rulesText).toContain('incoming().openingCash == existing().openingCash');
    expect(rulesText).toMatch(/match \/loyaltyAccounts\/\{accountId\}[\s\S]*?allow create:[\s\S]*?isOwnerOf\(incoming\(\)\.restaurantId\)/);
    expect(rulesText).toContain('incoming().visits == existing().visits + 1');
  });

  it('restricts plans and subscriptions writes strictly to super_admin', () => {
    expect(rulesText).toMatch(/match \/plans\/\{planId\}[\s\S]*?allow create, update: if isValidId\(planId\) && isSuperAdmin\(\)/);
    expect(rulesText).toMatch(/match \/subscriptions\/\{subId\}[\s\S]*?allow create, update: if isValidId\(subId\) && isSuperAdmin\(\)/);
  });

  it('disallows forging post-sale order fields on creation', () => {
    expect(rulesText).toContain("!('refundStatus' in incoming())");
    expect(rulesText).toContain("!('rating' in incoming())");
    expect(rulesText).toContain("!('loyaltyPointsEarned' in incoming())");
  });

  it('validates restaurant logoUrl and menuItem imageUrl via isValidImageRef up to 65000 chars', () => {
    expect(rulesText).toContain('function isValidImageRef(val)');
    expect(rulesText).toContain('val.size() <= 65000');
    expect(rulesText).toContain('isValidImageRef(data.logoUrl)');
    expect(rulesText).toContain('isValidImageRef(data.imageUrl)');
  });

  it('validates per-restaurant featureOverrides, plan showAds/hasLoyalty, and brandAds collection rules', () => {
    expect(rulesText).toContain('function isValidFeatureOverrides(ov)');
    expect(rulesText).toContain("'showAds'");
    expect(rulesText).toContain("'hasLoyalty'");
    expect(rulesText).toContain('function isValidBrandAd(data)');
    expect(rulesText).toMatch(/match \/brandAds\/\{adId\}[\s\S]*?allow create: if isValidId\(adId\)[\s\S]*?isSuperAdmin\(\)/);
    expect(rulesText).toMatch(/match \/brandAds\/\{adId\}[\s\S]*?allow delete: if isValidId\(adId\) && isSuperAdmin\(\)/);
  });
});
