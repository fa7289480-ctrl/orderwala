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

const SEED_CATEGORIES: Category[] = [
  { id: 'cat_popular', restaurantId: DEMO_RESTAURANT_ID, nameEn: 'Popular', nameUr: 'مقبول پکوان', sortOrder: 1, visible: true },
  { id: 'cat_karahi', restaurantId: DEMO_RESTAURANT_ID, nameEn: 'Karahi', nameUr: 'کڑاہی', sortOrder: 2, visible: true },
  { id: 'cat_rice', restaurantId: DEMO_RESTAURANT_ID, nameEn: 'Rice & Biryani', nameUr: 'چاول اور بریانی', sortOrder: 3, visible: true },
  { id: 'cat_bbq', restaurantId: DEMO_RESTAURANT_ID, nameEn: 'BBQ', nameUr: 'باربی کیو', sortOrder: 4, visible: true },
  { id: 'cat_bread', restaurantId: DEMO_RESTAURANT_ID, nameEn: 'Bread', nameUr: 'تندور اور روٹی', sortOrder: 5, visible: true },
  { id: 'cat_drinks', restaurantId: DEMO_RESTAURANT_ID, nameEn: 'Drinks', nameUr: 'مشروبات', sortOrder: 6, visible: true },
];

const SEED_ITEMS: MenuItem[] = [
  {
    id: 'item_chicken_karahi',
    restaurantId: DEMO_RESTAURANT_ID,
    categoryId: 'cat_karahi',
    nameEn: 'Chicken Karahi',
    nameUr: 'چکن کڑاہی',
    descriptionEn: 'Wok-tossed chicken with vine tomatoes, julienne ginger, and crushed coriander.',
    descriptionUr: 'تازہ ٹماٹر، ادرک اور کٹے دھنیے کے ساتھ دیسی کڑاہی۔',
    price: 1450,
    popular: true,
    available: true,
    prepTimeMin: 20,
    spiceLevel: 'medium',
    variants: [
      { name: 'Half (500g)', priceDelta: 0 },
      { name: 'Full (1kg)', priceDelta: 1350 },
    ],
    addons: [{ name: 'Extra Green Chillies & Ginger', price: 60 }],
    sortOrder: 1,
  },
  {
    id: 'item_mutton_karahi',
    restaurantId: DEMO_RESTAURANT_ID,
    categoryId: 'cat_karahi',
    nameEn: 'Mutton Karahi',
    nameUr: 'مٹن کڑاہی',
    descriptionEn: 'Tender goat simmered in desi ghee, black pepper, and fresh green chillies.',
    descriptionUr: 'دیسی گھی، کالی مرچ اور ہری مرچ میں پکی نرم مٹن کڑاہی۔',
    price: 2200,
    popular: true,
    available: true,
    prepTimeMin: 25,
    spiceLevel: 'medium',
    variants: [
      { name: 'Half (500g)', priceDelta: 0 },
      { name: 'Full (1kg)', priceDelta: 2000 },
    ],
    addons: [{ name: 'Desi Ghee Tadka', price: 180 }],
    sortOrder: 2,
  },
  {
    id: 'item_lahori_hareesa',
    restaurantId: DEMO_RESTAURANT_ID,
    categoryId: 'cat_karahi',
    nameEn: 'Lahori Hareesa',
    nameUr: 'لاہوری ہریسہ',
    descriptionEn: 'Slow-cooked winter wheat and beef delicacy finished with pistachio oil.',
    descriptionUr: 'گندم اور بیف سے تیار روایتی لاہوری ہریسہ، پستے کے تڑکے کے ساتھ۔',
    price: 850,
    popular: false,
    available: false,
    prepTimeMin: 15,
    spiceLevel: 'mild',
    variants: [],
    addons: [],
    sortOrder: 3,
  },
  {
    id: 'item_chicken_biryani',
    restaurantId: DEMO_RESTAURANT_ID,
    categoryId: 'cat_rice',
    nameEn: 'Chicken Biryani',
    nameUr: 'چکن بریانی',
    descriptionEn: 'Fragrant aged basmati layered with spiced chicken, saffron, and mint.',
    descriptionUr: 'زعفران، پودینے اور مصالحے دار چکن کے ساتھ خوشبودار باسمتی بریانی۔',
    price: 450,
    popular: true,
    available: true,
    prepTimeMin: 12,
    spiceLevel: 'hot',
    variants: [
      { name: 'Single Plate', priceDelta: 0 },
      { name: 'Double Platter', priceDelta: 400 },
    ],
    addons: [{ name: 'Mint Raita', price: 70 }],
    sortOrder: 4,
  },
  {
    id: 'item_beef_biryani',
    restaurantId: DEMO_RESTAURANT_ID,
    categoryId: 'cat_rice',
    nameEn: 'Beef Biryani',
    nameUr: 'بیف بریانی',
    descriptionEn: 'Slow-steamed Karachi-style beef dum biryani served with fresh raita.',
    descriptionUr: 'کراچی انداز میں دم پخت بیف بریانی، رائتے کے ساتھ۔',
    price: 550,
    popular: false,
    available: true,
    prepTimeMin: 12,
    spiceLevel: 'hot',
    variants: [],
    addons: [{ name: 'Shami Kabab (1 pc)', price: 140 }],
    sortOrder: 5,
  },
  {
    id: 'item_chicken_pulao',
    restaurantId: DEMO_RESTAURANT_ID,
    categoryId: 'cat_rice',
    nameEn: 'Chicken Pulao',
    nameUr: 'چکن یخنی پلاؤ',
    descriptionEn: 'Light bone-broth yakhni rice infused with whole garam masala.',
    descriptionUr: 'ثابت گرم مصالحے کی یخنی میں پکا ہلکا اور لذیذ چکن پلاؤ۔',
    price: 400,
    popular: false,
    available: true,
    prepTimeMin: 10,
    spiceLevel: 'mild',
    variants: [],
    addons: [{ name: 'Kachumber Salad', price: 80 }],
    sortOrder: 6,
  },
  {
    id: 'item_seekh_kabab',
    restaurantId: DEMO_RESTAURANT_ID,
    categoryId: 'cat_bbq',
    nameEn: 'Seekh Kabab',
    nameUr: 'سیخ کباب',
    descriptionEn: 'Charcoal-grilled minced beef skewers spiced with cumin and roasted onion.',
    descriptionUr: 'کوئلوں پر بھنے ہوئے زیرے اور مصالحے دار بیف سیخ کباب۔',
    price: 650,
    popular: true,
    available: true,
    prepTimeMin: 15,
    spiceLevel: 'medium',
    variants: [
      { name: '4 Skewers', priceDelta: 0 },
      { name: '8 Skewers', priceDelta: 600 },
    ],
    addons: [{ name: 'Imli Chutney', price: 50 }],
    sortOrder: 7,
  },
  {
    id: 'item_chicken_tikka',
    restaurantId: DEMO_RESTAURANT_ID,
    categoryId: 'cat_bbq',
    nameEn: 'Chicken Tikka',
    nameUr: 'چکن تکہ',
    descriptionEn: 'Bone-in quarter marinated overnight in yogurt, paprika, and lemon.',
    descriptionUr: 'دہی، لیموں اور دیسی مصالحوں میں میرینیٹ شدہ کوئلہ چکن تکہ۔',
    price: 550,
    popular: false,
    available: true,
    prepTimeMin: 16,
    spiceLevel: 'medium',
    variants: [
      { name: 'Leg Piece', priceDelta: 0 },
      { name: 'Chest Piece', priceDelta: 40 },
    ],
    addons: [],
    sortOrder: 8,
  },
  {
    id: 'item_malai_boti',
    restaurantId: DEMO_RESTAURANT_ID,
    categoryId: 'cat_bbq',
    nameEn: 'Malai Boti',
    nameUr: 'ملائی بوٹی',
    descriptionEn: 'Boneless chicken cubes marinated in cream, white pepper, and cardamom.',
    descriptionUr: 'کریم، سفید مرچ اور الائچی میں تیار نرم ملائی بوٹی۔',
    price: 750,
    popular: false,
    available: true,
    prepTimeMin: 15,
    spiceLevel: 'mild',
    variants: [],
    addons: [{ name: 'Garlic Mayo Dip', price: 60 }],
    sortOrder: 9,
  },
  {
    id: 'item_garlic_naan',
    restaurantId: DEMO_RESTAURANT_ID,
    categoryId: 'cat_bread',
    nameEn: 'Garlic Naan',
    nameUr: 'گارلک نان',
    descriptionEn: 'Clay-tandoor flatbread brushed with roasted garlic butter and coriander.',
    descriptionUr: 'تندوری نان جس پر بھنے لہسن کا مکھن اور تازہ دھنیا لگا ہو۔',
    price: 100,
    popular: false,
    available: true,
    prepTimeMin: 5,
    spiceLevel: 'none',
    variants: [],
    addons: [],
    sortOrder: 10,
  },
  {
    id: 'item_roghni_naan',
    restaurantId: DEMO_RESTAURANT_ID,
    categoryId: 'cat_bread',
    nameEn: 'Roghni Naan',
    nameUr: 'روغنی نان',
    descriptionEn: 'Golden sesame-crusted tandoor bread glazed with warm butter.',
    descriptionUr: 'تل اور مکھن سے سجا خستہ روغنی تندوری نان۔',
    price: 90,
    popular: false,
    available: true,
    prepTimeMin: 5,
    spiceLevel: 'none',
    variants: [],
    addons: [],
    sortOrder: 11,
  },
  {
    id: 'item_plain_naan',
    restaurantId: DEMO_RESTAURANT_ID,
    categoryId: 'cat_bread',
    nameEn: 'Plain Naan',
    nameUr: 'سادہ نان',
    descriptionEn: 'Soft blistered white-flour bread baked fresh on charcoal clay walls.',
    descriptionUr: 'مٹی کے گرم تندور میں پکا تازہ اور نرم سادہ نان۔',
    price: 50,
    popular: false,
    available: true,
    prepTimeMin: 4,
    spiceLevel: 'none',
    variants: [],
    addons: [],
    sortOrder: 12,
  },
  {
    id: 'item_sweet_lassi',
    restaurantId: DEMO_RESTAURANT_ID,
    categoryId: 'cat_drinks',
    nameEn: 'Sweet Lassi',
    nameUr: 'میٹھی لسی',
    descriptionEn: 'Chilled hand-churned yogurt drink topped with thick malai.',
    descriptionUr: 'تازہ دہی اور بالائی سے بنی ٹھنڈی میٹھی لسی۔',
    price: 180,
    popular: true,
    available: true,
    prepTimeMin: 4,
    spiceLevel: 'none',
    variants: [
      { name: 'Sweet', priceDelta: 0 },
      { name: 'Salted', priceDelta: 0 },
    ],
    addons: [],
    sortOrder: 13,
  },
  {
    id: 'item_masala_chai',
    restaurantId: DEMO_RESTAURANT_ID,
    categoryId: 'cat_drinks',
    nameEn: 'Masala Chai',
    nameUr: 'مصالحہ چائے',
    descriptionEn: 'Strong doodh patti brewed with green cardamom, cinnamon, and fennel.',
    descriptionUr: 'الائچی، دارچینی اور سونف کے ساتھ گاڑھی دودھ پتی چائے۔',
    price: 120,
    popular: false,
    available: true,
    prepTimeMin: 5,
    spiceLevel: 'none',
    variants: [],
    addons: [],
    sortOrder: 14,
  },
  {
    id: 'item_fresh_lime',
    restaurantId: DEMO_RESTAURANT_ID,
    categoryId: 'cat_drinks',
    nameEn: 'Fresh Lime',
    nameUr: 'فریش لائم سوڈا',
    descriptionEn: 'Sparkling chilled limeade balanced with black salt and mint.',
    descriptionUr: 'کالے نمک اور پودینے کے ساتھ تازہ لیموں کا ٹھنڈا مشروب۔',
    price: 150,
    popular: false,
    available: true,
    prepTimeMin: 3,
    spiceLevel: 'none',
    variants: [],
    addons: [],
    sortOrder: 15,
  },
];

