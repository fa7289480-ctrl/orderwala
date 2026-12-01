export type UserRole = 'super_admin' | 'owner' | 'waiter' | 'kitchen' | 'cashier';
export type Language = 'en' | 'ur';
export type RestaurantStatus = 'active' | 'paused' | 'suspended';
export type SubscriptionStatus = 'trialing' | 'active' | 'grace' | 'expired' | 'suspended';
export type BillingCycle = 'monthly' | 'yearly';
export type TableStatus = 'free' | 'occupied' | 'needs_bill';
export type OrderStatus = 'received' | 'preparing' | 'ready' | 'served' | 'completed' | 'cancelled';
export type PaymentStatus = 'unpaid' | 'paid';
export type PaymentMethod = 'unpaid' | 'cash' | 'card' | 'jazzcash' | 'easypaisa' | `custom-${string}`;
export type OrderSource = 'qr' | 'waiter' | 'pos';
export type OrderType = 'dine_in' | 'takeaway' | 'delivery';
export type RefundStatus = 'none' | 'partial' | 'full';
export type ServiceRequestType = 'call_waiter' | 'request_bill' | 'water';
export type SpiceLevel = 'none' | 'mild' | 'medium' | 'hot';

export interface PaymentMethodConfig {
  id: string;
  label: string;
  type: 'cash' | 'digital';
  enabled: boolean;
  isBuiltIn?: boolean;
  accountTitle?: string;
  accountNumber?: string;
  iban?: string;
  instructions?: string;
  qrImageUrl?: string;
}

export const DEFAULT_PAYMENT_METHODS: PaymentMethodConfig[] = [
  { id: 'cash', label: 'Cash', type: 'cash', enabled: true, isBuiltIn: true },
  { id: 'card', label: 'Card', type: 'digital', enabled: true, isBuiltIn: true },
  { id: 'jazzcash', label: 'JazzCash', type: 'digital', enabled: true, isBuiltIn: true },
  { id: 'easypaisa', label: 'Easypaisa', type: 'digital', enabled: true, isBuiltIn: true },
];

export interface NotificationSettings {
  whatsappBusinessNumber?: string;
  webhookUrl?: string;
  notifyOnOrderReceived: boolean;
  notifyOnOrderReady: boolean;
  notifyOnReservation: boolean;
}

