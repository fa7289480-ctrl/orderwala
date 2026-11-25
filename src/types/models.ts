export type UserRole = 'super_admin' | 'owner' | 'waiter' | 'kitchen' | 'cashier';
export type Language = 'en' | 'ur';
export type RestaurantStatus = 'active' | 'paused' | 'suspended';
export type TableStatus = 'free' | 'occupied' | 'needs_bill';
export type OrderStatus = 'received' | 'preparing' | 'ready' | 'served' | 'completed' | 'cancelled';
export type PaymentStatus = 'unpaid' | 'paid';
export type PaymentMethod = 'unpaid' | 'cash' | 'card' | 'jazzcash' | 'easypaisa';
export type OrderSource = 'qr' | 'waiter';
export type ServiceRequestType = 'call_waiter' | 'request_bill' | 'water';
export type SpiceLevel = 'none' | 'mild' | 'medium' | 'hot';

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
  source: OrderSource;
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

export interface Plan {
  id: string;
  name: string;
  priceMonthly: number;
  features: string[];
  maxTables: number;
  maxStaff: number;
  maxOrdersPerMonth: number;
  hasKitchenDisplay: boolean;
  hasWaiterDashboard: boolean;
  hasReports: boolean;
}

export interface SubscriptionPayment {
  id: string;
  restaurantId: string;
  restaurantName: string;
  planId: string;
  planName: string;
  amount: number;
  period: string;
  status: 'paid' | 'due' | 'overdue';
  dueDate: string;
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
