import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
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
  auth,
  createStaffAuthAccount,
  db,
  isTransientFirestoreOfflineError,
} from '../lib/firebase';
import { handleFirestoreError, OperationType } from '../lib/firestoreError';
import { calculateOrderTotals } from '../lib/pricing';
import { STORAGE_KEYS } from '../lib/mock';
import { defaultPaymentProvider } from '../lib/paymentProvider';
import type {
  AuditLog,
  Category,
  DiningTable,
  MenuItem,
  Order,
  OrderItem,
  OrderStatus,
  PaymentMethod,
  Plan,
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
  cb: (restaurant: Restaurant | null) => void
): Unsubscribe {
  const path = 'restaurants';
  const q = query(collection(db, path), where('slug', '==', slug), limit(1));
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
    doc(db, 'restaurants', restaurantId),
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

export function subscribeAllRestaurants(cb: (items: Restaurant[]) => void): Unsubscribe {
  const path = 'restaurants';
  return onSnapshot(
    query(collection(db, path), orderBy('name', 'asc')),
    (snap) => {
      cb(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Restaurant, 'id'>) })));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export function subscribeCategories(
  restaurantId: string,
  cb: (items: Category[]) => void
): Unsubscribe {
  const path = 'categories';
  const q = query(collection(db, path), where('restaurantId', '==', restaurantId));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Category, 'id'>) }));
      list.sort((a, b) => a.sortOrder - b.sortOrder);
      cb(list);
    },
    (err) => {
      if (isTransientFirestoreOfflineError(err)) return;
      handleFirestoreError(err, OperationType.LIST, path);
    }
  );
}

export function subscribeMenuItems(
  restaurantId: string,
  cb: (items: MenuItem[]) => void
): Unsubscribe {
  const path = 'menuItems';
  const q = query(collection(db, path), where('restaurantId', '==', restaurantId));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MenuItem, 'id'>) }));
      list.sort((a, b) => a.sortOrder - b.sortOrder);
      cb(list);
    },
    (err) => {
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
  const q = query(collection(db, path), where('restaurantId', '==', restaurantId));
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
  cb: (table: DiningTable | null) => void
): Unsubscribe {
  const path = 'tables';
  const q = query(
    collection(db, path),
    where('restaurantId', '==', restaurantId),
    where('label', '==', label),
    limit(1)
  );
  return onSnapshot(
    q,
    (snap) => {
      if (snap.empty) {
        cb(null);
        return;
      }
      const d = snap.docs[0];
      cb({ id: d.id, ...(d.data() as Omit<DiningTable, 'id'>) });
    },
    (err) => {
      if (isTransientFirestoreOfflineError(err)) return;
      handleFirestoreError(err, OperationType.LIST, path);
    }
  );
}

export function subscribeCustomerOrders(
  restaurantId: string,
  customerUid: string,
  cb: (orders: Order[]) => void
): Unsubscribe {
  const path = 'orders';
  const q = query(
    collection(db, path),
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
      if (isTransientFirestoreOfflineError(err)) return;
      handleFirestoreError(err, OperationType.LIST, path);
    }
  );
}

