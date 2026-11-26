# Security Specification & Payload-First TDD — OrderWala

## 1. Data Invariants
1. **Strict Tenant Isolation**: Every tenant-scoped document (`categories`, `menuItems`, `tables`, `orders`, `counters`, `serviceRequests`, `subscriptions`, `auditLog`, `ingredients`, `suppliers`, `purchases`, `recipes`, `stockMovements`, `reservations`, `deliveryRiders`, `expenses`, `shifts`, `cashDrawers`, `loyaltyAccounts`, `refunds`) carries a valid `restaurantId` pointing to an existing `/restaurants/{restaurantId}`. Active staff (`owner`, `waiter`, `kitchen`, `cashier`) can only read or write documents whose `restaurantId == users/{uid}.restaurantId` while `users/{uid}.active == true`.
2. **No Hardcoded Admin Backdoors**: `super_admin` access is granted strictly by an active Firestore profile at `/users/{uid}` with `role == 'super_admin'` and `active == true` (no hardcoded email bypasses in rules or frontend auth).
3. **Customer Isolation & QR Session Integrity**: Anonymous QR customers (`request.auth != null`) can only read public menu/restaurant/table metadata, create `dine_in` `qr` orders for `active`, non-expired restaurants (`orderingEnabled == true`) where `customerUid == request.auth.uid`, `discount == 0`, `tableId` belongs to `restaurantId`, and `total == subtotal + tax + serviceCharge - discount`. They can read only their own orders (`resource.data.customerUid == request.auth.uid`), and only submit `rating`/`ratingComment` after `status in ['served', 'completed']`.
4. **Order Lifecycle & Arithmetic Integrity**:
   - Every item up to max order length (`20` items) is schema-validated (`price > 0`, `qty > 0`).
   - Status transitions follow the valid state machine (`received -> preparing -> ready -> served -> completed`, or `cancelled` before `completed`).
   - `kitchen` can ONLY advance `received -> preparing -> ready`, stamp `inventoryDeducted` once (`false -> true`), and toggle `menuItems.available`.
   - `waiter` / `cashier` order updates are separated into explicit actions: serve (`ready -> served`), move table (`tableId` in same tenant), apply discount (requires `allowWaiterDiscount == true` or `owner`, unpaid only, preserves `total == subtotal + tax + serviceCharge - discount`), settle payment (`unpaid -> paid`, `status -> completed`, valid payment method), assign delivery rider, or process single refund (`paid` + `completed` + `refundStatus == 'none'`, cashier/owner only).
   - `completed` and `cancelled` orders are terminally locked against status or price/item mutations.
5. **Subscription & Expiry Enforcement**: Expired subscriptions beyond `graceUntilMs` (or `subscriptionStatus in ['expired', 'suspended']`) block customer QR ordering and staff order/counter writes until renewed by Super Admin.
6. **Immutable Ledgers**: `auditLog`, `stockMovements`, `purchases`, and `refunds` are strictly append-only (`update` and `delete` denied); `auditLog.actorRole` must match `users/{uid}.role` for staff.

## 2. The "Dirty Dozen+" Attack Payloads (Expected: `PERMISSION_DENIED`)
1. **Self-Role Escalation**: User updates `/users/{selfUid}` with `{ role: "super_admin" }`.
2. **Cross-Tenant Order Read**: Kitchen user of Restaurant A queries/reads `/orders/{orderFromRestaurantB}`.
3. **Customer Snooping**: Anonymous customer reads `/orders/{otherTableOrderId}` where `customerUid != request.auth.uid`.
4. **Suspended / Expired Restaurant Ordering**: Anonymous customer creates `/orders/{id}` for a `paused`/`suspended` or expired-past-grace restaurant.
5. **Kitchen Tampering Total**: Kitchen user updates `/orders/{id}` with `{ total: 1, paymentStatus: "paid" }`.
6. **Shadow Field Injection**: Customer creates `/orders/{id}` with `{ isVipFree: true }`.
7. **Unvalidated Item Injection at Index > 4**: Attacker submits 6 items where item index 5 has `price: -500`.
8. **Total Arithmetic Tampering**: Attacker submits `subtotal: 1000, tax: 160, discount: 0, total: 1`.
9. **Cross-Restaurant Table Hijack**: Customer creates QR order in Restaurant A referencing a `tableId` owned by Restaurant B.
10. **Double Payment / Double Refund Replay**: Waiter/Cashier updates an already `paid` order's `paymentMethod` or processes a second refund when `refundStatus != 'none'`.
11. **Audit Log Role Spoofing / Deletion**: Waiter writes `/auditLog/{id}` claiming `actorRole: "super_admin"`, or owner attempts to delete `/auditLog/{id}`.
12. **Counter Hijack / Cross-Tenant Counter**: User creates `/counters/wrong_id` where document ID != `restaurantId + '_' + dateKey` or attempts `list` on `/counters`.
13. **Service Request Reopen**: Staff updates a `'done'` service request back to `'open'`.
14. **Stock Ledger Tampering**: Staff updates or deletes an immutable `/stockMovements/{id}` or `/refunds/{id}` document.
