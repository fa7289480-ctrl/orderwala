import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { sendPasswordResetEmail } from 'firebase/auth';
import {
  requireAuth,
  createStaffAuthAccount,
  requireDb,
  isTransientFirestoreOfflineError,
} from '../lib/firebase';
import { formatFirebaseAuthError } from '../lib/authErrors';
import { handleFirestoreError, OperationType } from '../lib/firestoreError';
import { isValidHttpUrl, PLAN_FEATURE_KEYS } from '../lib/features';
import { normalizeOrderIdempotencyKey } from '../lib/orderIdempotency';
import { calculateOrderTotals } from '../lib/pricing';
import { assertOrderLineItemLimit } from '../lib/orderLimits';
import { STORAGE_KEYS } from '../lib/mock';
import { defaultPaymentProvider } from '../lib/paymentProvider';
import { isValidImageUrlInput, MAX_IMAGE_STRING_LENGTH } from '../lib/imageUpload';
import { buildTableQrUrl, matchTableByLabel } from '../lib/qrUrl';
import { DEFAULT_PAYMENT_METHODS } from '../types/models';
import type {
  AuditLog,
  BillingCycle,
  BrandAd,
  BrandAdPlacement,
  CashDrawerSession,
  Category,
  DiningTable,
  Ingredient,
  LoyaltyAccount,
  MenuItem,
  Order,
  OrderItem,
  OrderSource,
  OrderStatus,
  OrderType,
  PaymentMethod,
  PaymentMethodConfig,
  Plan,
  PlanFeatureFlags,
  Recipe,
  Restaurant,
  ServiceRequest,
  ServiceRequestType,
  SubscriptionPayment,
  UserProfile,
  UserRole,
} from '../types/models';

export function todayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function timestampToMillis(ts: unknown): number {
  if (!ts) return Date.now();
  if (ts instanceof Timestamp) return ts.toMillis();
  if (typeof ts === 'object' && ts !== null && 'seconds' in ts) {
    return Number((ts as { seconds: number }).seconds) * 1000;
  }
  if (typeof ts === 'number') return ts;
  return Date.now();
}

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
}

// -----------------------------------------------------------------------------
// Subscriptions (Realtime Listeners)
// -----------------------------------------------------------------------------

export function subscribeRestaurantBySlug(
  slug: string,
  cb: (restaurant: Restaurant | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'restaurants';
  const normalizedSlug = slug.trim().toLowerCase();
  const q = query(collection(requireDb(), path), where('slug', '==', normalizedSlug), limit(1));
  return onSnapshot(
    q,
    (snap) => {
      if (snap.empty) {
        cb(null);
        return;
      }
      const d = snap.docs[0];
      cb({ id: d.id, ...(d.data() as Omit<Restaurant, 'id'>) });
    },
    (err) => {
      if (onError) {
        onError(err instanceof Error ? err : new Error(String(err)));
        return;
      }
      if (isTransientFirestoreOfflineError(err)) return;
      handleFirestoreError(err, OperationType.LIST, path);
    }
  );
}

export function subscribeRestaurantById(
  restaurantId: string,
  cb: (restaurant: Restaurant | null) => void
): Unsubscribe {
  const path = `restaurants/${restaurantId}`;
  return onSnapshot(
    doc(requireDb(), 'restaurants', restaurantId),
    (snap) => {
      if (!snap.exists()) {
        cb(null);
        return;
      }
      cb({ id: snap.id, ...(snap.data() as Omit<Restaurant, 'id'>) });
    },
    (err) => {
      if (isTransientFirestoreOfflineError(err)) return;
      handleFirestoreError(err, OperationType.GET, path);
    }
  );
}

export function subscribeRestaurantPaymentSettings(
  restaurantId: string,
  cb: (methods: PaymentMethodConfig[]) => void
): Unsubscribe {
  const path = `restaurantPaymentSettings/${restaurantId}`;
  return onSnapshot(
    doc(requireDb(), 'restaurantPaymentSettings', restaurantId),
    (snap) => {
      const data = snap.exists() ? snap.data() as { paymentMethods?: PaymentMethodConfig[] } : null;
      cb(data?.paymentMethods?.length ? data.paymentMethods : DEFAULT_PAYMENT_METHODS);
    },
    (err) => {
      if (isTransientFirestoreOfflineError(err)) return;
      handleFirestoreError(err, OperationType.GET, path);
    }
  );
}

export function subscribeAllRestaurants(cb: (items: Restaurant[]) => void): Unsubscribe {
  const path = 'restaurants';
  return onSnapshot(
    query(collection(requireDb(), path), orderBy('name', 'asc')),
    (snap) => {
      cb(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Restaurant, 'id'>) })));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export function subscribeCategories(
  restaurantId: string,
  cb: (items: Category[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'categories';
  const q = query(collection(requireDb(), path), where('restaurantId', '==', restaurantId));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Category, 'id'>) }));
      list.sort((a, b) => a.sortOrder - b.sortOrder);
      cb(list);
    },
    (err) => {
      if (onError) {
        onError(err instanceof Error ? err : new Error(String(err)));
        return;
      }
      if (isTransientFirestoreOfflineError(err)) return;
      handleFirestoreError(err, OperationType.LIST, path);
    }
  );
}

export function subscribeMenuItems(
  restaurantId: string,
  cb: (items: MenuItem[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'menuItems';
  const q = query(collection(requireDb(), path), where('restaurantId', '==', restaurantId));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MenuItem, 'id'>) }));
      list.sort((a, b) => a.sortOrder - b.sortOrder);
      cb(list);
    },
    (err) => {
      if (onError) {
        onError(err instanceof Error ? err : new Error(String(err)));
        return;
      }
      if (isTransientFirestoreOfflineError(err)) return;
      handleFirestoreError(err, OperationType.LIST, path);
    }
  );
}

export function subscribeTables(
  restaurantId: string,
  cb: (tables: DiningTable[]) => void
): Unsubscribe {
  const path = 'tables';
  const q = query(collection(requireDb(), path), where('restaurantId', '==', restaurantId));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DiningTable, 'id'>) }));
      list.sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }));
      cb(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export function subscribeTableByLabel(
  restaurantId: string,
  label: string,
  cb: (table: DiningTable | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'tables';
  const q = query(collection(requireDb(), path), where('restaurantId', '==', restaurantId));
  return onSnapshot(
    q,
    (snap) => {
      const tables = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<DiningTable, 'id'>),
      }));
      cb(matchTableByLabel(tables, label));
    },
    (err) => {
      if (onError) {
        onError(err instanceof Error ? err : new Error(String(err)));
        return;
      }
      if (isTransientFirestoreOfflineError(err)) return;
      handleFirestoreError(err, OperationType.LIST, path);
    }
  );
}

export async function resolveTableForOrder(
  restaurantId: string,
  label: string
): Promise<DiningTable | null> {
  const snap = await getDocs(
    query(collection(requireDb(), 'tables'), where('restaurantId', '==', restaurantId))
  );
  const tables = snap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<DiningTable, 'id'>),
  }));
  return matchTableByLabel(tables, label);
}

export function subscribeCustomerOrders(
  restaurantId: string,
  customerUid: string,
  cb: (orders: Order[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'orders';
  const q = query(
    collection(requireDb(), path),
    where('restaurantId', '==', restaurantId),
    where('customerUid', '==', customerUid)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) }));
      list.sort((a, b) => timestampToMillis(b.createdAt) - timestampToMillis(a.createdAt));
      cb(list);
    },
    (err) => {
      if (onError) {
        onError(err instanceof Error ? err : new Error(String(err)));
        return;
      }
      if (isTransientFirestoreOfflineError(err)) return;
      handleFirestoreError(err, OperationType.LIST, path);
    }
  );
}

