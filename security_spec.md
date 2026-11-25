# Security Specification & Payload-First TDD — OrderWala

## 1. Data Invariants
1. **Tenant Isolation**: Every tenant-scoped document (`categories`, `menuItems`, `tables`, `orders`, `counters`, `serviceRequests`, `subscriptions`, `auditLog`) carries a non-empty `restaurantId` matching an existing `/restaurants/{restaurantId}` document. Staff (`kitchen`, `waiter`, `owner`) can only access documents matching their own `users/{uid}.restaurantId` while `users/{uid}.active == true`.
2. **Customer Isolation**: Anonymous QR customers (`request.auth != null`) can only read public menu/restaurant/table metadata, create orders for `active` restaurants with `orderingEnabled == true` where `customerUid == request.auth.uid`, read only their own orders (`resource.data.customerUid == request.auth.uid`), and only add `rating`/`ratingComment` after the order is `served` or `completed`.
3. **Role Action Separation**:
   - `kitchen` can ONLY mutate `orders` status (`received -> preparing -> ready`) and `menuItems.available`.
   - `waiter` can ONLY serve/complete orders, record payments, move table labels, manage `tables`, create `waiter` orders, and resolve `serviceRequests`.
   - `owner` manages menu, tables, staff (`kitchen`/`waiter` in same `restaurantId`), settings, and order cancellations within their own `restaurantId`.
   - `super_admin` manages all restaurants, plans, and subscription payments.
4. **Immutability & Temporal Integrity**: `createdAt == request.time` on create; `createdAt`, `restaurantId`, and `customerUid` are immutable on update; `auditLog` is strictly append-only (`update`/`delete` denied).

## 2. The "Dirty Dozen" Attack Payloads (Expected: `PERMISSION_DENIED`)
1. **Self-Role Escalation**: User updates `/users/{selfUid}` with `{ role: "super_admin" }`.
2. **Cross-Tenant Order Read**: Kitchen user of Restaurant A queries/reads `/orders/{orderFromRestaurantB}`.
3. **Customer Snooping**: Anonymous customer reads `/orders/{otherTableOrderId}` where `customerUid != request.auth.uid`.
4. **Paused Restaurant Ordering**: Anonymous customer creates `/orders/{id}` for a restaurant where `status == "paused"`.
5. **Kitchen Tampering Total**: Kitchen user updates `/orders/{id}` with `{ total: 1, paymentStatus: "paid" }`.
6. **Shadow Field Injection**: Customer creates `/orders/{id}` with an unallowed ghost field `{ isVipFree: true }`.
7. **ID Poisoning**: Attacker creates `/orders/{1500_char_id}` exceeding 128 chars or containing invalid symbols.
8. **Forged Timestamp**: Client creates `/orders/{id}` with backdated `createdAt` instead of `request.time`.
9. **Rating Before Served**: Customer updates `/orders/{id}` with `{ rating: 5 }` while `status == "received"`.
10. **Staff Creating Owner**: Restaurant owner tries to create `/users/{newUid}` with `{ role: "super_admin" }`.
11. **Audit Log Deletion**: Owner attempts to `delete` `/auditLog/{logId}`.
12. **Customer Mutating Menu Price**: Customer updates `/menuItems/{id}` with `{ price: 1 }`.
