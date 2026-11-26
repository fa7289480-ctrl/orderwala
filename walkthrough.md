# OrderWala — Walkthrough & Security Verification

## Architecture & Starter Tier Scope
- **Stack**: React 19 + TypeScript + Vite 8 + Tailwind CSS v4 + Firebase Auth & Cloud Firestore (`firebase-applet-config.json` -> project `effective-quanta-r91ww`, database `ai-studio-desidastarkhwan-141186b8-5be8-4faf-b592-fecf1fe8a4a3`).
- **Environment Boundary (Google AI Studio Starter Tier)**: No `firebase-admin` server-side Firestore/Auth IAM, Cloud Functions, Custom Claims, or payment gateway webhooks are available on Starter Tier. All active enforcement relies on Firebase Auth + Firestore Security Rules (`firestore.rules`) plus defensive client-side transactions.

# Security Summary

1. **Removed Hardcoded Super Admin Backdoor**:
   - Eliminated hardcoded email checks from `src/lib/firebase.ts`, `src/context/AuthContext.tsx`, `src/pages/LoginPage.tsx`, and `firestore.rules` (`isSuperAdmin()` strictly verifies `isSignedIn() && hasUserProfile() && userProfile().role == 'super_admin'`).
   - Added unassigned UID guidance on `LoginPage.tsx` when an authenticated user lacks a `/users/{uid}` profile.
2. **Multi-Tenant Isolation & Role-Scoped Rules (`firestore.rules` & `DRAFT_firestore.rules`)**:
   - Global default-deny (`match /{document=**} { allow read, write: if false; }`) plus rule coverage across all 23 collections (`plans`, `subscriptions`, `restaurants`, `users`, `categories`, `menuItems`, `tables`, `counters`, `orders`, `serviceRequests`, `auditLog`, `ingredients`, `suppliers`, `purchases`, `recipes`, `stockMovements`, `reservations`, `deliveryRiders`, `expenses`, `shifts`, `cashDrawers`, `loyaltyAccounts`, `refunds`).
   - `isStaffOf(restId)` and `isRestaurantRole(restId, roles)` verify `userProfile().active == true`, matching `restaurantId`, and matching `role`.
   - Staff cannot escalate their own `role` or `restaurantId`; only `owner` (own restaurant, restricted to `kitchen` | `waiter` | `cashier`) or `super_admin` can create or modify staff profiles.
   - `plans` and `subscriptions` mutations are strictly restricted to `isSuperAdmin()`.
3. **Order Integrity, Immutability & Transitions**:
   - `hasValidOrderItems` validates items `0..19` (`items.size() <= 20`, positive integer price and qty `1..99`).
   - `isValidOrder` enforces arithmetic `data.total == data.subtotal + data.tax + data.serviceCharge - data.discount`.
   - Non-super-admin `orders` creation disallows pre-forged post-sale/terminal fields (`refundStatus`, `refundAmount`, `refundReason`, `refundedBy`, `refundedAt`, `rating`, `ratingComment`, `cancelledAt`, `cancelledBy`, `cancelReason`, `completedAt`, `loyaltyAccountId`, `loyaltyPointsEarned`, `loyaltyPointsRedeemed`).
   - `orders` updates enforce `isValidOrderTransition`, immutable `restaurantId`/`createdAt`/`customerUid`/`orderNumber`/`source`/`items`/`subtotal`/`tax`/`serviceCharge`, role-scoped `affectedKeys().hasOnly(...)` per workflow, and non-empty `discountReason` for positive waiter/cashier discounts.
   - `processOrderRefund` (`src/services/operationsService.ts`) enforces a tenant check (`order.restaurantId === actor.restaurantId`) inside the Firestore transaction before recording refunds.
4. **Inventory, Cash Drawer & Loyalty Hardening**:
   - `ingredients` updates by non-owners are restricted solely to `kitchen` staff performing downward deductions (`incoming().currentStock <= existing().currentStock`), preventing waiters/cashiers or kitchen staff from inflating stock counts.
   - `stockMovements` creation by non-owners is restricted strictly to `kitchen` creating downward `order_deduction` entries (`qtyDelta <= 0 && newStock <= previousStock`).
   - `cashDrawers` updates lock `cashierUid` and `openingCash` immutably after drawer opening.
   - `loyaltyAccounts` creation requires `isOwnerOf(restaurantId)`, while `waiter`/`cashier` settlement updates are locked to `['points', 'totalSpent', 'visits', 'updatedAt']` with monotonic `totalSpent >= existing().totalSpent`, `visits == existing().visits + 1`, and immutable `phone`.
   - `closeTableAndPay` (`src/services/firestoreService.ts`) and `WaiterPage.tsx` distribute multi-order loyalty discounts proportionally (`computeCappedLoyaltyRedemption`) and compute earned points from settled post-discount totals.