export function subscribeOrderById(
  orderId: string,
  cb: (order: Order | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `orders/${orderId}`;
  return onSnapshot(
    doc(requireDb(), 'orders', orderId),
    (snap) => {
      if (!snap.exists()) {
        cb(null);
        return;
      }
      cb({ id: snap.id, ...(snap.data() as Omit<Order, 'id'>) });
    },
    (err) => {
      if (onError) {
        onError(err instanceof Error ? err : new Error(String(err)));
        return;
      }
      if (isTransientFirestoreOfflineError(err)) return;
      handleFirestoreError(err, OperationType.GET, path);
    }
  );
}

export function subscribeRestaurantOrders(
  restaurantId: string,
  cb: (orders: Order[]) => void
): Unsubscribe {
  const path = 'orders';
  const q = query(collection(requireDb(), path), where('restaurantId', '==', restaurantId));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) }));
      list.sort((a, b) => timestampToMillis(b.createdAt) - timestampToMillis(a.createdAt));
      cb(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export function subscribeServiceRequests(
  restaurantId: string,
  cb: (reqs: ServiceRequest[]) => void
): Unsubscribe {
  const path = 'serviceRequests';
  const q = query(collection(requireDb(), path), where('restaurantId', '==', restaurantId));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ServiceRequest, 'id'>),
      }));
      list.sort((a, b) => timestampToMillis(b.createdAt) - timestampToMillis(a.createdAt));
      cb(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export function subscribeCustomerServiceRequests(
  restaurantId: string,
  customerUid: string,
  cb: (reqs: ServiceRequest[]) => void
): Unsubscribe {
  const path = 'serviceRequests';
  const q = query(
    collection(requireDb(), path),
    where('restaurantId', '==', restaurantId),
    where('customerUid', '==', customerUid)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ServiceRequest, 'id'>),
      }));
      list.sort((a, b) => timestampToMillis(b.createdAt) - timestampToMillis(a.createdAt));
      cb(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export function subscribeStaffUsers(
  restaurantId: string,
  cb: (users: UserProfile[]) => void
): Unsubscribe {
  const path = 'users';
  const q = query(collection(requireDb(), path), where('restaurantId', '==', restaurantId));
  return onSnapshot(
    q,
    (snap) => {
      cb(snap.docs.map((d) => d.data() as UserProfile));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export function subscribeAllUsers(cb: (users: UserProfile[]) => void): Unsubscribe {
  const path = 'users';
  return onSnapshot(
    collection(requireDb(), path),
    (snap) => {
      cb(snap.docs.map((d) => d.data() as UserProfile));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export function subscribePlans(cb: (plans: Plan[]) => void): Unsubscribe {
  const path = 'plans';
  return onSnapshot(
    collection(requireDb(), path),
    (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Plan, 'id'>) }));
      list.sort((a, b) => a.priceMonthly - b.priceMonthly);
      cb(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export async function fetchPublicPlans(): Promise<Plan[]> {
  try {
    const snap = await getDocs(collection(requireDb(), 'plans'));
    const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Plan, 'id'>) }));
    list.sort((a, b) => a.priceMonthly - b.priceMonthly);
    return list;
  } catch {
    return [];
  }
}

export function subscribePlanById(planId: string, cb: (plan: Plan | null) => void): Unsubscribe {
  const path = `plans/${planId}`;
  return onSnapshot(
    doc(requireDb(), 'plans', planId),
    (snap) => {
      if (!snap.exists()) {
        cb(null);
        return;
      }
      cb({ id: snap.id, ...(snap.data() as Omit<Plan, 'id'>) });
    },
    (err) => handleFirestoreError(err, OperationType.GET, path)
  );
}

export function subscribeSubscriptions(
  cb: (subs: SubscriptionPayment[]) => void,
  restaurantId?: string
): Unsubscribe {
  const path = 'subscriptions';
  const q = restaurantId
    ? query(collection(requireDb(), path), where('restaurantId', '==', restaurantId))
    : collection(requireDb(), path);
  return onSnapshot(
    q,
    (snap) => {
      cb(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SubscriptionPayment, 'id'>) })));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export function subscribeAuditLogs(
  cb: (logs: AuditLog[]) => void,
  restaurantId?: string
): Unsubscribe {
  const path = 'auditLog';
  const q = restaurantId
    ? query(collection(requireDb(), path), where('restaurantId', '==', restaurantId))
    : collection(requireDb(), path);
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AuditLog, 'id'>) }));
      list.sort((a, b) => timestampToMillis(b.createdAt) - timestampToMillis(a.createdAt));
      cb(list.slice(0, 100));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

// -----------------------------------------------------------------------------
// Audit Logger
// -----------------------------------------------------------------------------

