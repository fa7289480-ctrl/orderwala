import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { requireAuth, requireDb } from '../lib/firebase';
import { handleFirestoreError, OperationType } from '../lib/firestoreError';
import type {
  CashDrawerSession,
  DeliveryRider,
  EmployeeShift,
  Expense,
  Ingredient,
  LoyaltyAccount,
  NotificationSettings,
  Order,
  PurchaseRecord,
  Recipe,
  RefundRecord,
  Reservation,
  RiderStatus,
  ShiftStatus,
  StockMovement,
  Supplier,
  UserProfile,
} from '../types/models';

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
}

function toMs(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return ts;
  if (typeof ts === 'object' && ts !== null && 'toMillis' in ts) {
    return (ts as { toMillis: () => number }).toMillis();
  }
  if (typeof ts === 'object' && ts !== null && 'seconds' in ts) {
    return Number((ts as { seconds: number }).seconds) * 1000;
  }
  return 0;
}

// -----------------------------------------------------------------------------
// Inventory, Suppliers, Purchases, Recipes & Stock Ledger
// -----------------------------------------------------------------------------

export function subscribeIngredients(
  restaurantId: string,
  cb: (items: Ingredient[]) => void
): Unsubscribe {
  const path = 'ingredients';
  return onSnapshot(
    query(collection(requireDb(), path), where('restaurantId', '==', restaurantId)),
    (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Ingredient, 'id'>) }));
      list.sort((a, b) => a.name.localeCompare(b.name));
      cb(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export async function saveIngredient(
  item: Omit<Ingredient, 'id'> & { id?: string }
): Promise<string> {
  const ref = item.id ? doc(requireDb(), 'ingredients', item.id) : doc(collection(requireDb(), 'ingredients'));
  try {
    await setDoc(ref, {
      restaurantId: item.restaurantId,
      name: item.name.trim().slice(0, 100),
      unit: item.unit,
      currentStock: Math.max(0, Math.round(item.currentStock * 1000) / 1000),
      minStockAlert: Math.max(0, Math.round(item.minStockAlert * 1000) / 1000),
      costPerUnit: Math.max(0, Math.round(item.costPerUnit * 100) / 100),
      ...(item.supplierId ? { supplierId: item.supplierId.slice(0, 128) } : {}),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `ingredients/${ref.id}`);
  }
}

export async function deleteIngredient(id: string): Promise<void> {
  try {
    await deleteDoc(doc(requireDb(), 'ingredients', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `ingredients/${id}`);
  }
}

export function subscribeSuppliers(
  restaurantId: string,
  cb: (items: Supplier[]) => void
): Unsubscribe {
  const path = 'suppliers';
  return onSnapshot(
    query(collection(requireDb(), path), where('restaurantId', '==', restaurantId)),
    (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Supplier, 'id'>) }));
      list.sort((a, b) => a.name.localeCompare(b.name));
      cb(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export async function saveSupplier(
  supplier: Omit<Supplier, 'id'> & { id?: string }
): Promise<string> {
  const ref = supplier.id ? doc(requireDb(), 'suppliers', supplier.id) : doc(collection(requireDb(), 'suppliers'));
  try {
    await setDoc(ref, {
      restaurantId: supplier.restaurantId,
      name: supplier.name.trim().slice(0, 120),
      phone: supplier.phone.trim().slice(0, 30),
      category: supplier.category.trim().slice(0, 60),
      ...(supplier.notes ? { notes: supplier.notes.trim().slice(0, 200) } : {}),
      createdAt: supplier.createdAt ?? serverTimestamp(),
    });
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `suppliers/${ref.id}`);
  }
}

export async function deleteSupplier(id: string): Promise<void> {
  try {
    await deleteDoc(doc(requireDb(), 'suppliers', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `suppliers/${id}`);
  }
}

export function subscribePurchases(
  restaurantId: string,
  cb: (items: PurchaseRecord[]) => void
): Unsubscribe {
  const path = 'purchases';
  return onSnapshot(
    query(collection(requireDb(), path), where('restaurantId', '==', restaurantId)),
    (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PurchaseRecord, 'id'>) }));
      list.sort((a, b) => toMs(b.createdAt) - toMs(a.createdAt));
      cb(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export async function recordPurchaseStockIn(params: {
  restaurantId: string;
  ingredientId: string;
  supplierId?: string;
  supplierName?: string;
  qty: number;
  unitCost: number;
  invoiceRef?: string;
  actor: UserProfile;
}): Promise<void> {
  const uid = requireAuth().currentUser?.uid;
  if (!uid) throw new Error('Authentication required.');
  if (params.qty <= 0 || params.unitCost < 0) {
    throw new Error('Purchase quantity must be positive.');
  }

  const ingRef = doc(requireDb(), 'ingredients', params.ingredientId);
  const purchaseRef = doc(collection(requireDb(), 'purchases'));
  const moveRef = doc(collection(requireDb(), 'stockMovements'));

  try {
    await runTransaction(requireDb(), async (tx) => {
      const ingSnap = await tx.get(ingRef);
      if (!ingSnap.exists()) throw new Error('Ingredient not found.');
      const ing = ingSnap.data() as Ingredient;
      if (ing.restaurantId !== params.restaurantId) {
        throw new Error('Cross-restaurant stock modification blocked.');
      }

      const prevStock = Math.max(0, Number(ing.currentStock || 0));
      const addedQty = Math.round(params.qty * 1000) / 1000;
      const nextStock = Math.round((prevStock + addedQty) * 1000) / 1000;
      const safeUnitCost = Math.max(0, Math.round(params.unitCost * 100) / 100);
      const totalCost = Math.round(addedQty * safeUnitCost);

      tx.update(ingRef, {
        currentStock: nextStock,
        costPerUnit: safeUnitCost > 0 ? safeUnitCost : ing.costPerUnit,
        updatedAt: serverTimestamp(),
      });

      tx.set(purchaseRef, {
        restaurantId: params.restaurantId,
        ...(params.supplierId ? { supplierId: params.supplierId.slice(0, 128) } : {}),
        ...(params.supplierName ? { supplierName: params.supplierName.trim().slice(0, 120) } : {}),
        ingredientId: params.ingredientId,
        ingredientName: ing.name.slice(0, 100),
        unit: ing.unit,
        qty: addedQty,
        unitCost: safeUnitCost,
        totalCost,
        ...(params.invoiceRef ? { invoiceRef: params.invoiceRef.trim().slice(0, 80) } : {}),
        createdBy: params.actor.name.slice(0, 100),
        createdAt: serverTimestamp(),
      });

      tx.set(moveRef, {
        restaurantId: params.restaurantId,
        ingredientId: params.ingredientId,
        ingredientName: ing.name.slice(0, 100),
        unit: ing.unit,
        type: 'stock_in',
        qtyDelta: addedQty,
        previousStock: prevStock,
        newStock: nextStock,
        referenceId: purchaseRef.id,
        reason: params.invoiceRef
          ? `Stock-in (${params.invoiceRef.trim().slice(0, 60)})`
          : 'Supplier stock-in',
        actorUid: uid,
        actorName: params.actor.name.slice(0, 100),
        createdAt: serverTimestamp(),
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `purchases/${purchaseRef.id}`);
  }
}

export async function adjustIngredientStock(params: {
  restaurantId: string;
  ingredientId: string;
  qtyDelta: number;
  type: 'wastage' | 'adjustment';
  reason: string;
  actor: UserProfile;
}): Promise<void> {
  const uid = requireAuth().currentUser?.uid;
  if (!uid) throw new Error('Authentication required.');
  if (!params.reason.trim()) throw new Error('Adjustment reason is required.');

  const ingRef = doc(requireDb(), 'ingredients', params.ingredientId);
  const moveRef = doc(collection(requireDb(), 'stockMovements'));

  try {
    await runTransaction(requireDb(), async (tx) => {
      const ingSnap = await tx.get(ingRef);
      if (!ingSnap.exists()) throw new Error('Ingredient not found.');
      const ing = ingSnap.data() as Ingredient;
      if (ing.restaurantId !== params.restaurantId) {
        throw new Error('Cross-restaurant stock modification blocked.');
      }

      const prevStock = Math.max(0, Number(ing.currentStock || 0));
      const nextStock = Math.max(0, Math.round((prevStock + params.qtyDelta) * 1000) / 1000);
      const actualDelta = Math.round((nextStock - prevStock) * 1000) / 1000;

      tx.update(ingRef, {
        currentStock: nextStock,
        updatedAt: serverTimestamp(),
      });

      tx.set(moveRef, {
        restaurantId: params.restaurantId,
        ingredientId: params.ingredientId,
        ingredientName: ing.name.slice(0, 100),
        unit: ing.unit,
        type: params.type,
        qtyDelta: actualDelta,
        previousStock: prevStock,
        newStock: nextStock,
        reason: params.reason.trim().slice(0, 200),
        actorUid: uid,
        actorName: params.actor.name.slice(0, 100),
        createdAt: serverTimestamp(),
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `ingredients/${params.ingredientId}`);
  }
}

export function subscribeRecipes(
  restaurantId: string,
  cb: (items: Recipe[]) => void
): Unsubscribe {
  const path = 'recipes';
  return onSnapshot(
    query(collection(requireDb(), path), where('restaurantId', '==', restaurantId)),
    (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Recipe, 'id'>) }));
      list.sort((a, b) => a.menuItemName.localeCompare(b.menuItemName));
      cb(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export async function saveRecipe(recipe: Omit<Recipe, 'id'> & { id?: string }): Promise<string> {
  const deterministicId = sanitizeId(`${recipe.restaurantId}_${recipe.menuItemId}`);
  const ref = doc(requireDb(), 'recipes', recipe.id || deterministicId);
  try {
    await setDoc(ref, {
      restaurantId: recipe.restaurantId,
      menuItemId: recipe.menuItemId,
      menuItemName: recipe.menuItemName.trim().slice(0, 100),
      ingredients: recipe.ingredients.slice(0, 25),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `recipes/${ref.id}`);
  }
}

export async function deleteRecipe(id: string): Promise<void> {
  try {
    await deleteDoc(doc(requireDb(), 'recipes', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `recipes/${id}`);
  }
}

export function subscribeStockMovements(
  restaurantId: string,
  cb: (items: StockMovement[]) => void
): Unsubscribe {
  const path = 'stockMovements';
  return onSnapshot(
    query(collection(requireDb(), path), where('restaurantId', '==', restaurantId)),
    (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StockMovement, 'id'>) }));
      list.sort((a, b) => toMs(b.createdAt) - toMs(a.createdAt));
      cb(list.slice(0, 150));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

// -----------------------------------------------------------------------------
// Reservations
// -----------------------------------------------------------------------------

export function subscribeReservations(
  restaurantId: string,
  cb: (items: Reservation[]) => void
): Unsubscribe {
  const path = 'reservations';
  return onSnapshot(
    query(collection(requireDb(), path), where('restaurantId', '==', restaurantId)),
    (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Reservation, 'id'>) }));
      list.sort((a, b) => a.dateTimeIso.localeCompare(b.dateTimeIso));
      cb(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export async function saveReservation(
  item: Omit<Reservation, 'id'> & { id?: string }
): Promise<string> {
  const ref = item.id ? doc(requireDb(), 'reservations', item.id) : doc(collection(requireDb(), 'reservations'));
  try {
    if (!item.id && item.tableId) {
      const existingReservations = await getDocs(
        query(
          collection(requireDb(), 'reservations'),
          where('restaurantId', '==', item.restaurantId),
          where('tableId', '==', item.tableId),
          where('dateTimeIso', '==', item.dateTimeIso)
        )
      );
      if (existingReservations.docs.some((reservation) => reservation.data().status !== 'cancelled')) {
        throw new Error('That table already has a reservation at the selected time.');
      }
    }
    await setDoc(ref, {
      restaurantId: item.restaurantId,
      guestName: item.guestName.trim().slice(0, 100),
      guestPhone: item.guestPhone.trim().slice(0, 30),
      partySize: Math.max(1, Math.min(50, Math.round(item.partySize))),
      dateTimeIso: item.dateTimeIso.slice(0, 40),
      ...(item.tableId ? { tableId: item.tableId.slice(0, 128) } : {}),
      ...(item.tableLabel ? { tableLabel: item.tableLabel.slice(0, 20) } : {}),
      status: item.status,
      ...(item.notes ? { notes: item.notes.trim().slice(0, 250) } : {}),
      createdAt: item.createdAt ?? serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `reservations/${ref.id}`);
  }
}

export async function deleteReservation(id: string): Promise<void> {
  try {
    await deleteDoc(doc(requireDb(), 'reservations', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `reservations/${id}`);
  }
}

// -----------------------------------------------------------------------------
// Delivery Riders & Dispatch
// -----------------------------------------------------------------------------

export function subscribeDeliveryRiders(
  restaurantId: string,
  cb: (items: DeliveryRider[]) => void
): Unsubscribe {
  const path = 'deliveryRiders';
  return onSnapshot(
    query(collection(requireDb(), path), where('restaurantId', '==', restaurantId)),
    (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DeliveryRider, 'id'>) }));
      list.sort((a, b) => a.name.localeCompare(b.name));
      cb(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export async function saveDeliveryRider(
  rider: Omit<DeliveryRider, 'id'> & { id?: string }
): Promise<string> {
  const ref = rider.id ? doc(requireDb(), 'deliveryRiders', rider.id) : doc(collection(requireDb(), 'deliveryRiders'));
  try {
    await setDoc(ref, {
      restaurantId: rider.restaurantId,
      name: rider.name.trim().slice(0, 100),
      phone: rider.phone.trim().slice(0, 30),
      vehicle: rider.vehicle.trim().slice(0, 60),
      status: rider.status,
      createdAt: rider.createdAt ?? serverTimestamp(),
    });
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `deliveryRiders/${ref.id}`);
  }
}

export async function updateRiderStatus(riderId: string, status: RiderStatus): Promise<void> {
  try {
    await updateDoc(doc(requireDb(), 'deliveryRiders', riderId), { status });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `deliveryRiders/${riderId}`);
  }
}

export async function deleteDeliveryRider(id: string): Promise<void> {
  try {
    await deleteDoc(doc(requireDb(), 'deliveryRiders', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `deliveryRiders/${id}`);
  }
}

export async function assignOrderRider(params: {
  orderId: string;
  riderId: string;
}): Promise<void> {
  const orderRef = doc(requireDb(), 'orders', params.orderId);
  const riderRef = doc(requireDb(), 'deliveryRiders', params.riderId);
  try {
    await runTransaction(requireDb(), async (tx) => {
      const [orderSnap, riderSnap] = await Promise.all([tx.get(orderRef), tx.get(riderRef)]);
      if (!orderSnap.exists()) throw new Error('Order not found.');
      if (!riderSnap.exists()) throw new Error('Delivery rider not found.');
      const order = orderSnap.data() as Order;
      const rider = riderSnap.data() as DeliveryRider;
      if (order.orderType !== 'delivery') {
        throw new Error('Riders can only be assigned to delivery orders.');
      }
      if (order.status === 'cancelled' || order.status === 'completed') {
        throw new Error('Cannot assign a rider to a closed order.');
      }
      if (rider.restaurantId !== order.restaurantId) {
        throw new Error('Delivery rider does not belong to this restaurant.');
      }
      if (rider.status !== 'available' && order.riderId !== riderRef.id) {
        throw new Error('Selected delivery rider is not available.');
      }

      const previousRiderRef =
        order.riderId && order.riderId !== riderRef.id
          ? doc(requireDb(), 'deliveryRiders', order.riderId)
          : null;
      const previousRiderSnap = previousRiderRef ? await tx.get(previousRiderRef) : null;

      tx.update(orderRef, {
        riderId: riderRef.id,
        riderName: rider.name.slice(0, 100),
        updatedAt: serverTimestamp(),
      });
      tx.update(riderRef, { status: 'busy' });
      if (
        previousRiderRef &&
        previousRiderSnap?.exists() &&
        previousRiderSnap.data().restaurantId === order.restaurantId &&
        previousRiderSnap.data().status === 'busy'
      ) {
        tx.update(previousRiderRef, { status: 'available' });
      }
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `orders/${params.orderId}`);
  }
}

// -----------------------------------------------------------------------------
// Expenses & P&L
// -----------------------------------------------------------------------------

export function subscribeExpenses(
  restaurantId: string,
  cb: (items: Expense[]) => void
): Unsubscribe {
  const path = 'expenses';
  return onSnapshot(
    query(collection(requireDb(), path), where('restaurantId', '==', restaurantId)),
    (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Expense, 'id'>) }));
      list.sort((a, b) => b.dateKey.localeCompare(a.dateKey));
      cb(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export async function saveExpense(
  expense: Omit<Expense, 'id'> & { id?: string }
): Promise<string> {
  const ref = expense.id ? doc(requireDb(), 'expenses', expense.id) : doc(collection(requireDb(), 'expenses'));
  try {
    await setDoc(ref, {
      restaurantId: expense.restaurantId,
      category: expense.category,
      title: expense.title.trim().slice(0, 120),
      amount: Math.max(1, Math.round(expense.amount)),
      dateKey: expense.dateKey.slice(0, 16),
      ...(expense.notes ? { notes: expense.notes.trim().slice(0, 250) } : {}),
      createdBy: expense.createdBy.slice(0, 100),
      createdAt: expense.createdAt ?? serverTimestamp(),
    });
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `expenses/${ref.id}`);
  }
}

export async function deleteExpense(id: string): Promise<void> {
  try {
    await deleteDoc(doc(requireDb(), 'expenses', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `expenses/${id}`);
  }
}

// -----------------------------------------------------------------------------
// Employee Shifts & Attendance
// -----------------------------------------------------------------------------

export function subscribeShifts(
  restaurantId: string,
  cb: (items: EmployeeShift[]) => void
): Unsubscribe {
  const path = 'shifts';
  return onSnapshot(
    query(collection(requireDb(), path), where('restaurantId', '==', restaurantId)),
    (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<EmployeeShift, 'id'>) }));
      list.sort((a, b) => b.dateKey.localeCompare(a.dateKey) || a.startTime.localeCompare(b.startTime));
      cb(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export async function saveShift(
  shift: Omit<EmployeeShift, 'id'> & { id?: string }
): Promise<string> {
  const ref = shift.id ? doc(requireDb(), 'shifts', shift.id) : doc(collection(requireDb(), 'shifts'));
  try {
    await setDoc(ref, {
      restaurantId: shift.restaurantId,
      staffUid: shift.staffUid,
      staffName: shift.staffName.trim().slice(0, 100),
      role: shift.role,
      dateKey: shift.dateKey.slice(0, 16),
      startTime: shift.startTime.slice(0, 16),
      endTime: shift.endTime.slice(0, 16),
      status: shift.status,
      ...(shift.notes ? { notes: shift.notes.trim().slice(0, 200) } : {}),
    });
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `shifts/${ref.id}`);
  }
}

export async function clockShiftAttendance(
  shiftId: string,
  nextStatus: ShiftStatus
): Promise<void> {
  try {
    await updateDoc(doc(requireDb(), 'shifts', shiftId), {
      status: nextStatus,
      ...(nextStatus === 'clocked_in' ? { clockedInAt: serverTimestamp() } : {}),
      ...(nextStatus === 'clocked_out' ? { clockedOutAt: serverTimestamp() } : {}),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `shifts/${shiftId}`);
  }
}

export async function deleteShift(id: string): Promise<void> {
  try {
    await deleteDoc(doc(requireDb(), 'shifts', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `shifts/${id}`);
  }
}

// -----------------------------------------------------------------------------
// POS Cash Drawer Sessions
// -----------------------------------------------------------------------------

export function subscribeCashDrawers(
  restaurantId: string,
  cb: (items: CashDrawerSession[]) => void
): Unsubscribe {
  const path = 'cashDrawers';
  return onSnapshot(
    query(collection(requireDb(), path), where('restaurantId', '==', restaurantId)),
    (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CashDrawerSession, 'id'>) }));
      list.sort((a, b) => toMs(b.openedAt) - toMs(a.openedAt));
      cb(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export async function openCashDrawer(params: {
  restaurantId: string;
  openingCash: number;
  actor: UserProfile;
}): Promise<string> {
  const existingSnap = await getDocs(
    query(collection(requireDb(), 'cashDrawers'), where('restaurantId', '==', params.restaurantId))
  );
  if (existingSnap.docs.some((d) => d.data().status === 'open')) {
    throw new Error('A cash drawer session is already open. Close it before opening a new one.');
  }
  const ref = doc(collection(requireDb(), 'cashDrawers'));
  const safeOpening = Math.max(0, Math.round(params.openingCash));
  try {
    await setDoc(ref, {
      restaurantId: params.restaurantId,
      cashierUid: params.actor.uid,
      cashierName: params.actor.name.slice(0, 100),
      status: 'open',
      openingCash: safeOpening,
      cashSalesRecorded: 0,
      expectedCash: safeOpening,
      openedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `cashDrawers/${ref.id}`);
  }
}

export async function closeCashDrawer(params: {
  drawerId: string;
  closingCashActual: number;
  notes?: string;
}): Promise<void> {
  const drawerRef = doc(requireDb(), 'cashDrawers', params.drawerId);
  try {
    await runTransaction(requireDb(), async (tx) => {
      const snap = await tx.get(drawerRef);
      if (!snap.exists()) throw new Error('Cash drawer session not found.');
      const d = snap.data() as CashDrawerSession;
      if (d.status !== 'open') throw new Error('Cash drawer session is already closed.');
      const actual = Math.max(0, Math.round(params.closingCashActual));
      const expected = Math.max(0, Math.round(d.expectedCash));
      tx.update(drawerRef, {
        status: 'closed',
        closingCashActual: actual,
        variance: actual - expected,
        ...(params.notes ? { notes: params.notes.trim().slice(0, 250) } : {}),
        closedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `cashDrawers/${params.drawerId}`);
  }
}

// -----------------------------------------------------------------------------
// Customer Loyalty Accounts
// -----------------------------------------------------------------------------

export function subscribeLoyaltyAccounts(
  restaurantId: string,
  cb: (items: LoyaltyAccount[]) => void
): Unsubscribe {
  const path = 'loyaltyAccounts';
  return onSnapshot(
    query(collection(requireDb(), path), where('restaurantId', '==', restaurantId)),
    (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LoyaltyAccount, 'id'>) }));
      list.sort((a, b) => b.points - a.points);
      cb(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export async function upsertLoyaltyAccount(params: {
  restaurantId: string;
  customerName: string;
  phone: string;
  pointsDelta?: number;
}): Promise<string> {
  const cleanPhone = params.phone.trim().replace(/[^0-9+]/g, '');
  if (cleanPhone.length < 5) throw new Error('Enter a valid customer phone number.');
  const accountId = sanitizeId(`${params.restaurantId}_${cleanPhone}`);
  const ref = doc(requireDb(), 'loyaltyAccounts', accountId);

  try {
    await runTransaction(requireDb(), async (tx) => {
      const snap = await tx.get(ref);
      if (snap.exists()) {
        const current = snap.data() as LoyaltyAccount;
        const nextPoints = Math.max(0, Math.round(current.points + (params.pointsDelta || 0)));
        tx.update(ref, {
          customerName: params.customerName.trim().slice(0, 100) || current.customerName,
          points: nextPoints,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(ref, {
          restaurantId: params.restaurantId,
          customerName: params.customerName.trim().slice(0, 100),
          phone: cleanPhone.slice(0, 30),
          points: Math.max(0, Math.round(params.pointsDelta || 0)),
          totalSpent: 0,
          visits: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    });
    return accountId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `loyaltyAccounts/${accountId}`);
  }
}

// -----------------------------------------------------------------------------
// Refunds & Notification Settings
// -----------------------------------------------------------------------------

export function subscribeRefunds(
  restaurantId: string,
  cb: (items: RefundRecord[]) => void
): Unsubscribe {
  const path = 'refunds';
  return onSnapshot(
    query(collection(requireDb(), path), where('restaurantId', '==', restaurantId)),
    (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<RefundRecord, 'id'>) }));
      list.sort((a, b) => toMs(b.createdAt) - toMs(a.createdAt));
      cb(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export async function processOrderRefund(params: {
  orderId: string;
  amount: number;
  reason: string;
  actor: UserProfile;
}): Promise<void> {
  const uid = requireAuth().currentUser?.uid;
  if (!uid) throw new Error('Authentication required.');
  if (params.reason.trim().length < 2) {
    throw new Error('Please provide a refund reason.');
  }

  const orderRef = doc(requireDb(), 'orders', params.orderId);
  const refundRef = doc(collection(requireDb(), 'refunds'));
  const auditRef = doc(collection(requireDb(), 'auditLog'));

  try {
    await runTransaction(requireDb(), async (tx) => {
      const orderSnap = await tx.get(orderRef);
      if (!orderSnap.exists()) throw new Error('Order not found.');
      const order = orderSnap.data() as Order;
      if (
        params.actor.role !== 'super_admin' &&
        order.restaurantId !== params.actor.restaurantId
      ) {
        throw new Error('Cross-restaurant refund blocked.');
      }
      if (order.status !== 'completed' || order.paymentStatus !== 'paid') {
        throw new Error('Only completed and paid orders can be refunded.');
      }
      if (order.refundStatus && order.refundStatus !== 'none') {
        throw new Error('A refund has already been recorded for this order.');
      }

      const safeAmount = Math.round(params.amount);
      if (safeAmount <= 0 || safeAmount > order.total) {
        throw new Error(`Refund amount must be between Rs 1 and ${order.total}.`);
      }

      const refundType = safeAmount >= order.total ? 'full' : 'partial';

      tx.update(orderRef, {
        refundStatus: refundType,
        refundAmount: safeAmount,
        refundReason: params.reason.trim().slice(0, 200),
        refundedBy: `${params.actor.name} (${params.actor.role})`.slice(0, 100),
        refundedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.set(refundRef, {
        restaurantId: order.restaurantId,
        orderId: params.orderId,
        orderNumber: order.orderNumber,
        amount: safeAmount,
        type: refundType,
        reason: params.reason.trim().slice(0, 200),
        paymentMethod: order.paymentMethod,
        actorUid: uid,
        actorName: params.actor.name.slice(0, 100),
        createdAt: serverTimestamp(),
      });

      tx.set(auditRef, {
        restaurantId: order.restaurantId,
        actorUid: uid,
        actorName: params.actor.name.slice(0, 100),
        actorRole: params.actor.role,
        action: 'order_refunded',
        target: `Order #${order.orderNumber}`,
        details: `${refundType.toUpperCase()} refund Rs ${safeAmount} — ${params.reason.trim().slice(0, 180)}`,
        createdAt: serverTimestamp(),
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `orders/${params.orderId}`);
  }
}

export async function updateNotificationSettings(
  restaurantId: string,
  settings: NotificationSettings
): Promise<void> {
  try {
    await updateDoc(doc(requireDb(), 'restaurants', restaurantId), {
      notificationSettings: {
        whatsappBusinessNumber: (settings.whatsappBusinessNumber || '').trim().slice(0, 30),
        webhookUrl: (settings.webhookUrl || '').trim().slice(0, 300),
        notifyOnOrderReceived: Boolean(settings.notifyOnOrderReceived),
        notifyOnOrderReady: Boolean(settings.notifyOnOrderReady),
        notifyOnReservation: Boolean(settings.notifyOnReservation),
      },
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `restaurants/${restaurantId}`);
  }
}