let inFlightSeed: Promise<{ seeded: boolean; message: string }> | null = null;

export function seedDemoDatabase(): Promise<{ seeded: boolean; message: string }> {
  if (inFlightSeed) return inFlightSeed;
  inFlightSeed = runSeedDemoDatabase().finally(() => {
    inFlightSeed = null;
  });
  return inFlightSeed;
}

async function runSeedDemoDatabase(): Promise<{ seeded: boolean; message: string }> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Sign in as Super Admin first to seed the Firestore database.');
  }

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const batch1 = writeBatch(db);

  // 1. Plans
  for (const plan of DEMO_PLANS) {
    const { id, ...rest } = plan;
    batch1.set(doc(db, 'plans', id), rest);
  }

  // 2. Four demo restaurants
  const nowSeedMs = Date.now();
  const thirtyDaysMs = 30 * 86400000;
  const sevenDaysMs = 7 * 86400000;
  const demoRestaurants = [
    {
      id: DEMO_RESTAURANT_ID,
      name: `${mockRestaurant.name} - Gulberg`,
      slug: DEMO_RESTAURANT_SLUG,
      logoUrl: '',
      address: '14-B MM Alam Road, Gulberg III',
      city: 'Lahore',
      phone: '+92 42 3575 4100',
      openingHours: '12:00 PM – 12:30 AM',
      currency: 'Rs',
      taxRate: 16,
      serviceChargePercent: 0,
      targetPrepTimeMin: 15,
      receiptFooter: mockRestaurant.receiptFooter,
      orderingEnabled: true,
      ratingsEnabled: true,
      defaultLang: 'en',
      allowWaiterDiscount: true,
      planId: 'plan_pro',
      status: 'active',
      billingCycle: 'monthly',
      subscriptionStatus: 'active',
      subscriptionExpiresAtMs: nowSeedMs + thirtyDaysMs,
      graceUntilMs: nowSeedMs + thirtyDaysMs + sevenDaysMs,
      ownerUid: uid,
      ratingAvg: 4.8,
      ratingCount: 428,
      createdAt: serverTimestamp(),
    },
    {
      id: 'rest_dha_lahore',
      name: `${mockRestaurant.name} - DHA`,
      slug: `${mockRestaurant.slug}-dha`,
      logoUrl: '',
      address: '82-Y Commercial Area, DHA Phase 3',
      city: 'Lahore',
      phone: '+92 42 3718 9021',
      openingHours: '12:30 PM – 1:00 AM',
      currency: 'Rs',
      taxRate: 16,
      serviceChargePercent: 5,
      targetPrepTimeMin: 18,
      receiptFooter: `${mockRestaurant.tagline} — DHA Phase 3.`,
      orderingEnabled: true,
      ratingsEnabled: true,
      defaultLang: 'en',
      allowWaiterDiscount: true,
      planId: 'plan_pro',
      status: 'active',
      billingCycle: 'monthly',
      subscriptionStatus: 'active',
      subscriptionExpiresAtMs: nowSeedMs + thirtyDaysMs,
      graceUntilMs: nowSeedMs + thirtyDaysMs + sevenDaysMs,
      ownerUid: uid,
      ratingAvg: 4.7,
      ratingCount: 215,
      createdAt: serverTimestamp(),
    },
    {
      id: 'rest_clifton_karachi',
      name: `${mockRestaurant.name} - Clifton`,
      slug: `${mockRestaurant.slug}-clifton`,
      logoUrl: '',
      address: 'Plot 24, Block 4, Boat Basin, Clifton',
      city: 'Karachi',
      phone: '+92 21 3583 7740',
      openingHours: '1:00 PM – 1:30 AM',
      currency: 'Rs',
      taxRate: 15,
      serviceChargePercent: 0,
      targetPrepTimeMin: 15,
      receiptFooter: `Visit ${mockRestaurant.name} again — Clifton Boat Basin.`,
      orderingEnabled: true,
      ratingsEnabled: true,
      defaultLang: 'en',
      allowWaiterDiscount: false,
      planId: 'plan_basic',
      status: 'active',
      billingCycle: 'monthly',
      subscriptionStatus: 'trialing',
      subscriptionExpiresAtMs: nowSeedMs + 14 * 86400000,
      graceUntilMs: nowSeedMs + 21 * 86400000,
      ownerUid: uid,
      ratingAvg: 4.6,
      ratingCount: 164,
      createdAt: serverTimestamp(),
    },
    {
      id: 'rest_f7_islamabad',
      name: `${mockRestaurant.name} - F-7`,
      slug: `${mockRestaurant.slug}-f7`,
      logoUrl: '',
      address: 'Jinnah Super Market, Sector F-7 Markaz',
      city: 'Islamabad',
      phone: '+92 51 265 4412',
      openingHours: '12:00 PM – 11:45 PM',
      currency: 'Rs',
      taxRate: 16,
      serviceChargePercent: 0,
      targetPrepTimeMin: 15,
      receiptFooter: `${mockRestaurant.name} — F-7 Markaz Islamabad.`,
      orderingEnabled: true,
      ratingsEnabled: true,
      defaultLang: 'en',
      allowWaiterDiscount: true,
      planId: 'plan_pro',
      status: 'paused',
      billingCycle: 'monthly',
      subscriptionStatus: 'grace',
      subscriptionExpiresAtMs: nowSeedMs - 2 * 86400000,
      graceUntilMs: nowSeedMs + 5 * 86400000,
      ownerUid: uid,
      ratingAvg: 4.9,
      ratingCount: 92,
      createdAt: serverTimestamp(),
    },
  ];

  for (const r of demoRestaurants) {
    const { id, ...data } = r;
    const existingRest = await getDoc(doc(db, 'restaurants', id));
    if (!existingRest.exists()) {
      batch1.set(doc(db, 'restaurants', id), data);
    } else {
      const existingData = existingRest.data();
      batch1.set(doc(db, 'restaurants', id), {
        ...data,
        createdAt: existingData.createdAt,
        updatedAt: serverTimestamp(),
      });
    }
  }

  // Commit plans & restaurants first so security rules `exists(/restaurants/...)` pass for batch2
  await batch1.commit();

  const batch = writeBatch(db);

  // 3. Categories & Menu Items for Gulberg (primary demo branch)
  for (const cat of SEED_CATEGORIES) {
    const { id, ...data } = cat;
    batch.set(doc(db, 'categories', id), data);
  }
  for (const item of SEED_ITEMS) {
    const { id, ...data } = item;
    batch.set(doc(db, 'menuItems', id), data);
  }

  // Also give DHA and Clifton starter categories + items so their menus are usable if visited
  for (const branchId of ['rest_dha_lahore', 'rest_clifton_karachi']) {
    for (const cat of SEED_CATEGORIES) {
      batch.set(doc(db, 'categories', `${branchId}_${cat.id}`), {
        restaurantId: branchId,
        nameEn: cat.nameEn,
        nameUr: cat.nameUr,
        sortOrder: cat.sortOrder,
        visible: true,
      });
    }
    for (const item of SEED_ITEMS.slice(0, 8)) {
      batch.set(doc(db, 'menuItems', `${branchId}_${item.id}`), {
        restaurantId: branchId,
        categoryId: `${branchId}_${item.categoryId}`,
        nameEn: item.nameEn,
        nameUr: item.nameUr,
        descriptionEn: item.descriptionEn,
        descriptionUr: item.descriptionUr,
        price: item.price,
        popular: item.popular,
        available: item.available,
        prepTimeMin: item.prepTimeMin,
        spiceLevel: item.spiceLevel,
        variants: item.variants,
        addons: item.addons,
        sortOrder: item.sortOrder,
      });
    }
  }

  // 4. 12 Tables T01 - T12 for Gulberg
  for (let i = 1; i <= 12; i++) {
    const label = `T${String(i).padStart(2, '0')}`;
    const tableId = `${DEMO_RESTAURANT_ID}_${label}`;
    batch.set(doc(db, 'tables', tableId), {
      restaurantId: DEMO_RESTAURANT_ID,
      label,
      seats: i <= 6 ? 4 : i <= 10 ? 6 : 8,
      status: i === 2 ? 'occupied' : i === 4 ? 'needs_bill' : 'free',
      guests: i === 2 ? 4 : i === 4 ? 3 : 0,
      seatedAt: i === 2 || i === 4 ? serverTimestamp() : null,
      activeSessionId: i === 2 ? 'demo_sess_t02' : i === 4 ? 'demo_sess_t04' : '',
      qrUrl: `${origin}/m/${DEMO_RESTAURANT_SLUG}/${label}`,
    });
  }

  // 5. Subscription billing records
  const subRecords = [
    {
      id: 'sub_gulberg_2026_11',
      restaurantId: DEMO_RESTAURANT_ID,
      restaurantName: `${mockRestaurant.name} - Gulberg`,
      planId: 'plan_pro',
      planName: 'Pro',
      amount: 9999,
      period: '2026-11',
      status: 'paid',
      dueDate: '2026-11-05',
      paidAt: serverTimestamp(),
    },
    {
      id: 'sub_dha_2026_11',
      restaurantId: 'rest_dha_lahore',
      restaurantName: `${mockRestaurant.name} - DHA`,
      planId: 'plan_pro',
      planName: 'Pro',
      amount: 9999,
      period: '2026-11',
      status: 'paid',
      dueDate: '2026-11-05',
      paidAt: serverTimestamp(),
    },
    {
      id: 'sub_clifton_2026_11',
      restaurantId: 'rest_clifton_karachi',
      restaurantName: `${mockRestaurant.name} - Clifton`,
      planId: 'plan_basic',
      planName: 'Basic',
      amount: 4999,
      period: '2026-11',
      status: 'due',
      dueDate: '2026-11-28',
    },
    {
      id: 'sub_f7_2026_11',
      restaurantId: 'rest_f7_islamabad',
      restaurantName: `${mockRestaurant.name} - F-7`,
      planId: 'plan_pro',
      planName: 'Pro',
      amount: 9999,
      period: '2026-11',
      status: 'overdue',
      dueDate: '2026-11-10',
    },
  ];

  for (const s of subRecords) {
    const { id, ...data } = s;
    batch.set(doc(db, 'subscriptions', id), data);
  }

  // 6. Sample past + active orders across last 7 days so charts & kitchen/waiter are populated
  const nowMs = Date.now();
  const sampleOrders = [
    {
      id: 'ord_demo_live_1',
      tableId: `${DEMO_RESTAURANT_ID}_T02`,
      tableLabel: 'T02',
      sessionId: 'demo_sess_t02',
      orderNumber: 1,
      items: [
        { menuItemId: 'item_chicken_karahi', nameEn: 'Chicken Karahi', nameUr: 'چکن کڑاہی', price: 1450, qty: 1 },
        { menuItemId: 'item_garlic_naan', nameEn: 'Garlic Naan', nameUr: 'گارلک نان', price: 100, qty: 4 },
        { menuItemId: 'item_sweet_lassi', nameEn: 'Sweet Lassi', nameUr: 'میٹھی لسی', price: 180, qty: 2 },
      ],
      kitchenNote: 'Medium spice please, serve naan hot with karahi.',
      status: 'preparing',
      paymentStatus: 'unpaid',
      paymentMethod: 'unpaid',
      minutesAgo: 9,
      daysAgo: 0,
    },
    {
      id: 'ord_demo_live_2',
      tableId: `${DEMO_RESTAURANT_ID}_T04`,
      tableLabel: 'T04',
      sessionId: 'demo_sess_t04',
      orderNumber: 2,
      items: [
        { menuItemId: 'item_mutton_karahi', nameEn: 'Mutton Karahi', nameUr: 'مٹن کڑاہی', price: 2200, qty: 1 },
        { menuItemId: 'item_seekh_kabab', nameEn: 'Seekh Kabab', nameUr: 'سیخ کباب', price: 650, qty: 2 },
        { menuItemId: 'item_roghni_naan', nameEn: 'Roghni Naan', nameUr: 'روغنی نان', price: 90, qty: 3 },
      ],
      kitchenNote: '',
      status: 'ready',
      paymentStatus: 'unpaid',
      paymentMethod: 'unpaid',
      minutesAgo: 14,
      daysAgo: 0,
    },
    {
      id: 'ord_demo_hist_1',
      tableId: `${DEMO_RESTAURANT_ID}_T01`,
      tableLabel: 'T01',
      sessionId: 'hist_1',
      orderNumber: 12,
      items: [
        { menuItemId: 'item_chicken_biryani', nameEn: 'Chicken Biryani', nameUr: 'چکن بریانی', price: 450, qty: 3 },
        { menuItemId: 'item_fresh_lime', nameEn: 'Fresh Lime', nameUr: 'فریش لائم سوڈا', price: 150, qty: 3 },
      ],
      kitchenNote: '',
      status: 'completed',
      paymentStatus: 'paid',
      paymentMethod: 'cash',
      rating: 5,
      ratingComment: 'Biryani aroma and spice balance was spot on.',
      minutesAgo: 120,
      daysAgo: 0,
    },
    {
      id: 'ord_demo_hist_2',
      tableId: `${DEMO_RESTAURANT_ID}_T05`,
      tableLabel: 'T05',
      sessionId: 'hist_2',
      orderNumber: 18,
      items: [
        { menuItemId: 'item_mutton_karahi', nameEn: 'Mutton Karahi', nameUr: 'مٹن کڑاہی', price: 2200, qty: 2 },
        { menuItemId: 'item_garlic_naan', nameEn: 'Garlic Naan', nameUr: 'گارلک نان', price: 100, qty: 6 },
      ],
      kitchenNote: '',
      status: 'completed',
      paymentStatus: 'paid',
      paymentMethod: 'card',
      rating: 5,
      ratingComment: 'Best mutton karahi on MM Alam Road.',
      minutesAgo: 60,
      daysAgo: 1,
    },
    {
      id: 'ord_demo_hist_3',
      tableId: `${DEMO_RESTAURANT_ID}_T03`,
      tableLabel: 'T03',
      sessionId: 'hist_3',
      orderNumber: 24,
      items: [
        { menuItemId: 'item_chicken_karahi', nameEn: 'Chicken Karahi', nameUr: 'چکن کڑاہی', price: 1450, qty: 2 },
        { menuItemId: 'item_malai_boti', nameEn: 'Malai Boti', nameUr: 'ملائی بوٹی', price: 750, qty: 2 },
        { menuItemId: 'item_masala_chai', nameEn: 'Masala Chai', nameUr: 'مصالحہ چائے', price: 120, qty: 4 },
      ],
      kitchenNote: '',
      status: 'completed',
      paymentStatus: 'paid',
      paymentMethod: 'jazzcash',
      minutesAgo: 90,
      daysAgo: 2,
    },
    {
      id: 'ord_demo_hist_4',
      tableId: `${DEMO_RESTAURANT_ID}_T06`,
      tableLabel: 'T06',
      sessionId: 'hist_4',
      orderNumber: 31,
      items: [
        { menuItemId: 'item_seekh_kabab', nameEn: 'Seekh Kabab', nameUr: 'سیخ کباب', price: 650, qty: 3 },
        { menuItemId: 'item_beef_biryani', nameEn: 'Beef Biryani', nameUr: 'بیف بریانی', price: 550, qty: 2 },
      ],
      kitchenNote: '',
      status: 'completed',
      paymentStatus: 'paid',
      paymentMethod: 'easypaisa',
      minutesAgo: 45,
      daysAgo: 3,
    },
    {
      id: 'ord_demo_hist_5',
      tableId: `${DEMO_RESTAURANT_ID}_T08`,
      tableLabel: 'T08',
      sessionId: 'hist_5',
      orderNumber: 19,
      items: [
        { menuItemId: 'item_chicken_karahi', nameEn: 'Chicken Karahi', nameUr: 'چکن کڑاہی', price: 1450, qty: 3 },
        { menuItemId: 'item_chicken_biryani', nameEn: 'Chicken Biryani', nameUr: 'چکن بریانی', price: 450, qty: 4 },
        { menuItemId: 'item_sweet_lassi', nameEn: 'Sweet Lassi', nameUr: 'میٹھی لسی', price: 180, qty: 5 },
      ],
      kitchenNote: '',
      status: 'completed',
      paymentStatus: 'paid',
      paymentMethod: 'cash',
      minutesAgo: 30,
      daysAgo: 4,
    },
    {
      id: 'ord_demo_hist_6',
      tableId: `${DEMO_RESTAURANT_ID}_T07`,
      tableLabel: 'T07',
      sessionId: 'hist_6',
      orderNumber: 14,
      items: [
        { menuItemId: 'item_chicken_tikka', nameEn: 'Chicken Tikka', nameUr: 'چکن تکہ', price: 550, qty: 2 },
        { menuItemId: 'item_plain_naan', nameEn: 'Plain Naan', nameUr: 'سادہ نان', price: 50, qty: 4 },
      ],
      kitchenNote: '',
      status: 'completed',
      paymentStatus: 'paid',
      paymentMethod: 'card',
      minutesAgo: 40,
      daysAgo: 5,
    },
    {
      id: 'ord_demo_hist_7',
      tableId: `${DEMO_RESTAURANT_ID}_T09`,
      tableLabel: 'T09',
      sessionId: 'hist_7',
      orderNumber: 22,
      items: [
        { menuItemId: 'item_mutton_karahi', nameEn: 'Mutton Karahi', nameUr: 'مٹن کڑاہی', price: 2200, qty: 1 },
        { menuItemId: 'item_chicken_pulao', nameEn: 'Chicken Pulao', nameUr: 'چکن یخنی پلاؤ', price: 400, qty: 2 },
      ],
      kitchenNote: '',
      status: 'completed',
      paymentStatus: 'paid',
      paymentMethod: 'cash',
      minutesAgo: 55,
      daysAgo: 6,
    },
  ];

  for (const o of sampleOrders) {
    const existingOrder = await getDoc(doc(db, 'orders', o.id));
    if (existingOrder.exists()) continue;
    const totals = calculateOrderTotals(o.items, 16, 0, 0);
    const createdDate = new Date(nowMs - o.daysAgo * 86400000 - o.minutesAgo * 60000);
    const ts = Timestamp.fromDate(createdDate);
    batch.set(doc(db, 'orders', o.id), {
      restaurantId: DEMO_RESTAURANT_ID,
      tableId: o.tableId,
      tableLabel: o.tableLabel,
      sessionId: o.sessionId,
      customerUid: uid,
      orderNumber: o.orderNumber,
      items: o.items,
      subtotal: totals.subtotal,
      tax: totals.tax,
      serviceCharge: totals.serviceCharge,
      discount: 0,
      total: totals.total,
      kitchenNote: o.kitchenNote,
      status: o.status,
      paymentStatus: o.paymentStatus,
      paymentMethod: o.paymentMethod,
      source: 'qr',
      ...(o.rating ? { rating: o.rating, ratingComment: o.ratingComment } : {}),
      createdAt: ts,
      updatedAt: ts,
      receivedAt: ts,
    });
  }

  await batch.commit();

  // Ensure counter exists for today above live orders
  const today = new Date();
  const dateKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const counterRef = doc(db, 'counters', `${DEMO_RESTAURANT_ID}_${dateKey}`);
  const existingCounter = await getDoc(counterRef);
  if (!existingCounter.exists()) {
    await setDoc(counterRef, {
      restaurantId: DEMO_RESTAURANT_ID,
      dateKey,
      seq: 2,
    });
  }

  // 7. Starter Sponsor Brand Ad for Free Plan (only created if absent)
  const sampleAdRef = doc(db, 'brandAds', 'ad_sample_beverage');
  const existingSampleAd = await getDoc(sampleAdRef);
  if (!existingSampleAd.exists()) {
    await setDoc(sampleAdRef, {
      brandName: 'Pakola Ice Cream Soda',
      title: 'Chill with Pakola Ice Cream Soda',
      tagline: 'Order a chilled bottle with your meal — Ask your waiter!',
      ctaLabel: 'Explore Pakola',
      targetUrl: 'https://pakola.com.pk',
      imageUrl: '',
      placement: 'both',
      monthlyRateRs: 15000,
      active: true,
      impressions: 0,
      clicks: 0,
      createdAt: serverTimestamp(),
    });
  }

  return { seeded: true, message: 'Demo restaurants, menu, tables, plans, sample orders, and sponsor ad seeded.' };
}

export async function isDatabaseSeeded(): Promise<boolean> {
  const [restSnap, menuSnap] = await Promise.all([
    getDocs(query(collection(db, 'restaurants'), limit(1))),
    getDocs(query(collection(db, 'menuItems'), limit(1))),
  ]);
  return !restSnap.empty && !menuSnap.empty;
}