export async function writeAuditLog(entry: {
  restaurantId: string;
  action: string;
  target: string;
  details: string;
  actorName?: string;
  actorRole?: string;
}): Promise<void> {
  const uid = requireAuth().currentUser?.uid;
  if (!uid) return;
  const logRef = doc(collection(requireDb(), 'auditLog'));
  try {
    await setDoc(logRef, {
      restaurantId: entry.restaurantId.slice(0, 128),
      actorUid: uid,
      actorName: (entry.actorName || requireAuth().currentUser?.email || 'Staff').slice(0, 100),
      actorRole: (entry.actorRole || 'staff').slice(0, 30),
      action: entry.action.slice(0, 100),
      target: entry.target.slice(0, 120),
      details: entry.details.slice(0, 400),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `auditLog/${logRef.id}`);
  }
}

// -----------------------------------------------------------------------------
// Customer & Waiter Order Creation (Transactional daily counter + availability)
// -----------------------------------------------------------------------------

const activeIdempotencyInFlight = new Set<string>();

export async function placeOrder(params: {
  restaurantId: string;
  tableId: string;
  tableLabel: string;
  sessionId: string;
  items: OrderItem[];
  kitchenNote: string;
  source: OrderSource;
  orderType?: OrderType;
  customerName?: string;
  customerPhone?: string;
  deliveryAddress?: string;
  idempotencyKey?: string;
  guests?: number;
}): Promise<string> {
  const uid = requireAuth().currentUser?.uid;
  if (!uid) throw new Error('Authentication session is required to place an order.');
  if (params.items.length === 0) throw new Error('Cannot place an empty order.');
  assertOrderLineItemLimit(params.items);

  const resolvedOrderType: OrderType = params.orderType || 'dine_in';
  const safeIdempotency = normalizeOrderIdempotencyKey(params.idempotencyKey) || '';
  if (safeIdempotency && activeIdempotencyInFlight.has(safeIdempotency)) {
    throw new Error('Order submission is already in progress.');
  }

  // Client rate-limit guard for QR spam prevention
  if (params.source === 'qr') {
    const rlKey = STORAGE_KEYS.lastOrder(params.restaurantId, params.sessionId);
    const lastTs = Number(localStorage.getItem(rlKey) || '0');
    if (Date.now() - lastTs < 4000) {
      throw new Error('Please wait a few seconds before placing another order.');
    }
    localStorage.setItem(rlKey, String(Date.now()));
  }

  if (safeIdempotency) activeIdempotencyInFlight.add(safeIdempotency);

  const dateKey = todayDateKey();
  const monthKey = `m_${dateKey.slice(0, 7)}`;
  const counterId = sanitizeId(`${params.restaurantId}_${dateKey}`);
  const monthlyCounterId = sanitizeId(`${params.restaurantId}_${monthKey}`);
  const counterRef = doc(requireDb(), 'counters', counterId);
  const monthlyCounterRef = doc(requireDb(), 'counters', monthlyCounterId);
  const restRef = doc(requireDb(), 'restaurants', params.restaurantId);
  const tableRef = doc(requireDb(), 'tables', params.tableId);
  const orderRef = safeIdempotency
    ? doc(requireDb(), 'orders', safeIdempotency)
    : doc(collection(requireDb(), 'orders'));

  try {
    await runTransaction(requireDb(), async (tx) => {
      // 1. Perform ALL reads before any writes
      const restSnap = await tx.get(restRef);
      if (!restSnap.exists()) throw new Error('Restaurant not found.');
      const rest = restSnap.data() as Restaurant;
      if (rest.status !== 'active') throw new Error('This menu is temporarily unavailable.');

      if (
        rest.subscriptionStatus === 'expired' ||
        rest.subscriptionStatus === 'suspended' ||
        (rest.graceUntilMs && rest.graceUntilMs > 0 && Date.now() > rest.graceUntilMs)
      ) {
        throw new Error('Restaurant subscription has expired. Please renew to accept orders.');
      }
      if (params.source === 'qr' && !rest.orderingEnabled) {
        throw new Error('QR ordering is temporarily disabled.');
      }

      const planRef = doc(requireDb(), 'plans', rest.planId);
      const [planSnap, tableSnap, counterSnap, monthlySnap] = await Promise.all([
        tx.get(planRef),
        tx.get(tableRef),
        tx.get(counterRef),
        tx.get(monthlyCounterRef),
      ]);

      const orderItems = params.items;
      const menuSnaps = await Promise.all(
        orderItems.map((item) => tx.get(doc(requireDb(), 'menuItems', item.menuItemId)))
      );

      if (resolvedOrderType === 'dine_in') {
        if (!tableSnap.exists()) throw new Error('Selected dining table not found.');
        const tData = tableSnap.data() as DiningTable;
        if (tData.restaurantId !== params.restaurantId) {
          throw new Error('Table does not belong to this restaurant.');
        }
      }

      const plan = planSnap.exists() ? (planSnap.data() as Plan) : null;
      const currentMonthlySeq = monthlySnap.exists() ? Number(monthlySnap.data().seq || 0) : 0;
      if (plan && currentMonthlySeq >= plan.maxOrdersPerMonth) {
        throw new Error(
          `Monthly order limit (${plan.maxOrdersPerMonth}) reached on ${plan.name} plan. Upgrade plan to continue.`
        );
      }

      // Re-validate live item availability and pricing from Firestore
      const verifiedItems: OrderItem[] = [];
      for (let i = 0; i < orderItems.length; i += 1) {
        const item = orderItems[i];
        const menuSnap = menuSnaps[i];
        if (!menuSnap.exists()) {
          throw new Error(`Item "${item.nameEn}" is no longer on the menu.`);
        }
        const menuData = menuSnap.data() as MenuItem;
        if (menuData.restaurantId !== params.restaurantId) {
          throw new Error(`Item "${item.nameEn}" does not belong to this restaurant.`);
        }
        if (!menuData.available) {
          throw new Error(`"${menuData.nameEn}" just went out of stock.`);
        }
        const variantDelta = item.variant
          ? menuData.variants.find((v) => v.name === item.variant)?.priceDelta ?? 0
          : 0;
        const addonsTotal = (item.addons || []).reduce((sum, addonName) => {
          const found = menuData.addons.find((a) => a.name === addonName);
          return sum + (found?.price ?? 0);
        }, 0);
        const authoritativeUnitPrice = Math.max(1, Math.round(menuData.price + variantDelta + addonsTotal));
        verifiedItems.push({
          menuItemId: item.menuItemId,
          nameEn: menuData.nameEn.slice(0, 100),
          nameUr: menuData.nameUr.slice(0, 100),
          price: authoritativeUnitPrice,
          qty: Math.max(1, Math.min(99, Math.round(item.qty))),
          ...(item.variant ? { variant: item.variant.slice(0, 60) } : {}),
          ...(item.addons && item.addons.length > 0 ? { addons: item.addons.slice(0, 10) } : {}),
          ...(item.note ? { note: item.note.slice(0, 160) } : {}),
        });
      }

      const totals = calculateOrderTotals(
        verifiedItems,
        rest.taxRate ?? 16,
        rest.serviceChargePercent ?? 0,
        0
      );

      // 2. Perform ALL writes after reads complete
      const nextSeq = counterSnap.exists() ? Number(counterSnap.data().seq || 0) + 1 : 1;
      if (counterSnap.exists()) {
        tx.update(counterRef, { seq: nextSeq });
      } else {
        tx.set(counterRef, {
          restaurantId: params.restaurantId,
          dateKey,
          seq: 1,
        });
      }

      const nextMonthlySeq = currentMonthlySeq + 1;
      if (monthlySnap.exists()) {
        tx.update(monthlyCounterRef, { seq: nextMonthlySeq });
      } else {
        tx.set(monthlyCounterRef, {
          restaurantId: params.restaurantId,
          dateKey: monthKey,
          seq: 1,
        });
      }

      tx.set(orderRef, {
        restaurantId: params.restaurantId,
        tableId: params.tableId,
        tableLabel: params.tableLabel.slice(0, 20),
        sessionId: params.sessionId.slice(0, 128),
        customerUid: uid,
        orderNumber: nextSeq,
        items: verifiedItems,
        subtotal: totals.subtotal,
        tax: totals.tax,
        serviceCharge: totals.serviceCharge,
        discount: 0,
        total: totals.total,
        kitchenNote: params.kitchenNote.trim().slice(0, 250),
        status: 'received',
        paymentStatus: 'unpaid',
        paymentMethod: 'unpaid',
        source: params.source,
        orderType: resolvedOrderType,
        ...(params.customerName ? { customerName: params.customerName.trim().slice(0, 100) } : {}),
        ...(params.customerPhone ? { customerPhone: params.customerPhone.trim().slice(0, 30) } : {}),
        ...(params.deliveryAddress ? { deliveryAddress: params.deliveryAddress.trim().slice(0, 220) } : {}),
        ...(safeIdempotency ? { idempotencyKey: safeIdempotency } : {}),
        inventoryDeducted: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        receivedAt: serverTimestamp(),
      });

      if (resolvedOrderType === 'dine_in' && tableSnap.exists()) {
        const tableData = tableSnap.data() as DiningTable;
        if (
          tableData.status === 'free' ||
          tableData.activeSessionId === params.sessionId ||
          params.source !== 'qr'
        ) {
          tx.update(tableRef, {
            status: 'occupied',
            guests: Math.max(1, params.guests ?? (tableData.guests || 2)),
            seatedAt: tableData.seatedAt ?? serverTimestamp(),
            activeSessionId: params.sessionId,
          });
        }
      }
    });

    return orderRef.id;
  } catch (err) {
    if (safeIdempotency && (err as { code?: string })?.code === 'permission-denied') {
      const duplicateOrder = await getDoc(orderRef);
      if (duplicateOrder.exists()) {
        const existingOrder = duplicateOrder.data() as Order;
        if (
          existingOrder.idempotencyKey === safeIdempotency &&
          existingOrder.restaurantId === params.restaurantId &&
          existingOrder.customerUid === uid
        ) {
          return orderRef.id;
        }
      }
    }
    if (err instanceof Error && !err.message.includes('permission')) {
      throw err;
    }
    return handleFirestoreError(err, OperationType.CREATE, `orders/${orderRef.id}`);
  } finally {
    if (safeIdempotency) activeIdempotencyInFlight.delete(safeIdempotency);
  }
}

export async function createServiceRequest(params: {
  restaurantId: string;
  tableId: string;
  tableLabel: string;
  sessionId: string;
  type: ServiceRequestType;
}): Promise<void> {
  const uid = requireAuth().currentUser?.uid;
  if (!uid) throw new Error('Customer session not ready.');
  const reqRef = doc(collection(requireDb(), 'serviceRequests'));
  try {
    await setDoc(reqRef, {
      restaurantId: params.restaurantId,
      tableId: params.tableId,
      tableLabel: params.tableLabel.slice(0, 20),
      sessionId: params.sessionId.slice(0, 128),
      customerUid: uid,
      type: params.type,
      status: 'open',
      createdAt: serverTimestamp(),
    });
    if (params.type === 'request_bill') {
      try {
        const tableRef = doc(requireDb(), 'tables', params.tableId);
        const tableSnap = await getDoc(tableRef);
        if (tableSnap.exists()) {
          const tableData = tableSnap.data() as DiningTable;
          if (tableData.status === 'free' || tableData.activeSessionId === params.sessionId) {
            await updateDoc(tableRef, {
              status: 'needs_bill',
              activeSessionId: params.sessionId,
            });
          }
        }
      } catch {
        // Table update is best-effort; service request notification already succeeded
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `serviceRequests/${reqRef.id}`);
  }
}

export async function submitOrderRating(
  orderId: string,
  rating: number,
  ratingComment: string
): Promise<void> {
  const path = `orders/${orderId}`;
  try {
    await updateDoc(doc(requireDb(), 'orders', orderId), {
      rating: Math.max(1, Math.min(5, Math.round(rating))),
      ratingComment: ratingComment.trim().slice(0, 300),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// -----------------------------------------------------------------------------
// Kitchen Operations
// -----------------------------------------------------------------------------

export async function advanceKitchenOrderStatus(
  orderId: string,
  targetStatus: 'preparing' | 'ready'
): Promise<void> {
  const orderRef = doc(requireDb(), 'orders', orderId);
  const uid = requireAuth().currentUser?.uid || 'kitchen';
  const actorName = requireAuth().currentUser?.displayName || requireAuth().currentUser?.email || 'Kitchen Staff';

  try {
    // Pre-fetch candidate recipe docs outside transaction if transitioning to preparing
    const preSnap = targetStatus === 'preparing' ? await getDoc(orderRef) : null;
    const preOrder = preSnap?.exists() ? (preSnap.data() as Order) : null;
    const recipesSnap =
      targetStatus === 'preparing' && preOrder && !preOrder.inventoryDeducted
        ? await getDocs(
            query(collection(requireDb(), 'recipes'), where('restaurantId', '==', preOrder.restaurantId))
          )
        : null;

    await runTransaction(requireDb(), async (tx) => {
      const snap = await tx.get(orderRef);
      if (!snap.exists()) throw new Error('Order not found.');
      const current = snap.data() as Order;
      if (targetStatus === 'preparing' && current.status !== 'received') {
        throw new Error('Order has already moved past Received.');
      }
      if (targetStatus === 'ready' && current.status !== 'preparing') {
        throw new Error('Order must be Preparing before marking Ready.');
      }

      // Compute recipe ingredient deductions when moving received -> preparing once
      const deductions = new Map<string, number>();
      if (targetStatus === 'preparing' && !current.inventoryDeducted && recipesSnap) {
        const recipeByMenuItem = new Map<string, Recipe>();
        for (const d of recipesSnap.docs) {
          const rec = { id: d.id, ...(d.data() as Omit<Recipe, 'id'>) };
          recipeByMenuItem.set(rec.menuItemId, rec);
        }
        for (const item of current.items) {
          const rec = recipeByMenuItem.get(item.menuItemId);
          if (!rec) continue;
          for (const reqIng of rec.ingredients) {
            const need = reqIng.qtyPerServing * item.qty;
            if (need > 0) {
              deductions.set(reqIng.ingredientId, (deductions.get(reqIng.ingredientId) || 0) + need);
            }
          }
        }
      }

      // Read ALL referenced ingredient documents BEFORE any tx.update/tx.set
      const ingEntries = [...deductions.entries()];
      const ingSnaps = await Promise.all(
        ingEntries.map(([ingId]) => tx.get(doc(requireDb(), 'ingredients', ingId)))
      );

      // Perform ALL writes
      for (let i = 0; i < ingEntries.length; i += 1) {
        const [ingId, needed] = ingEntries[i];
        const ingSnap = ingSnaps[i];
        if (!ingSnap.exists()) continue;
        const ing = ingSnap.data() as Ingredient;
        if (ing.restaurantId !== current.restaurantId) continue;
        const prevStock = Math.max(0, Number(ing.currentStock || 0));
        const nextStock = Math.max(0, Math.round((prevStock - needed) * 1000) / 1000);
        const actualDelta = Math.round((nextStock - prevStock) * 1000) / 1000;

        tx.update(doc(requireDb(), 'ingredients', ingId), {
          currentStock: nextStock,
          updatedAt: serverTimestamp(),
        });

        const moveRef = doc(collection(requireDb(), 'stockMovements'));
        tx.set(moveRef, {
          restaurantId: current.restaurantId,
          ingredientId: ingId,
          ingredientName: ing.name.slice(0, 100),
          unit: ing.unit,
          type: 'order_deduction',
          qtyDelta: actualDelta,
          previousStock: prevStock,
          newStock: nextStock,
          referenceId: orderId,
          reason: `Order #${current.orderNumber} prep deduction`,
          actorUid: uid,
          actorName: actorName.slice(0, 100),
          createdAt: serverTimestamp(),
        });
      }

      tx.update(orderRef, {
        status: targetStatus,
        ...(targetStatus === 'preparing'
          ? { preparingAt: serverTimestamp(), inventoryDeducted: true }
          : {}),
        ...(targetStatus === 'ready' ? { readyAt: serverTimestamp() } : {}),
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
  }
}

export async function toggleMenuItemAvailability(
  menuItemId: string,
  available: boolean
): Promise<void> {
  const path = `menuItems/${menuItemId}`;
  try {
    await updateDoc(doc(requireDb(), 'menuItems', menuItemId), { available });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// -----------------------------------------------------------------------------
// Waiter Operations
// -----------------------------------------------------------------------------

export async function serveOrder(orderId: string): Promise<void> {
  const orderRef = doc(requireDb(), 'orders', orderId);
  try {
    await runTransaction(requireDb(), async (tx) => {
      const snap = await tx.get(orderRef);
      if (!snap.exists()) throw new Error('Order not found.');
      const current = snap.data() as Order;
      if (current.status === 'served' || current.status === 'completed' || current.status === 'cancelled') {
        return;
      }
      tx.update(orderRef, {
        status: 'served',
        servedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
  }
}

export async function resolveServiceRequest(requestId: string): Promise<void> {
  const path = `serviceRequests/${requestId}`;
  try {
    await updateDoc(doc(requireDb(), 'serviceRequests', requestId), {
      status: 'done',
      resolvedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function moveTableOrders(params: {
  restaurantId: string;
  fromTable: DiningTable;
  toTable: DiningTable;
  sessionOrders: Order[];
}): Promise<void> {
  const fromRef = doc(requireDb(), 'tables', params.fromTable.id);
  const toRef = doc(requireDb(), 'tables', params.toTable.id);
  try {
    await runTransaction(requireDb(), async (tx) => {
      const [fromSnap, toSnap, ...orderSnaps] = await Promise.all([
        tx.get(fromRef),
        tx.get(toRef),
        ...params.sessionOrders.map((o) => tx.get(doc(requireDb(), 'orders', o.id))),
      ]);
      if (!fromSnap.exists() || !toSnap.exists()) {
        throw new Error('Source or target table not found.');
      }
      const fromData = fromSnap.data() as DiningTable;
      const toData = toSnap.data() as DiningTable;
      if (
        fromData.restaurantId !== params.restaurantId ||
        toData.restaurantId !== params.restaurantId
      ) {
        throw new Error('Cannot move orders across different restaurants.');
      }
      const nextSessionId =
        toData.activeSessionId || fromData.activeSessionId || `sess-${Date.now()}`;

      for (const orderSnap of orderSnaps) {
        if (!orderSnap.exists()) continue;
        const ord = orderSnap.data() as Order;
        if (ord.status !== 'completed' && ord.status !== 'cancelled') {
          tx.update(orderSnap.ref, {
            tableId: params.toTable.id,
            tableLabel: toData.label,
            updatedAt: serverTimestamp(),
          });
        }
      }
      tx.update(toRef, {
        status: 'occupied',
        guests: Math.max(1, fromData.guests || 2),
        seatedAt: fromData.seatedAt ?? serverTimestamp(),
        activeSessionId: nextSessionId,
      });
      tx.update(fromRef, {
        status: 'free',
        guests: 0,
        seatedAt: null,
        activeSessionId: '',
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'tables/move');
  }
}

export async function applyOrderDiscount(params: {
  order: Order;
  discountRupees: number;
  reason: string;
}): Promise<void> {
  const orderRef = doc(requireDb(), 'orders', params.order.id);
  const restRef = doc(requireDb(), 'restaurants', params.order.restaurantId);
  try {
    await runTransaction(requireDb(), async (tx) => {
      const [orderSnap, restSnap] = await Promise.all([tx.get(orderRef), tx.get(restRef)]);
      if (!orderSnap.exists()) throw new Error('Order not found.');
      const current = orderSnap.data() as Order;
      if (current.paymentStatus === 'paid' || current.status === 'completed' || current.status === 'cancelled') {
        throw new Error('Discounts can only be applied to active unpaid orders.');
      }
      if (restSnap.exists() && !(restSnap.data() as Restaurant).allowWaiterDiscount) {
        throw new Error('Waiter discounts are disabled in restaurant settings.');
      }
      const gross = current.subtotal + current.tax + current.serviceCharge;
      const safeDiscount = Math.min(Math.max(0, Math.round(params.discountRupees)), gross);
      const newTotal = Math.max(0, gross - safeDiscount);
      tx.update(orderRef, {
        discount: safeDiscount,
        discountReason: params.reason.trim().slice(0, 160),
        total: newTotal,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `orders/${params.order.id}`);
  }
}

export async function closeTableAndPay(params: {
  table: DiningTable;
  ordersToClose: Order[];
  paymentMethod: Exclude<PaymentMethod, 'unpaid'>;
  paymentMethodLabel?: string;
  paymentMethodType?: 'cash' | 'digital';
  paidBy?: { uid: string; name: string };
  loyaltyAccountId?: string;
  pointsRedeemed?: number;
  openDrawerId?: string;
}): Promise<void> {
  const tableRef = doc(requireDb(), 'tables', params.table.id);
  const loyaltyRef = params.loyaltyAccountId
    ? doc(requireDb(), 'loyaltyAccounts', params.loyaltyAccountId)
    : null;
  const drawerRef =
    (params.paymentMethodType === 'cash' || params.paymentMethod === 'cash') && params.openDrawerId
      ? doc(requireDb(), 'cashDrawers', params.openDrawerId)
      : null;

  try {
    const totalBill = params.ordersToClose.reduce((s, o) => s + o.total, 0);
    await defaultPaymentProvider.recordPayment({
      orderId: params.ordersToClose.map((o) => o.id).join(','),
      amountRs: totalBill,
      method: params.paymentMethod,
    });

    await runTransaction(requireDb(), async (tx) => {
      const [tableSnap, loyaltySnap, drawerSnap, ...orderSnaps] = await Promise.all([
        tx.get(tableRef),
        loyaltyRef ? tx.get(loyaltyRef) : Promise.resolve(null),
        drawerRef ? tx.get(drawerRef) : Promise.resolve(null),
        ...params.ordersToClose.map((o) => tx.get(doc(requireDb(), 'orders', o.id))),
      ]);

      let settledTotal = 0;
      const activeSnaps: { ref: (typeof orderSnaps)[number]['ref']; data: Order }[] = [];
      for (const snap of orderSnaps) {
        if (!snap.exists()) continue;
        const current = snap.data() as Order;
        if (current.status === 'cancelled' || current.paymentStatus === 'paid') continue;
        settledTotal += current.total;
        activeSnaps.push({ ref: snap.ref, data: current });
      }

      const earnedPoints = Math.floor(settledTotal / 100);
      let firstUpdated = false;

      for (const entry of activeSnaps) {
        tx.update(entry.ref, {
          status: 'completed',
          paymentStatus: 'paid',
          paymentMethod: params.paymentMethod,
          paymentMethodLabel: params.paymentMethodLabel || params.paymentMethod,
          ...(params.paidBy ? { paidByUid: params.paidBy.uid, paidByName: params.paidBy.name, paymentVerifiedAt: serverTimestamp() } : {}),
          completedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          ...(params.loyaltyAccountId && !firstUpdated
            ? {
                loyaltyAccountId: params.loyaltyAccountId,
                loyaltyPointsEarned: earnedPoints,
                loyaltyPointsRedeemed: Math.max(0, Math.round(params.pointsRedeemed || 0)),
              }
            : {}),
        });
        firstUpdated = true;
      }

      if (tableSnap.exists()) {
        tx.update(tableRef, {
          status: 'free',
          guests: 0,
          seatedAt: null,
          activeSessionId: '',
        });
      }

      if (loyaltyRef && loyaltySnap && loyaltySnap.exists() && settledTotal > 0) {
        const acct = loyaltySnap.data() as LoyaltyAccount;
        const redeemed = Math.min(acct.points, Math.max(0, Math.round(params.pointsRedeemed || 0)));
        const earned = Math.floor(settledTotal / 100);
        tx.update(loyaltyRef, {
          points: Math.max(0, acct.points - redeemed + earned),
          totalSpent: acct.totalSpent + settledTotal,
          visits: acct.visits + 1,
          updatedAt: serverTimestamp(),
        });
      }

      if (drawerRef && drawerSnap && drawerSnap.exists() && settledTotal > 0) {
        const drawer = drawerSnap.data() as CashDrawerSession;
        if (drawer.status === 'open') {
          const nextCashSales = drawer.cashSalesRecorded + settledTotal;
          tx.update(drawerRef, {
            cashSalesRecorded: nextCashSales,
            expectedCash: drawer.openingCash + nextCashSales,
          });
        }
      }
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `tables/${params.table.id}/close`);
  }
}

// -----------------------------------------------------------------------------
// Owner Admin CRUD
// -----------------------------------------------------------------------------

export async function saveCategory(
  category: Omit<Category, 'id'> & { id?: string }
): Promise<void> {
  const ref = category.id ? doc(requireDb(), 'categories', category.id) : doc(collection(requireDb(), 'categories'));
  try {
    await setDoc(ref, {
      restaurantId: category.restaurantId,
      nameEn: category.nameEn.trim().slice(0, 80),
      nameUr: category.nameUr.trim().slice(0, 80),
      sortOrder: Math.round(category.sortOrder),
      visible: category.visible,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `categories/${ref.id}`);
  }
}

export async function deleteCategory(categoryId: string): Promise<void> {
  try {
    await deleteDoc(doc(requireDb(), 'categories', categoryId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `categories/${categoryId}`);
  }
}

export async function saveMenuItem(
  item: Omit<MenuItem, 'id'> & { id?: string },
  actor?: UserProfile | null
): Promise<void> {
  const trimmedImage = (item.imageUrl || '').trim();
  if (trimmedImage && !isValidImageUrlInput(trimmedImage)) {
    throw new Error('Dish photo must be an uploaded image or a valid http(s) URL.');
  }
  const db = requireDb();
  const ref = item.id ? doc(db, 'menuItems', item.id) : doc(collection(db, 'menuItems'));
  const menuItemData = {
    restaurantId: item.restaurantId,
    categoryId: item.categoryId,
    nameEn: item.nameEn.trim().slice(0, 100),
    nameUr: item.nameUr.trim().slice(0, 100),
    descriptionEn: item.descriptionEn.trim().slice(0, 220),
    descriptionUr: item.descriptionUr.trim().slice(0, 220),
    price: Math.max(0, Math.round(item.price)),
    ...(trimmedImage ? { imageUrl: trimmedImage.slice(0, MAX_IMAGE_STRING_LENGTH) } : {}),
    popular: item.popular,
    available: item.available,
    prepTimeMin: Math.max(1, Math.min(180, Math.round(item.prepTimeMin))),
    spiceLevel: item.spiceLevel,
    variants: item.variants.slice(0, 10),
    addons: item.addons.slice(0, 10),
    sortOrder: Math.round(item.sortOrder),
  };
  try {
    const batch = writeBatch(db);
    batch.set(ref, menuItemData);

    const auth = actor ? requireAuth() : null;
    const uid = auth?.currentUser?.uid;
    if (actor && uid) {
      const logRef = doc(collection(db, 'auditLog'));
      batch.set(logRef, {
        restaurantId: item.restaurantId.slice(0, 128),
        actorUid: uid,
        actorName: (actor.name || auth.currentUser?.email || 'Staff').slice(0, 100),
        actorRole: (actor.role || 'staff').slice(0, 30),
        action: (item.id ? 'menu_item_updated' : 'menu_item_created').slice(0, 100),
        target: item.nameEn.slice(0, 120),
        details: `Price Rs ${Math.round(item.price)}, available=${item.available}`.slice(0, 400),
        createdAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `menuItems/${ref.id}`);
  }
}

export async function deleteMenuItem(itemId: string): Promise<void> {
  try {
    await deleteDoc(doc(requireDb(), 'menuItems', itemId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `menuItems/${itemId}`);
  }
}

export async function bulkUpdatePrices(
  restaurantId: string,
  items: MenuItem[],
  percentDelta: number,
  actor?: UserProfile | null
): Promise<void> {
  try {
    const batch = writeBatch(requireDb());
    for (const item of items) {
      const nextPrice = Math.max(10, Math.round((item.price * (100 + percentDelta)) / 100));
      batch.update(doc(requireDb(), 'menuItems', item.id), { price: nextPrice });
    }
    await batch.commit();
    if (actor) {
      await writeAuditLog({
        restaurantId,
        action: 'bulk_price_update',
        target: `${items.length} menu items`,
        details: `Adjusted prices by ${percentDelta > 0 ? '+' : ''}${percentDelta}%`,
        actorName: actor.name,
        actorRole: actor.role,
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'menuItems/bulk');
  }
}

export async function createTable(params: {
  restaurantId: string;
  restaurantSlug: string;
  label: string;
  seats: number;
  skipLimitCheck?: boolean;
}): Promise<void> {
  const safeLabel = params.label.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (!safeLabel) throw new Error('Enter a valid table label (letters/numbers only).');
  const id = sanitizeId(`${params.restaurantId}_${safeLabel}`);
  try {
    if (!params.skipLimitCheck) {
      const restSnap = await getDoc(doc(requireDb(), 'restaurants', params.restaurantId));
      if (restSnap.exists()) {
        const rest = restSnap.data() as Restaurant;
        const [planSnap, existingTablesSnap] = await Promise.all([
          getDoc(doc(requireDb(), 'plans', rest.planId)),
          getDocs(query(collection(requireDb(), 'tables'), where('restaurantId', '==', params.restaurantId))),
        ]);
        if (planSnap.exists()) {
          const maxTables = (planSnap.data() as Plan).maxTables;
          if (existingTablesSnap.size >= maxTables) {
            throw new Error(`Plan limit reached (${maxTables} tables). Upgrade plan to add more.`);
          }
        }
      }
    }
    await setDoc(doc(requireDb(), 'tables', id), {
      restaurantId: params.restaurantId,
      label: safeLabel.slice(0, 20),
      seats: Math.max(1, Math.min(30, Math.round(params.seats))),
      status: 'free',
      guests: 0,
      seatedAt: null,
      activeSessionId: '',
      qrUrl: buildTableQrUrl(params.restaurantSlug, safeLabel),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `tables/${id}`);
  }
}

export async function deleteTable(tableId: string): Promise<void> {
  try {
    await deleteDoc(doc(requireDb(), 'tables', tableId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `tables/${tableId}`);
  }
}

export async function inviteStaffAccount(params: {
  restaurantId: string;
  name: string;
  email: string;
  password: string;
  role: Extract<UserRole, 'kitchen' | 'waiter' | 'cashier'>;
  actor?: UserProfile | null;
}): Promise<{ verificationSent: boolean }> {
  // Check plan staff quota before creating Firebase Auth account
  const restSnap = await getDoc(doc(requireDb(), 'restaurants', params.restaurantId));
  if (restSnap.exists()) {
    const rest = restSnap.data() as Restaurant;
    const [planSnap, existingStaffSnap] = await Promise.all([
      getDoc(doc(requireDb(), 'plans', rest.planId)),
      getDocs(query(collection(requireDb(), 'users'), where('restaurantId', '==', params.restaurantId))),
    ]);
    if (planSnap.exists()) {
      const maxStaff = (planSnap.data() as Plan).maxStaff;
      if (existingStaffSnap.size >= maxStaff) {
        throw new Error(`Plan staff limit reached (${maxStaff} accounts). Upgrade plan to invite more.`);
      }
    }
  }

  const cleanName = params.name.trim();
  const cleanEmail = params.email.trim().toLowerCase();
  if (!cleanName) throw new Error('Enter the staff member name.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new Error('Enter a valid staff email address.');
  }
  if (params.password.length < 6) {
    throw new Error('Temporary password must be at least 6 characters.');
  }

  let createdUid = '';
  try {
    const { verificationSent } = await createStaffAuthAccount(
      cleanEmail,
      params.password,
      async (uid) => {
        createdUid = uid;
        await setDoc(doc(requireDb(), 'users', uid), {
          uid,
          name: cleanName.slice(0, 100),
          email: cleanEmail.slice(0, 150),
          role: params.role,
          restaurantId: params.restaurantId,
          active: true,
          emailVerified: false,
          createdAt: serverTimestamp(),
        });
      }
    );
    if (params.actor) {
      await writeAuditLog({
        restaurantId: params.restaurantId,
        action: 'staff_created',
        target: cleanEmail,
        details: `Created ${params.role} account for ${cleanName}`,
        actorName: params.actor.name,
        actorRole: params.actor.role,
      });
    }
    return { verificationSent };
  } catch (err) {
    const authMsg = formatFirebaseAuthError(err, 'staff');
    if (authMsg) {
      throw new Error(authMsg);
    }
    handleFirestoreError(err, OperationType.CREATE, `users/${createdUid || 'new'}`);
  }
}

export async function updateStaffMember(
  user: UserProfile,
  updates: Partial<Pick<UserProfile, 'name' | 'role' | 'active'>>,
  actor?: UserProfile | null
): Promise<void> {
  const path = `users/${user.uid}`;
  try {
    await updateDoc(doc(requireDb(), 'users', user.uid), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
    if (actor) {
      await writeAuditLog({
        restaurantId: user.restaurantId,
        action: 'staff_updated',
        target: user.email,
        details: `Updated ${JSON.stringify(updates)}`,
        actorName: actor.name,
        actorRole: actor.role,
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function triggerStaffPasswordReset(email: string): Promise<void> {
  try {
    await sendPasswordResetEmail(requireAuth(), email.trim());
  } catch (err) {
    const authMsg = formatFirebaseAuthError(err, 'signin');
    if (authMsg) throw new Error(authMsg);
    throw err;
  }
}

export async function cancelOrderWithAudit(params: {
  order: Order;
  reason: string;
  actor: UserProfile;
}): Promise<void> {
  const path = `orders/${params.order.id}`;
  try {
    await updateDoc(doc(requireDb(), 'orders', params.order.id), {
      status: 'cancelled',
      cancelledBy: `${params.actor.name} (${params.actor.role})`.slice(0, 100),
      cancelReason: params.reason.trim().slice(0, 200),
      cancelledAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog({
      restaurantId: params.order.restaurantId,
      action: 'order_cancelled',
      target: `Order #${params.order.orderNumber}`,
      details: `Reason: ${params.reason}`,
      actorName: params.actor.name,
      actorRole: params.actor.role,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateRestaurantPaymentSettings(
  restaurantId: string,
  methods: PaymentMethodConfig[]
): Promise<void> {
  if (methods.length < 1 || methods.length > 20) {
    throw new Error('Configure between 1 and 20 payment methods.');
  }
  if (!methods.some((method) => method.enabled)) {
    throw new Error('Enable at least one payment method.');
  }
  const totalQrChars = methods.reduce((sum, method) => sum + (method.qrImageUrl || '').length, 0);
  if (totalQrChars > 400000) {
    throw new Error('Combined payment QR images are too large. Use smaller QR images.');
  }
  const ids = new Set<string>();
  const cleanMethods = methods.map((method) => {
    const id = String(method.id || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '-').slice(0, 48);
    const label = String(method.label || '').trim().slice(0, 40);
    if (!id || !label || ids.has(id)) throw new Error('Each payment method needs a unique ID and name.');
    ids.add(id);
    const qrImageUrl = (method.qrImageUrl || '').trim();
    if (qrImageUrl && !isValidImageUrlInput(qrImageUrl)) {
      throw new Error('Payment QR must be an uploaded image or a valid http(s) URL.');
    }
    return {
      ...method,
      id,
      label,
      accountTitle: (method.accountTitle || '').slice(0, 100),
      accountNumber: (method.accountNumber || '').slice(0, 100),
      iban: (method.iban || '').slice(0, 100),
      instructions: (method.instructions || '').slice(0, 240),
      qrImageUrl: qrImageUrl.slice(0, MAX_IMAGE_STRING_LENGTH),
    };
  });
  const path = `restaurantPaymentSettings/${restaurantId}`;
  try {
    await setDoc(doc(requireDb(), 'restaurantPaymentSettings', restaurantId), {
      restaurantId,
      paymentMethods: cleanMethods,
      updatedAt: serverTimestamp(),
    }, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateRestaurantSettings(
  restaurantId: string,
  updates: Partial<
    Pick<
      Restaurant,
      | 'name'
      | 'logoUrl'
      | 'address'
      | 'city'
      | 'phone'
      | 'openingHours'
      | 'taxRate'
      | 'serviceChargePercent'
      | 'targetPrepTimeMin'
      | 'receiptFooter'
      | 'orderingEnabled'
      | 'ratingsEnabled'
      | 'defaultLang'
      | 'allowWaiterDiscount'
    >
  >
): Promise<void> {
  const path = `restaurants/${restaurantId}`;
  const cleanUpdates = { ...updates };
  if ('logoUrl' in cleanUpdates) {
    const trimmedLogo = (cleanUpdates.logoUrl || '').trim();
    if (trimmedLogo && !isValidImageUrlInput(trimmedLogo)) {
      throw new Error('Restaurant logo must be an uploaded image or a valid http(s) URL.');
    }
    cleanUpdates.logoUrl = trimmedLogo.slice(0, MAX_IMAGE_STRING_LENGTH);
  }
  try {
    await updateDoc(doc(requireDb(), 'restaurants', restaurantId), {
      ...cleanUpdates,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// -----------------------------------------------------------------------------
// Super Admin CRUD
// -----------------------------------------------------------------------------

export async function createRestaurantWithOwner(params: {
  name: string;
  slug: string;
  logoUrl?: string;
  address: string;
  city: string;
  phone: string;
  openingHours: string;
  planId: string;
  ownerName: string;
  ownerEmail: string;
  ownerPassword: string;
  billingCycle?: BillingCycle;
  actor?: UserProfile | null;
}): Promise<string> {
  const trimmedLogo = (params.logoUrl || '').trim();
  if (trimmedLogo && !isValidImageUrlInput(trimmedLogo)) {
    throw new Error('Restaurant logo must be an uploaded image or a valid http(s) URL.');
  }
  const cleanRestName = params.name.trim();
  const cleanOwnerName = params.ownerName.trim();
  const cleanOwnerEmail = params.ownerEmail.trim().toLowerCase();
  if (!cleanRestName) {
    throw new Error('Enter a restaurant branch name.');
  }
  const cleanSlug = params.slug
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-|-$/g, '');
  if (!cleanSlug) {
    throw new Error('Enter a valid branch slug (letters and numbers only).');
  }
  if (!cleanOwnerName) {
    throw new Error('Enter the owner name.');
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanOwnerEmail)) {
    throw new Error('Enter a valid owner email address.');
  }
  if (params.ownerPassword.length < 6) {
    throw new Error('Owner initial password must be at least 6 characters.');
  }

  const existingSlugSnap = await getDocs(
    query(collection(requireDb(), 'restaurants'), where('slug', '==', cleanSlug.slice(0, 80)), limit(1))
  );
  if (!existingSlugSnap.empty) {
    throw new Error(`Branch slug "${cleanSlug}" is already in use. Choose a different slug.`);
  }

  const restId = sanitizeId(`rest_${cleanSlug}_${Date.now().toString(36)}`);
  const restRef = doc(requireDb(), 'restaurants', restId);
  const cycle: BillingCycle = params.billingCycle || 'monthly';

  try {
    const planSnap = await getDoc(doc(requireDb(), 'plans', params.planId));
    const plan = planSnap.exists() ? (planSnap.data() as Plan) : null;
    const graceDays = plan?.gracePeriodDays ?? 7;
    const now = Date.now();
    const monthlyPrice = plan?.priceMonthly ?? 9999;
    const amount =
      cycle === 'yearly'
        ? plan?.priceYearly ?? monthlyPrice * 10
        : monthlyPrice;
    const isFree = amount === 0;
    const durationMs = (isFree ? 3650 : cycle === 'yearly' ? 365 : 30) * 86400000;
    const expiresAtMs = now + durationMs;
    const graceUntilMs = expiresAtMs + graceDays * 86400000;

    await createStaffAuthAccount(
      cleanOwnerEmail,
      params.ownerPassword,
      async (ownerUid) => {
        await setDoc(restRef, {
          name: cleanRestName.slice(0, 120),
          slug: cleanSlug.slice(0, 80),
          logoUrl: trimmedLogo.slice(0, MAX_IMAGE_STRING_LENGTH),
          address: params.address.trim().slice(0, 200),
          city: params.city.trim().slice(0, 80),
          phone: params.phone.trim().slice(0, 30),
          openingHours: params.openingHours.trim().slice(0, 80),
          currency: 'Rs',
          taxRate: 16,
          serviceChargePercent: 0,
          targetPrepTimeMin: 15,
          receiptFooter: 'Shukriya! Visit again.',
          orderingEnabled: true,
          ratingsEnabled: true,
          defaultLang: 'en',
          allowWaiterDiscount: true,
          planId: params.planId,
          status: 'active',
          ownerUid,
          ratingCount: 0,
          billingCycle: cycle,
          subscriptionStatus: isFree ? 'active' : 'trialing',
          subscriptionExpiresAtMs: expiresAtMs,
          graceUntilMs,
          createdAt: serverTimestamp(),
        });

        await setDoc(doc(requireDb(), 'users', ownerUid), {
          uid: ownerUid,
          name: cleanOwnerName.slice(0, 100),
          email: cleanOwnerEmail.slice(0, 150),
          role: 'owner',
          restaurantId: restId,
          active: true,
          emailVerified: false,
          createdAt: serverTimestamp(),
        });
      }
    );

    const subRef = doc(collection(requireDb(), 'subscriptions'));
    await setDoc(subRef, {
      restaurantId: restId,
      restaurantName: cleanRestName.slice(0, 120),
      planId: params.planId,
      planName: plan?.name || 'Pro',
      amount: Math.max(0, Math.round(amount)),
      billingCycle: cycle,
      period: todayDateKey().slice(0, 7),
      status: isFree ? 'paid' : 'due',
      dueDate: todayDateKey(),
      ...(isFree
        ? {
            paymentMethod: 'free_ad_supported',
            verifiedBy: 'Free Plan',
            paidAt: serverTimestamp(),
          }
        : {}),
    });

    await createTable({
      restaurantId: restId,
      restaurantSlug: cleanSlug,
      label: 'T01',
      seats: 4,
      skipLimitCheck: true,
    });

    if (params.actor) {
      await writeAuditLog({
        restaurantId: 'platform',
        action: 'restaurant_created',
        target: cleanRestName,
        details: `Created branch in ${params.city} on ${plan?.name || params.planId} (${cycle}) plan`,
        actorName: params.actor.name,
        actorRole: params.actor.role,
      });
    }
    return restId;
  } catch (err) {
    const authMsg = formatFirebaseAuthError(err, 'owner');
    if (authMsg) {
      throw new Error(authMsg);
    }
    handleFirestoreError(err, OperationType.CREATE, `restaurants/${restId}`);
  }
}

export async function toggleRestaurantStatus(
  restaurant: Restaurant,
  nextStatus: 'active' | 'paused' | 'suspended',
  actor?: UserProfile | null
): Promise<void> {
  const path = `restaurants/${restaurant.id}`;
  try {
    await updateDoc(doc(requireDb(), 'restaurants', restaurant.id), {
      status: nextStatus,
      subscriptionStatus: nextStatus === 'suspended' ? 'suspended' : 'active',
      updatedAt: serverTimestamp(),
    });
    if (actor) {
      await writeAuditLog({
        restaurantId: restaurant.id,
        action: nextStatus === 'active' ? 'restaurant_resumed' : 'restaurant_suspended',
        target: restaurant.name,
        details: `Status set to ${nextStatus}`,
        actorName: actor.name,
        actorRole: actor.role,
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateRestaurantPlan(
  restaurantId: string,
  planId: string
): Promise<void> {
  const path = `restaurants/${restaurantId}`;
  try {
    await updateDoc(doc(requireDb(), 'restaurants', restaurantId), {
      planId,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteRestaurant(restaurantId: string): Promise<void> {
  try {
    await deleteDoc(doc(requireDb(), 'restaurants', restaurantId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `restaurants/${restaurantId}`);
  }
}

export async function savePlan(plan: Plan): Promise<void> {
  const safePlanId = sanitizeId(plan.id || `plan_${Date.now().toString(36)}`);
  const path = `plans/${safePlanId}`;
  try {
    await setDoc(doc(requireDb(), 'plans', safePlanId), {
      name: plan.name.trim().slice(0, 60),
      priceMonthly: Math.max(0, Math.round(plan.priceMonthly)),
      priceYearly: Math.max(
        0,
        Math.round(plan.priceYearly ?? plan.priceMonthly * 10)
      ),
      gracePeriodDays: Math.max(0, Math.min(90, Math.round(plan.gracePeriodDays ?? 7))),
      features: plan.features.slice(0, 15),
      maxTables: Math.max(1, Math.round(plan.maxTables)),
      maxStaff: Math.max(1, Math.round(plan.maxStaff)),
      maxOrdersPerMonth: Math.max(1, Math.round(plan.maxOrdersPerMonth)),
      hasKitchenDisplay: Boolean(plan.hasKitchenDisplay),
      hasWaiterDashboard: Boolean(plan.hasWaiterDashboard),
      hasReports: Boolean(plan.hasReports),
      hasInventory: plan.hasInventory ?? false,
      hasDelivery: plan.hasDelivery ?? false,
      hasReservations: plan.hasReservations ?? false,
      hasLoyalty: plan.hasLoyalty ?? false,
      showAds: plan.showAds ?? plan.priceMonthly === 0,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function updateRestaurantFeatureOverrides(
  restaurant: Restaurant,
  featureOverrides: Partial<PlanFeatureFlags>,
  actor?: UserProfile | null
): Promise<void> {
  const path = `restaurants/${restaurant.id}`;
  const cleanOverrides: Partial<PlanFeatureFlags> = {};
  for (const key of PLAN_FEATURE_KEYS) {
    if (typeof featureOverrides[key] === 'boolean') {
      cleanOverrides[key] = featureOverrides[key];
    }
  }
  try {
    await updateDoc(doc(requireDb(), 'restaurants', restaurant.id), {
      featureOverrides: cleanOverrides,
      updatedAt: serverTimestamp(),
    });
    if (actor) {
      await writeAuditLog({
        restaurantId: restaurant.id,
        action: 'restaurant_features_updated',
        target: restaurant.name,
        details: `Updated feature overrides: ${JSON.stringify(cleanOverrides)}`,
        actorName: actor.name,
        actorRole: actor.role,
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function markSubscriptionPaid(
  sub: SubscriptionPayment,
  actor?: UserProfile | null
): Promise<void> {
  const path = `subscriptions/${sub.id}`;
  try {
    await updateDoc(doc(requireDb(), 'subscriptions', sub.id), {
      status: 'paid',
      verifiedBy: actor?.name || 'Super Admin',
      paidAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function renewRestaurantSubscription(params: {
  restaurant: Restaurant;
  plan: Plan;
  billingCycle: BillingCycle;
  paymentMethod: string;
  referenceNote: string;
  actor: UserProfile;
}): Promise<void> {
  const restRef = doc(requireDb(), 'restaurants', params.restaurant.id);
  const subRef = doc(collection(requireDb(), 'subscriptions'));
  const amount =
    params.billingCycle === 'yearly'
      ? params.plan.priceYearly ?? params.plan.priceMonthly * 10
      : params.plan.priceMonthly;
  const isFree = amount === 0;
  const durationDays = isFree ? 3650 : params.billingCycle === 'yearly' ? 365 : 30;
  const graceDays = params.plan.gracePeriodDays ?? 7;
  const baseMs = Math.max(Date.now(), params.restaurant.subscriptionExpiresAtMs || 0);
  const nextExpiryMs = baseMs + durationDays * 86400000;
  const nextGraceMs = nextExpiryMs + graceDays * 86400000;

  try {
    await runTransaction(requireDb(), async (tx) => {
      tx.update(restRef, {
        planId: params.plan.id,
        billingCycle: params.billingCycle,
        status: 'active',
        subscriptionStatus: 'active',
        subscriptionExpiresAtMs: nextExpiryMs,
        graceUntilMs: nextGraceMs,
        updatedAt: serverTimestamp(),
      });

      tx.set(subRef, {
        restaurantId: params.restaurant.id,
        restaurantName: params.restaurant.name.slice(0, 120),
        planId: params.plan.id,
        planName: params.plan.name.slice(0, 60),
        amount: Math.max(0, Math.round(amount)),
        billingCycle: params.billingCycle,
        period: todayDateKey().slice(0, 7),
        status: 'paid',
        dueDate: todayDateKey(),
        paymentMethod: (isFree ? 'free_ad_supported' : params.paymentMethod).trim().slice(0, 40),
        referenceNote: params.referenceNote.trim().slice(0, 160),
        verifiedBy: params.actor.name.slice(0, 100),
        paidAt: serverTimestamp(),
      });
    });

    await writeAuditLog({
      restaurantId: params.restaurant.id,
      action: 'subscription_renewed',
      target: params.restaurant.name,
      details: `Renewed ${params.plan.name} (${params.billingCycle}) Rs ${amount} via ${params.paymentMethod}`,
      actorName: params.actor.name,
      actorRole: params.actor.role,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `restaurants/${params.restaurant.id}`);
  }
}

export async function autoPauseOverdueRestaurants(
  subscriptions: SubscriptionPayment[],
  restaurants: Restaurant[],
  actor?: UserProfile | null
): Promise<number> {
  const overdueRestIds = new Set(
    subscriptions
      .filter((s) => s.status === 'overdue' && s.amount > 0)
      .map((s) => s.restaurantId)
  );
  const now = Date.now();
  let pausedCount = 0;
  for (const r of restaurants) {
    const pastGrace = Boolean(r.graceUntilMs && r.graceUntilMs > 0 && now > r.graceUntilMs);
    if ((overdueRestIds.has(r.id) || pastGrace) && r.status === 'active') {
      await toggleRestaurantStatus(r, 'suspended', actor);
      pausedCount += 1;
    }
  }
  return pausedCount;
}

// -----------------------------------------------------------------------------
// Platform Brand Ads (Free Plan Monetization)
// -----------------------------------------------------------------------------

export function subscribeBrandAds(cb: (ads: BrandAd[]) => void): Unsubscribe {
  const path = 'brandAds';
  return onSnapshot(
    collection(requireDb(), path),
    (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BrandAd, 'id'>) }));
      list.sort((a, b) => timestampToMillis(b.createdAt) - timestampToMillis(a.createdAt));
      cb(list);
    },
    (err) => {
      if (isTransientFirestoreOfflineError(err)) return;
      handleFirestoreError(err, OperationType.LIST, path);
    }
  );
}

export function subscribeActiveBrandAds(cb: (ads: BrandAd[]) => void): Unsubscribe {
  const path = 'brandAds';
  const q = query(collection(requireDb(), path), where('active', '==', true));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BrandAd, 'id'>) }));
      list.sort((a, b) => timestampToMillis(b.createdAt) - timestampToMillis(a.createdAt));
      cb(list);
    },
    (err) => {
      if (isTransientFirestoreOfflineError(err)) return;
      // Non-fatal fallback for storefront ads so menu ordering is never disrupted
    }
  );
}

export async function saveBrandAd(
  ad: {
    id?: string;
    brandName: string;
    title: string;
    tagline: string;
    ctaLabel: string;
    targetUrl: string;
    imageUrl?: string;
    placement: BrandAdPlacement;
    monthlyRateRs: number;
    active: boolean;
  },
  actor?: UserProfile | null
): Promise<void> {
  const cleanUrl = ad.targetUrl.trim();
  if (!isValidHttpUrl(cleanUrl)) {
    throw new Error('Destination link must start with https:// or http://.');
  }
  const trimmedImg = (ad.imageUrl || '').trim();
  if (trimmedImg && !isValidImageUrlInput(trimmedImg)) {
    throw new Error('Ad banner image must be an uploaded image or a valid http(s) URL.');
  }
  const ref = ad.id ? doc(requireDb(), 'brandAds', ad.id) : doc(collection(requireDb(), 'brandAds'));
  const path = `brandAds/${ref.id}`;
  try {
    if (ad.id) {
      await updateDoc(ref, {
        brandName: ad.brandName.trim().slice(0, 80),
        title: ad.title.trim().slice(0, 120),
        tagline: ad.tagline.trim().slice(0, 200),
        ctaLabel: ad.ctaLabel.trim().slice(0, 40),
        targetUrl: cleanUrl.slice(0, 300),
        imageUrl: trimmedImg.slice(0, MAX_IMAGE_STRING_LENGTH),
        placement: ad.placement,
        monthlyRateRs: Math.max(0, Math.round(ad.monthlyRateRs)),
        active: Boolean(ad.active),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        brandName: ad.brandName.trim().slice(0, 80),
        title: ad.title.trim().slice(0, 120),
        tagline: ad.tagline.trim().slice(0, 200),
        ctaLabel: ad.ctaLabel.trim().slice(0, 40),
        targetUrl: cleanUrl.slice(0, 300),
        imageUrl: trimmedImg.slice(0, MAX_IMAGE_STRING_LENGTH),
        placement: ad.placement,
        monthlyRateRs: Math.max(0, Math.round(ad.monthlyRateRs)),
        active: Boolean(ad.active),
        impressions: 0,
        clicks: 0,
        createdAt: serverTimestamp(),
      });
    }
    if (actor) {
      await writeAuditLog({
        restaurantId: 'platform',
        action: ad.id ? 'brand_ad_updated' : 'brand_ad_created',
        target: ad.brandName,
        details: `${ad.title} · Rs ${Math.round(ad.monthlyRateRs)}/mo · active=${ad.active}`,
        actorName: actor.name,
        actorRole: actor.role,
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteBrandAd(adId: string): Promise<void> {
  try {
    await deleteDoc(doc(requireDb(), 'brandAds', adId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `brandAds/${adId}`);
  }
}

export async function recordBrandAdImpression(adId: string): Promise<void> {
  if (!requireAuth().currentUser) return;
  try {
    await updateDoc(doc(requireDb(), 'brandAds', adId), {
      impressions: increment(1),
    });
  } catch {
    // Non-blocking metrics counter
  }
}

export async function recordBrandAdClick(adId: string): Promise<void> {
  if (!requireAuth().currentUser) return;
  try {
    await updateDoc(doc(requireDb(), 'brandAds', adId), {
      clicks: increment(1),
    });
  } catch {
    // Non-blocking metrics counter
  }
}

export async function checkRestaurantExists(): Promise<boolean> {
  const snap = await getDocs(query(collection(requireDb(), 'restaurants'), limit(1)));
  return !snap.empty;
}
