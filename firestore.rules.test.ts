/**
 * Security Rules Specification & Dirty Dozen Payload Assertions for OrderWala.
 * Mirrors the exact invariants enforced in /firestore.rules.
 */

export interface SecurityTestCase {
  id: number;
  name: string;
  actorRole: 'anonymous' | 'kitchen' | 'waiter' | 'owner' | 'super_admin';
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  payload?: Record<string, unknown>;
  expectedOutcome: 'PERMISSION_DENIED' | 'ALLOWED';
  enforcedByRule: string;
}

export const DIRTY_DOZEN_CASES: SecurityTestCase[] = [
  {
    id: 1,
    name: 'Self-Role Escalation',
    actorRole: 'waiter',
    operation: 'update',
    path: '/users/waiter_uid',
    payload: { role: 'super_admin' },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'users update affectedKeys().hasOnly(["name", "updatedAt"])',
  },
  {
    id: 2,
    name: 'Cross-Tenant Order Read',
    actorRole: 'kitchen',
    operation: 'get',
    path: '/orders/order_from_other_restaurant',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'isStaffOf(existing().restaurantId)',
  },
  {
    id: 3,
    name: 'Customer Snooping Other Table Order',
    actorRole: 'anonymous',
    operation: 'get',
    path: '/orders/order_other_customer',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'existing().customerUid == request.auth.uid',
  },
  {
    id: 4,
    name: 'Ordering From Paused Restaurant',
    actorRole: 'anonymous',
    operation: 'create',
    path: '/orders/new_order_1',
    payload: { restaurantId: 'rest_paused', source: 'qr', status: 'received' },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'isRestaurantActive(incoming().restaurantId)',
  },
  {
    id: 5,
    name: 'Kitchen Tampering With Order Total',
    actorRole: 'kitchen',
    operation: 'update',
    path: '/orders/order_1',
    payload: { status: 'preparing', total: 1, paymentStatus: 'paid' },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'affectedKeys().hasOnly(["status", "preparingAt", "readyAt", "updatedAt"])',
  },
  {
    id: 6,
    name: 'Shadow Ghost Field Injection',
    actorRole: 'anonymous',
    operation: 'create',
    path: '/orders/order_shadow',
    payload: { isVipFree: true },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'isValidOrder(incoming()) keys().hasOnly([...])',
  },
  {
    id: 7,
    name: 'Path Variable ID Poisoning',
    actorRole: 'anonymous',
    operation: 'create',
    path: `/orders/${'a'.repeat(200)}`,
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'isValidId(orderId) size <= 128 && regex',
  },
  {
    id: 8,
    name: 'Forged Backdated CreatedAt Timestamp',
    actorRole: 'anonymous',
    operation: 'create',
    path: '/orders/order_backdate',
    payload: { createdAt: '2020-01-01T00:00:00Z' },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'incoming().createdAt == request.time',
  },
  {
    id: 9,
    name: 'Customer Rating Order Before Served',
    actorRole: 'anonymous',
    operation: 'update',
    path: '/orders/order_received',
    payload: { rating: 5, ratingComment: 'Great' },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'existing().status in ["served", "completed"]',
  },
  {
    id: 10,
    name: 'Owner Creating Super Admin User',
    actorRole: 'owner',
    operation: 'create',
    path: '/users/rogue_admin',
    payload: { role: 'super_admin' },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'incoming().role in ["waiter", "kitchen"]',
  },
  {
    id: 11,
    name: 'Owner Deleting Audit Log',
    actorRole: 'owner',
    operation: 'delete',
    path: '/auditLog/log_1',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'auditLog allow update, delete: if false',
  },
  {
    id: 12,
    name: 'Customer Mutating Menu Item Price',
    actorRole: 'anonymous',
    operation: 'update',
    path: '/menuItems/item_karahi',
    payload: { price: 1 },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'isOwnerOf(existing().restaurantId)',
  },
];
