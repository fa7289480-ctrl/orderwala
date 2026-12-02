import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  writeBatch,
} from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { DEMO_RESTAURANT_ID, restaurant as mockRestaurant } from '../lib/mock';
import { calculateOrderTotals } from '../lib/pricing';
import { buildTableQrUrl } from '../lib/qrUrl';
import type { Category, MenuItem, Plan } from '../types/models';

export { DEMO_RESTAURANT_ID };
export const DEMO_RESTAURANT_SLUG = mockRestaurant.slug;

export const FREE_PLAN_TEMPLATE: Plan = {
  id: 'plan_free',
  name: 'Free (Ad-Supported)',
  priceMonthly: 0,
  priceYearly: 0,
  gracePeriodDays: 30,
  features: [
    'Rs 0/month — Supported by sponsor brand ads',
    'Digital QR Menu (English + Urdu) & live order tracking',
    'Up to 5 dining tables & 2 staff accounts',
    '300 orders per month',
  ],
  maxTables: 5,
  maxStaff: 2,
  maxOrdersPerMonth: 300,
  hasKitchenDisplay: false,
  hasWaiterDashboard: false,
  hasReports: false,
  hasInventory: false,
  hasDelivery: false,
  hasReservations: false,
  hasLoyalty: false,
  showAds: true,
};

export const DEMO_PLANS: Plan[] = [
  FREE_PLAN_TEMPLATE,
  {
    id: 'plan_basic',
    name: 'Basic',
    priceMonthly: 4999,
    priceYearly: 49990,
    gracePeriodDays: 7,
    features: [
      'Ad-free QR Menu (English + Urdu)',
      'Customer table ordering & live status',
      'Up to 10 tables & 3 staff accounts',
      '1,500 orders per month',
    ],
    maxTables: 10,
    maxStaff: 3,
    maxOrdersPerMonth: 1500,
    hasKitchenDisplay: false,
    hasWaiterDashboard: false,
    hasReports: false,
    hasInventory: false,
    hasDelivery: false,
    hasReservations: false,
    hasLoyalty: false,
    showAds: false,
  },
  {
    id: 'plan_pro',
    name: 'Pro',
    priceMonthly: 9999,
    priceYearly: 99990,
    gracePeriodDays: 7,
    features: [
      'Ad-free · Unlimited orders, tables & staff',
      'Realtime Kitchen Display (KDS)',
      'Waiter floor, POS, Delivery & Reservations',
      'Recipe inventory, Loyalty, P&L & CSV/PDF reports',
    ],
    maxTables: 100,
    maxStaff: 50,
    maxOrdersPerMonth: 50000,
    hasKitchenDisplay: true,
    hasWaiterDashboard: true,
    hasReports: true,
    hasInventory: true,
    hasDelivery: true,
    hasReservations: true,
    hasLoyalty: true,
    showAds: false,
  },
];

export async function isDatabaseSeeded(): Promise<boolean> {
  const [restSnap, menuSnap] = await Promise.all([
    getDocs(query(collection(db, 'restaurants'), limit(1))),
    getDocs(query(collection(db, 'menuItems'), limit(1))),
  ]);
  return !restSnap.empty && !menuSnap.empty;
}