export interface Restaurant {
  id: string;
  name: string;
  slug: string;
  logoUrl?: string;
  address: string;
  city: string;
  phone?: string;
  openingHours: string;
  currency: 'Rs';
  taxRate: number;
  serviceChargePercent: number;
  targetPrepTimeMin: number;
  receiptFooter?: string;
  orderingEnabled: boolean;
  ratingsEnabled: boolean;
  defaultLang: Language;
  allowWaiterDiscount: boolean;
  planId: string;
  status: RestaurantStatus;
  ownerUid: string;
  ratingAvg?: number;
  ratingCount?: number;
  billingCycle?: BillingCycle;
  subscriptionStatus?: SubscriptionStatus;
  subscriptionExpiresAtMs?: number;
  graceUntilMs?: number;
  monthlyOrderCount?: number;
  monthlyOrderPeriod?: string;
  notificationSettings?: NotificationSettings;
  paymentMethods?: PaymentMethodConfig[];
  featureOverrides?: Partial<PlanFeatureFlags>;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  role: UserRole;
  restaurantId: string;
  active: boolean;
  emailVerified?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Category {
  id: string;
  restaurantId: string;
  nameEn: string;
  nameUr: string;
  sortOrder: number;
  visible: boolean;
}

export interface MenuVariant {
  name: string;
  priceDelta: number;
}

export interface MenuAddon {
  name: string;
  price: number;
}

export interface MenuItem {
  id: string;
  restaurantId: string;
  categoryId: string;
  nameEn: string;
  nameUr: string;
  descriptionEn: string;
  descriptionUr: string;
  price: number;
  imageUrl?: string;
  popular: boolean;
  available: boolean;
  prepTimeMin: number;
  spiceLevel: SpiceLevel;
  variants: MenuVariant[];
  addons: MenuAddon[];
  sortOrder: number;
}

export interface DiningTable {
  id: string;
  restaurantId: string;
  label: string;
  seats: number;
  status: TableStatus;
  guests: number;
  seatedAt?: unknown;
  activeSessionId: string;
  qrUrl: string;
}

export interface OrderItem {
  menuItemId: string;
  nameEn: string;
  nameUr: string;
  price: number;
  qty: number;
  variant?: string;
  addons?: string[];
  note?: string;
}

export interface Order {
  id: string;
  restaurantId: string;
  tableId: string;
  tableLabel: string;
  sessionId: string;
  customerUid: string;
  orderNumber: number;
  items: OrderItem[];
  subtotal: number;
  tax: number;
  serviceCharge: number;
  discount: number;
  discountReason?: string;
  total: number;
  kitchenNote: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod;
  paymentMethodLabel?: string;
  paidByUid?: string;
  paidByName?: string;
  paymentVerifiedAt?: unknown;
  source: OrderSource;
  orderType?: OrderType;
  customerName?: string;
  customerPhone?: string;
  deliveryAddress?: string;
  riderId?: string;
  riderName?: string;
  idempotencyKey?: string;
  inventoryDeducted?: boolean;
  refundStatus?: RefundStatus;
  refundAmount?: number;
  refundReason?: string;
  refundedBy?: string;
  refundedAt?: unknown;
  loyaltyAccountId?: string;
  loyaltyPointsEarned?: number;
  loyaltyPointsRedeemed?: number;
  cancelledBy?: string;
  cancelReason?: string;
  rating?: number;
  ratingComment?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  receivedAt?: unknown;
  preparingAt?: unknown;
  readyAt?: unknown;
  servedAt?: unknown;
  completedAt?: unknown;
  cancelledAt?: unknown;
}

export interface ServiceRequest {
  id: string;
  restaurantId: string;
  tableId: string;
  tableLabel: string;
  sessionId: string;
  customerUid: string;
  type: ServiceRequestType;
  status: 'open' | 'done';
  createdAt?: unknown;
  resolvedAt?: unknown;
}

export type PlanFeatureKey =
  | 'hasKitchenDisplay'
  | 'hasWaiterDashboard'
  | 'hasReports'
  | 'hasInventory'
  | 'hasDelivery'
  | 'hasReservations'
  | 'hasLoyalty'
  | 'showAds';

export type PlanFeatureFlags = Record<PlanFeatureKey, boolean>;

export interface Plan {
  id: string;
  name: string;
  priceMonthly: number;
  priceYearly?: number;
  gracePeriodDays?: number;
  features: string[];
  maxTables: number;
  maxStaff: number;
  maxOrdersPerMonth: number;
  hasKitchenDisplay: boolean;
  hasWaiterDashboard: boolean;
  hasReports: boolean;
  hasInventory?: boolean;
  hasDelivery?: boolean;
  hasReservations?: boolean;
  hasLoyalty?: boolean;
  showAds?: boolean;
}

export type BrandAdPlacement = 'menu_banner' | 'order_status' | 'both';

export interface BrandAd {
  id: string;
  brandName: string;
  title: string;
  tagline: string;
  ctaLabel: string;
  targetUrl: string;
  imageUrl?: string;
  placement: BrandAdPlacement;
  monthlyRateRs: number;
  active: boolean;
  impressions: number;
  clicks: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SubscriptionPayment {
  id: string;
  restaurantId: string;
  restaurantName: string;
  planId: string;
  planName: string;
  amount: number;
  billingCycle?: BillingCycle;
  period: string;
  status: 'paid' | 'due' | 'overdue';
  dueDate: string;
  paymentMethod?: string;
  referenceNote?: string;
  verifiedBy?: string;
  paidAt?: unknown;
}

export interface AuditLog {
  id: string;
  restaurantId: string;
  actorUid: string;
  actorName: string;
  actorRole: string;
  action: string;
  target: string;
  details: string;
  createdAt?: unknown;
}

export interface CartEntry {
  key: string;
  menuItemId: string;
  nameEn: string;
  nameUr: string;
  unitPrice: number;
  qty: number;
  variant?: string;
  addons: string[];
  note?: string;
}

// -----------------------------------------------------------------------------
// Inventory & Recipes
// -----------------------------------------------------------------------------

export type StockUnit = 'kg' | 'g' | 'L' | 'ml' | 'pcs';

export interface Ingredient {
  id: string;
  restaurantId: string;
  name: string;
  unit: StockUnit;
  currentStock: number;
  minStockAlert: number;
  costPerUnit: number;
  supplierId?: string;
  updatedAt?: unknown;
}

export interface Supplier {
  id: string;
  restaurantId: string;
  name: string;
  phone: string;
  category: string;
  notes?: string;
  createdAt?: unknown;
}

export interface PurchaseRecord {
  id: string;
  restaurantId: string;
  supplierId: string;
  supplierName: string;
  ingredientId: string;
  ingredientName: string;
  unit: StockUnit;
  qty: number;
  unitCost: number;
  totalCost: number;
  invoiceRef?: string;
  createdBy: string;
  createdAt?: unknown;
}

export interface RecipeIngredient {
  ingredientId: string;
  ingredientName: string;
  unit: StockUnit;
  qtyPerServing: number;
}

export interface Recipe {
  id: string;
  restaurantId: string;
  menuItemId: string;
  menuItemName: string;
  ingredients: RecipeIngredient[];
  updatedAt?: unknown;
}

export type StockMovementType = 'stock_in' | 'order_deduction' | 'wastage' | 'adjustment';

export interface StockMovement {
  id: string;
  restaurantId: string;
  ingredientId: string;
  ingredientName: string;
  unit: StockUnit;
  type: StockMovementType;
  qtyDelta: number;
  previousStock: number;
  newStock: number;
  referenceId?: string;
  reason: string;
  actorUid: string;
  actorName: string;
  createdAt?: unknown;
}

// -----------------------------------------------------------------------------
// Operations: Reservations, Delivery, Expenses, Shifts, Cash Drawer, Loyalty, Refunds
// -----------------------------------------------------------------------------

export type ReservationStatus = 'pending' | 'confirmed' | 'seated' | 'completed' | 'cancelled';

export interface Reservation {
  id: string;
  restaurantId: string;
  guestName: string;
  guestPhone: string;
  partySize: number;
  dateTimeIso: string;
  tableId?: string;
  tableLabel?: string;
  status: ReservationStatus;
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type RiderStatus = 'available' | 'busy' | 'offline';

export interface DeliveryRider {
  id: string;
  restaurantId: string;
  name: string;
  phone: string;
  vehicle: string;
  status: RiderStatus;
  createdAt?: unknown;
}

export type ExpenseCategory =
  | 'Ingredients'
  | 'Utilities'
  | 'Rent'
  | 'Salaries'
  | 'Maintenance'
  | 'Marketing'
  | 'Other';

export interface Expense {
  id: string;
  restaurantId: string;
  category: ExpenseCategory;
  title: string;
  amount: number;
  dateKey: string;
  notes?: string;
  createdBy: string;
  createdAt?: unknown;
}

export type ShiftStatus = 'scheduled' | 'clocked_in' | 'clocked_out' | 'absent';

export interface EmployeeShift {
  id: string;
  restaurantId: string;
  staffUid: string;
  staffName: string;
  role: UserRole;
  dateKey: string;
  startTime: string;
  endTime: string;
  status: ShiftStatus;
  clockedInAt?: unknown;
  clockedOutAt?: unknown;
  notes?: string;
}

export interface CashDrawerSession {
  id: string;
  restaurantId: string;
  cashierUid: string;
  cashierName: string;
  status: 'open' | 'closed';
  openingCash: number;
  cashSalesRecorded: number;
  expectedCash: number;
  closingCashActual?: number;
  variance?: number;
  notes?: string;
  openedAt?: unknown;
  closedAt?: unknown;
}

export interface LoyaltyAccount {
  id: string;
  restaurantId: string;
  customerName: string;
  phone: string;
  points: number;
  totalSpent: number;
  visits: number;
  updatedAt?: unknown;
  createdAt?: unknown;
}

export interface RefundRecord {
  id: string;
  restaurantId: string;
  orderId: string;
  orderNumber: number;
  amount: number;
  type: 'partial' | 'full';
  reason: string;
  paymentMethod: PaymentMethod;
  actorUid: string;
  actorName: string;
  createdAt?: unknown;
}