5. **Append-Only Ledgers & Counter Hardening**:
   - `auditLog`, `purchases`, `stockMovements`, and `refunds` disallow `update` and `delete`.
   - `auditLog` enforces `data.actorUid == request.auth.uid && data.actorRole == userProfile().role`.
   - `counters` enforce `counterId == data.restaurantId + '_' + data.dateKey` and monotonic `+1` increments.
6. **Auth Lifecycle & Atomic Staff Creation**:
   - `createStaffAuthAccount` in `src/lib/firebase.ts` sends `sendEmailVerification` and deletes the newly created Firebase Auth user if the Firestore `/users/{uid}` or restaurant provisioning write fails.
   - `StaffShell.tsx` surfaces a non-blocking email verification banner with a **Resend verification email** button.

## PoC Verification

- **Firestore Security Rules Linting**: `npx eslint firestore.rules DRAFT_firestore.rules` passed with 0 errors and 0 warnings (`@firebase/eslint-plugin-security-rules`), and `diff -u firestore.rules DRAFT_firestore.rules` confirmed byte-identical rules files.
- **Automated Unit & Contract Suite (`bun test`)**: 23 passing unit/contract assertions across 6 files (`firestore.rules.test.ts`, `tests/pricing-and-totals.test.ts`, `tests/order-lifecycle.test.ts`, `tests/subscription-and-limits.test.ts`, `tests/rbac-and-routes.test.ts`, `tests/firestore-rules-contract.test.ts`), covering order totals, range-filtered P&L math (`computePnlSummary`), capped multi-order loyalty redemption (`computeCappedLoyaltyRedemption`), order lifecycle transitions, recipe deduction clamping, subscription expiry/grace gating, plan quotas, RBAC navigation isolation, and `firestore.rules` security invariants.
- **TypeScript & Production Bundle**: `npm run lint` (`tsc --noEmit`) and `npm run build` (`vite build`) exited cleanly with 0 errors.
- **Firebase Rules Deployment**: Hardened `firestore.rules` deployed via `deploy_firebase`.
- **Firebase Local Emulator Suite & Live Browser E2E**: **NOT EXECUTED (`BLOCKED` in workspace)** — `java` runtime is absent in this container environment (`NO_JAVA`); rules evaluation should be verified in Firebase Console Rules Playground or an external Java-enabled Firebase Emulator environment, and interactive browser flows verified with live Firebase Auth accounts.

## Starter Tier Limitations (`BLOCKED` Without Blaze / Standard GCP)

- **Trusted Server-Side Price, Menu Lookup & Discount Authority**: `firestore.rules` enforces arithmetic consistency and non-negative bounds while `placeOrder` re-fetches `/menuItems/{id}` inside a client transaction; however, a forged direct Firestore write from a client could still submit modified item unit prices matching the arithmetic equation unless moved behind a Cloud Function (`createOrder`).
- **Server-Verified Payment Gateway Webhooks**: `PaymentProvider` (`src/lib/paymentProvider.ts`) records manual cash/card/JazzCash/EasyPaisa settlements; real JazzCash/EasyPaisa/Stripe webhook signature verification requires a backend HTTP webhook endpoint (`BLOCKED` on Starter Tier).
- **Server-Side Rate Limiting, Custom Claims & Auth Credential Deletion**: QR order cooldown uses `localStorage`; IP/UID rate limiting, Auth Custom Claims synchronization, and deleting another staff member's Firebase Auth account require Admin SDK / Cloud Functions (`BLOCKED` on Starter Tier).
- **Automated Outbound WhatsApp / SMS Notifications**: `Admin -> Settings` stores notification preferences and Staff UI offers click-to-open `wa.me` links; background automated WhatsApp Cloud API / SMS triggers require Cloud Functions (`BLOCKED` on Starter Tier).