export function subscribeOrderById(
  orderId: string,
  cb: (order: Order | null) => void
): Unsubscribe {
  const path = `orders/${orderId}`;
  return onSnapshot(
    doc(db, 'orders', orderId),
    (snap) => {
      if (!snap.exists()) {
        cb(null);
        return;
      }
      cb({ id: snap.id, ...(snap.data() as Omit<Order, 'id'>) });
    },
    (err) => {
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
  const q = query(collection(db, path), where('restaurantId', '==', restaurantId));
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
  const q = query(collection(db, path), where('restaurantId', '==', restaurantId));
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
    collection(db, path),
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
  const q = query(collection(db, path), where('restaurantId', '==', restaurantId));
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
    collection(db, path),
    (snap) => {
      cb(snap.docs.map((d) => d.data() as UserProfile));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export function subscribePlans(cb: (plans: Plan[]) => void): Unsubscribe {
  const path = 'plans';
  return onSnapshot(
    collection(db, path),
    (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Plan, 'id'>) }));
      list.sort((a, b) => a.priceMonthly - b.priceMonthly);
      cb(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export function subscribePlanById(planId: string, cb: (plan: Plan | null) => void): Unsubscribe {
  const path = `plans/${planId}`;
  return onSnapshot(
    doc(db, 'plans', planId),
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
    ? query(collection(db, path), where('restaurantId', '==', restaurantId))
    : collection(db, path);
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
    ? query(collection(db, path), where('restaurantId', '==', restaurantId))
    : collection(db, path);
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
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const logRef = doc(collection(db, 'auditLog'));
  try {
    await setDoc(logRef, {
      restaurantId: entry.restaurantId.slice(0, 128),
      actorUid: uid,
      actorName: (entry.actorName || auth.currentUser?.email || 'Staff').slice(0, 100),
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

export async function placeOrder(params: {
  restaurantId: string;
  tableId: string;
  tableLabel: string;
  sessionId: string;
  items: OrderItem[];
  kitchenNote: string;
  source: 'qr' | 'waiter';
  guests?: number;
}): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication session is required to place an order.');
  if (params.items.length === 0) throw new Error('Cannot place an empty order.');

  // Client rate-limit guard for QR spam prevention
  if (params.source === 'qr') {
    const rlKey = STORAGE_KEYS.lastOrder(params.restaurantId, params.sessionId);
    const lastTs = Number(localStorage.getItem(rlKey) || '0');
    if (Date.now() - lastTs < 4000) {
      throw new Error('Please wait a few seconds before placing another order.');
    }
    localStorage.setItem(rlKey, String(Date.now()));
  }

  const dateKey = todayDateKey();
  const counterId = sanitizeId(`${params.restaurantId}_${dateKey}`);
  const counterRef = doc(db, 'counters', counterId);
  const restRef = doc(db, 'restaurants', params.restaurantId);
  const tableRef = doc(db, 'tables', params.tableId);
  const orderRef = doc(collection(db, 'orders'));

  try {
    await runTransaction(db, async (tx) => {
      const restSnap = await tx.get(restRef);
      if (!restSnap.exists()) throw new Error('Restaurant not found.');
      const rest = restSnap.data() as Restaurant;
      if (rest.status !== 'active') throw new Error('This menu is temporarily unavailable.');
      if (params.source === 'qr' && !rest.orderingEnabled) {
        throw new Error('QR ordering is temporarily disabled.');
      }

      const tableSnap = await tx.get(tableRef);
      const counterSnap = await tx.get(counterRef);

      // Re-validate live item availability and pricing from Firestore
      const verifiedItems: OrderItem[] = [];
      for (const item of params.items.slice(0, 40)) {
        const menuSnap = await tx.get(doc(db, 'menuItems', item.menuItemId));
        if (!menuSnap.exists()) {
          throw new Error(`Item "${item.nameEn}" is no longer on the menu.`);
        }
        const menuData = menuSnap.data() as MenuItem;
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
        const authoritativeUnitPrice = Math.max(0, Math.round(menuData.price + variantDelta + addonsTotal));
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
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        receivedAt: serverTimestamp(),
      });

      if (tableSnap.exists()) {
        const tableData = tableSnap.data() as DiningTable;
        if (tableData.status === 'free' || tableData.activeSessionId === params.sessionId || params.source === 'waiter') {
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
    if (err instanceof Error && !err.message.includes('permission')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.CREATE, `orders/${orderRef.id}`);
  }
}

export async function createServiceRequest(params: {
  restaurantId: string;
  tableId: string;
  tableLabel: string;
  sessionId: string;
  type: ServiceRequestType;
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Customer session not ready.');
  const reqRef = doc(collection(db, 'serviceRequests'));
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
        const tableRef = doc(db, 'tables', params.tableId);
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
    await updateDoc(doc(db, 'orders', orderId), {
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
  const orderRef = doc(db, 'orders', orderId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(orderRef);
      if (!snap.exists()) throw new Error('Order not found.');
      const current = snap.data() as Order;
      if (targetStatus === 'preparing' && current.status !== 'received') {
        throw new Error('Order has already moved past Received.');
      }
      if (targetStatus === 'ready' && current.status !== 'preparing') {
        throw new Error('Order must be Preparing before marking Ready.');
      }
      tx.update(orderRef, {
        status: targetStatus,
        ...(targetStatus === 'preparing' ? { preparingAt: serverTimestamp() } : {}),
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
    await updateDoc(doc(db, 'menuItems', menuItemId), { available });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// -----------------------------------------------------------------------------
// Waiter Operations
// -----------------------------------------------------------------------------

export async function serveOrder(orderId: string): Promise<void> {
  const orderRef = doc(db, 'orders', orderId);
  try {
    await runTransaction(db, async (tx) => {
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
    await updateDoc(doc(db, 'serviceRequests', requestId), {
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
  try {
    const batch = writeBatch(db);
    const nextSessionId = params.toTable.activeSessionId || params.fromTable.activeSessionId || `sess-${Date.now()}`;
    for (const order of params.sessionOrders) {
      if (order.status !== 'completed' && order.status !== 'cancelled') {
        batch.update(doc(db, 'orders', order.id), {
          tableId: params.toTable.id,
          tableLabel: params.toTable.label,
          updatedAt: serverTimestamp(),
        });
      }
    }
    batch.update(doc(db, 'tables', params.toTable.id), {
      status: 'occupied',
      guests: Math.max(1, params.fromTable.guests || 2),
      seatedAt: params.fromTable.seatedAt ?? serverTimestamp(),
      activeSessionId: nextSessionId,
    });
    batch.update(doc(db, 'tables', params.fromTable.id), {
      status: 'free',
      guests: 0,
      seatedAt: null,
      activeSessionId: '',
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'tables/move');
  }
}

export async function applyOrderDiscount(params: {
  order: Order;
  discountRupees: number;
  reason: string;
}): Promise<void> {
  const gross = params.order.subtotal + params.order.tax + params.order.serviceCharge;
  const safeDiscount = Math.min(Math.max(0, Math.round(params.discountRupees)), gross);
  const newTotal = Math.max(0, gross - safeDiscount);
  const path = `orders/${params.order.id}`;
  try {
    await updateDoc(doc(db, 'orders', params.order.id), {
      discount: safeDiscount,
      discountReason: params.reason.trim().slice(0, 160),
      total: newTotal,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function closeTableAndPay(params: {
  table: DiningTable;
  ordersToClose: Order[];
  paymentMethod: Exclude<PaymentMethod, 'unpaid'>;
}): Promise<void> {
  try {
    const totalBill = params.ordersToClose.reduce((s, o) => s + o.total, 0);
    await defaultPaymentProvider.recordPayment({
      orderId: params.ordersToClose.map((o) => o.id).join(','),
      amountRs: totalBill,
      method: params.paymentMethod,
    });

    const batch = writeBatch(db);
    for (const order of params.ordersToClose) {
      if (order.status !== 'cancelled') {
        batch.update(doc(db, 'orders', order.id), {
          status: 'completed',
          paymentStatus: 'paid',
          paymentMethod: params.paymentMethod,
          completedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
    batch.update(doc(db, 'tables', params.table.id), {
      status: 'free',
      guests: 0,
      seatedAt: null,
      activeSessionId: '',
    });
    await batch.commit();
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
  const ref = category.id ? doc(db, 'categories', category.id) : doc(collection(db, 'categories'));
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
    await deleteDoc(doc(db, 'categories', categoryId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `categories/${categoryId}`);
  }
}

export async function saveMenuItem(
  item: Omit<MenuItem, 'id'> & { id?: string },
  actor?: UserProfile | null
): Promise<void> {
  const ref = item.id ? doc(db, 'menuItems', item.id) : doc(collection(db, 'menuItems'));
  try {
    await setDoc(ref, {
      restaurantId: item.restaurantId,
      categoryId: item.categoryId,
      nameEn: item.nameEn.trim().slice(0, 100),
      nameUr: item.nameUr.trim().slice(0, 100),
      descriptionEn: item.descriptionEn.trim().slice(0, 220),
      descriptionUr: item.descriptionUr.trim().slice(0, 220),
      price: Math.max(0, Math.round(item.price)),
      ...(item.imageUrl ? { imageUrl: item.imageUrl.trim().slice(0, 500) } : {}),
      popular: item.popular,
      available: item.available,
      prepTimeMin: Math.max(1, Math.min(180, Math.round(item.prepTimeMin))),
      spiceLevel: item.spiceLevel,
      variants: item.variants.slice(0, 10),
      addons: item.addons.slice(0, 10),
      sortOrder: Math.round(item.sortOrder),
    });
    if (actor) {
      await writeAuditLog({
        restaurantId: item.restaurantId,
        action: item.id ? 'menu_item_updated' : 'menu_item_created',
        target: item.nameEn,
        details: `Price Rs ${Math.round(item.price)}, available=${item.available}`,
        actorName: actor.name,
        actorRole: actor.role,
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `menuItems/${ref.id}`);
  }
}

export async function deleteMenuItem(itemId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'menuItems', itemId));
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
    const batch = writeBatch(db);
    for (const item of items) {
      const nextPrice = Math.max(10, Math.round((item.price * (100 + percentDelta)) / 100));
      batch.update(doc(db, 'menuItems', item.id), { price: nextPrice });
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
}): Promise<void> {
  const safeLabel = params.label.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  const id = sanitizeId(`${params.restaurantId}_${safeLabel}`);
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  try {
    await setDoc(doc(db, 'tables', id), {
      restaurantId: params.restaurantId,
      label: safeLabel.slice(0, 20),
      seats: Math.max(1, Math.min(30, Math.round(params.seats))),
      status: 'free',
      guests: 0,
      seatedAt: null,
      activeSessionId: '',
      qrUrl: `${origin}/m/${params.restaurantSlug}/${safeLabel}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `tables/${id}`);
  }
}

export async function deleteTable(tableId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'tables', tableId));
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
}): Promise<void> {
  const { uid } = await createStaffAuthAccount(params.email.trim(), params.password);
  const path = `users/${uid}`;
  try {
    await setDoc(doc(db, 'users', uid), {
      uid,
      name: params.name.trim().slice(0, 100),
      email: params.email.trim().toLowerCase().slice(0, 150),
      role: params.role,
      restaurantId: params.restaurantId,
      active: true,
      createdAt: serverTimestamp(),
    });
    if (params.actor) {
      await writeAuditLog({
        restaurantId: params.restaurantId,
        action: 'staff_created',
        target: params.email,
        details: `Created ${params.role} account for ${params.name}`,
        actorName: params.actor.name,
        actorRole: params.actor.role,
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateStaffMember(
  user: UserProfile,
  updates: Partial<Pick<UserProfile, 'name' | 'role' | 'active'>>,
  actor?: UserProfile | null
): Promise<void> {
  const path = `users/${user.uid}`;
  try {
    await updateDoc(doc(db, 'users', user.uid), {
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
  await sendPasswordResetEmail(auth, email.trim());
}

export async function cancelOrderWithAudit(params: {
  order: Order;
  reason: string;
  actor: UserProfile;
}): Promise<void> {
  const path = `orders/${params.order.id}`;
  try {
    await updateDoc(doc(db, 'orders', params.order.id), {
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
  try {
    await updateDoc(doc(db, 'restaurants', restaurantId), {
      ...updates,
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
  address: string;
  city: string;
  phone: string;
  openingHours: string;
  planId: string;
  ownerName: string;
  ownerEmail: string;
  ownerPassword: string;
  actor?: UserProfile | null;
}): Promise<string> {
  const { uid: ownerUid } = await createStaffAuthAccount(
    params.ownerEmail.trim(),
    params.ownerPassword
  );
  const cleanSlug = params.slug
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-|-$/g, '');
  const restId = sanitizeId(`rest_${cleanSlug}_${Date.now().toString(36)}`);
  const restRef = doc(db, 'restaurants', restId);

  try {
    await setDoc(restRef, {
      name: params.name.trim().slice(0, 120),
      slug: cleanSlug.slice(0, 80),
      logoUrl: '',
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
      ratingAvg: 4.8,
      ratingCount: 0,
      createdAt: serverTimestamp(),
    });

    await setDoc(doc(db, 'users', ownerUid), {
      uid: ownerUid,
      name: params.ownerName.trim().slice(0, 100),
      email: params.ownerEmail.trim().toLowerCase().slice(0, 150),
      role: 'owner',
      restaurantId: restId,
      active: true,
      createdAt: serverTimestamp(),
    });

    const planSnap = await getDoc(doc(db, 'plans', params.planId));
    const plan = planSnap.exists() ? (planSnap.data() as Plan) : null;
    const subRef = doc(collection(db, 'subscriptions'));
    await setDoc(subRef, {
      restaurantId: restId,
      restaurantName: params.name.trim().slice(0, 120),
      planId: params.planId,
      planName: plan?.name || 'Pro',
      amount: plan?.priceMonthly || 9999,
      period: todayDateKey().slice(0, 7),
      status: 'due',
      dueDate: todayDateKey(),
    });

    await createTable({
      restaurantId: restId,
      restaurantSlug: cleanSlug,
      label: 'T01',
      seats: 4,
    });

    if (params.actor) {
      await writeAuditLog({
        restaurantId: 'platform',
        action: 'restaurant_created',
        target: params.name,
        details: `Created branch in ${params.city} on ${plan?.name || params.planId} plan`,
        actorName: params.actor.name,
        actorRole: params.actor.role,
      });
    }
    return restId;
  } catch (err) {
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
    await updateDoc(doc(db, 'restaurants', restaurant.id), {
      status: nextStatus,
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
    await updateDoc(doc(db, 'restaurants', restaurantId), {
      planId,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteRestaurant(restaurantId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'restaurants', restaurantId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `restaurants/${restaurantId}`);
  }
}

export async function savePlan(plan: Plan): Promise<void> {
  const path = `plans/${plan.id}`;
  try {
    await setDoc(doc(db, 'plans', plan.id), {
      name: plan.name.trim().slice(0, 60),
      priceMonthly: Math.max(0, Math.round(plan.priceMonthly)),
      features: plan.features.slice(0, 15),
      maxTables: Math.max(1, Math.round(plan.maxTables)),
      maxStaff: Math.max(1, Math.round(plan.maxStaff)),
      maxOrdersPerMonth: Math.max(1, Math.round(plan.maxOrdersPerMonth)),
      hasKitchenDisplay: plan.hasKitchenDisplay,
      hasWaiterDashboard: plan.hasWaiterDashboard,
      hasReports: plan.hasReports,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function markSubscriptionPaid(sub: SubscriptionPayment): Promise<void> {
  const path = `subscriptions/${sub.id}`;
  try {
    await updateDoc(doc(db, 'subscriptions', sub.id), {
      status: 'paid',
      paidAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function autoPauseOverdueRestaurants(
  subscriptions: SubscriptionPayment[],
  restaurants: Restaurant[],
  actor?: UserProfile | null
): Promise<number> {
  const overdueRestIds = new Set(
    subscriptions.filter((s) => s.status === 'overdue').map((s) => s.restaurantId)
  );
  let pausedCount = 0;
  for (const r of restaurants) {
    if (overdueRestIds.has(r.id) && r.status === 'active') {
      await toggleRestaurantStatus(r, 'suspended', actor);
      pausedCount += 1;
    }
  }
  return pausedCount;
}

export async function checkRestaurantExists(): Promise<boolean> {
  const snap = await getDocs(query(collection(db, 'restaurants'), limit(1)));
  return !snap.empty;
}
