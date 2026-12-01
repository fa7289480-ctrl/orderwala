import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileDown,
  FileSpreadsheet,
  KeyRound,
  Lock,
  PackageX,
  Plus,
  Printer,
  SlidersHorizontal,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { CreditLine } from '../components/credit-line';
import { StaffShell, type BreadcrumbItem } from '../components/layout/StaffShell';
import { BrandLogo } from '../components/shared/BrandLogo';
import { ImageUploadField } from '../components/shared/ImageUploadField';
import {
  BottomSheetModal,
  CountUpNumber,
  EASE_OUT,
  ToggleSwitch,
} from '../components/shared/MotionPrimitives';
import { ContentSkeleton } from '../components/shared/PageSkeleton';
import { SafeImage } from '../components/shared/SafeImage';
import type { SalesBarDatum } from '../components/shared/SalesBarChart';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useUnsavedChanges } from '../context/UnsavedChangesContext';
import {
  FEATURE_META,
  isFreePlan,
  resolveRestaurantFeatures,
} from '../lib/features';
import { computePnlSummary, formatRs, getRangeCutoffMs } from '../lib/pricing';
import { generateBrandedQrPdf } from '../lib/qrPdfGenerator';
import {
  buildTableQrUrl,
  getSavedQrBaseOrigin,
  isDevPreviewOrigin,
  isLocalhostOrigin,
  normalizeBaseOrigin,
  resolvePublicQrOrigin,
  setSavedQrBaseOrigin,
} from '../lib/qrUrl';
import {
  bulkUpdatePrices,
  cancelOrderWithAudit,
  createTable,
  deleteCategory,
  deleteMenuItem,
  deleteTable,
  inviteStaffAccount,
  saveCategory,
  saveMenuItem,
  subscribeAllRestaurants,
  subscribeAuditLogs,
  subscribeCategories,
  subscribeMenuItems,
  subscribePlanById,
  subscribeRestaurantById,
  subscribeRestaurantOrders,
  subscribeStaffUsers,
  subscribeTables,
  timestampToMillis,
  toggleMenuItemAvailability,
  triggerStaffPasswordReset,
  updateRestaurantSettings,
  updateStaffMember,
} from '../services/firestoreService';
import {
  processOrderRefund,
  subscribeCashDrawers,
  subscribeDeliveryRiders,
  subscribeExpenses,
  subscribeIngredients,
  subscribeLoyaltyAccounts,
  subscribePurchases,
  subscribeRecipes,
  subscribeRefunds,
  subscribeReservations,
  subscribeShifts,
  subscribeStockMovements,
  subscribeSuppliers,
  updateNotificationSettings,
} from '../services/operationsService';
import { DEFAULT_PAYMENT_METHODS } from '../types/models';
import type {
  AuditLog,
  CashDrawerSession,
  Category,
  DeliveryRider,
  DiningTable,
  EmployeeShift,
  Expense,
  Ingredient,
  LoyaltyAccount,
  MenuItem,
  NotificationSettings,
  Order,
  PaymentMethodConfig,
  Plan,
  PurchaseRecord,
  Recipe,
  RefundRecord,
  Reservation,
  Restaurant,
  SpiceLevel,
  StockMovement,
  Supplier,
  UserProfile,
} from '../types/models';

const LazyQrPdfSheetModule = lazy(() =>
  import('../components/admin/QrPdfSheetModule').then((m) => ({
    default: m.QrPdfSheetModule,
  }))
);

const LazyInventoryModule = lazy(() =>
  import('../components/admin/InventoryModule').then((m) => ({
    default: m.InventoryModule,
  }))
);

const LazyOperationsModules = lazy(() =>
  import('../components/admin/OperationsModules').then((m) => ({
    default: m.OperationsModules,
  }))
);

const LazySalesBarChart = lazy(() =>
  import('../components/shared/SalesBarChart').then((m) => ({
    default: m.SalesBarChart,
  }))
);

type AdminSection =
  | 'dashboard'
  | 'orders'
  | 'menu'
  | 'menu-editor'
  | 'tables'
  | 'tables-pdf'
  | 'table-detail'
  | 'staff'
  | 'inventory'
  | 'delivery'
  | 'reservations'
  | 'expenses'
  | 'shifts'
  | 'loyalty'
  | 'reports'
  | 'settings';

export const AdminPage: React.FC = () => {
  const reducedMotion = useReducedMotion();
  const { profile } = useAuth();
  const { showToast } = useToast();
  const { setDirtyKey, confirmLeave } = useUnsavedChanges();
  const location = useLocation();
  const navigate = useNavigate();
  const { itemId, tableId } = useParams<{ itemId?: string; tableId?: string }>();

  const section: AdminSection = useMemo(() => {
    const p = location.pathname;
    if (p.startsWith('/admin/orders')) return 'orders';
    if (p === '/admin/menu/new' || p.startsWith('/admin/menu/')) return 'menu-editor';
    if (p.startsWith('/admin/menu')) return 'menu';
    if (p === '/admin/tables/pdf') return 'tables-pdf';
    if (p.startsWith('/admin/tables/') && tableId) return 'table-detail';
    if (p.startsWith('/admin/tables')) return 'tables';
    if (p.startsWith('/admin/staff')) return 'staff';
    if (p.startsWith('/admin/inventory')) return 'inventory';
    if (p.startsWith('/admin/delivery')) return 'delivery';
    if (p.startsWith('/admin/reservations')) return 'reservations';
    if (p.startsWith('/admin/expenses')) return 'expenses';
    if (p.startsWith('/admin/shifts')) return 'shifts';
    if (p.startsWith('/admin/loyalty')) return 'loyalty';
    if (p.startsWith('/admin/reports')) return 'reports';
    if (p.startsWith('/admin/settings')) return 'settings';
    return 'dashboard';
  }, [location.pathname, tableId]);

  const [selectedRestId, setSelectedRestId] = useState<string>(
    profile?.restaurantId || ''
  );
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [tables, setTables] = useState<DiningTable[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [staff, setStaff] = useState<UserProfile[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

  // Operations & Inventory states
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [purchases, setPurchases] = useState<PurchaseRecord[]>([]);
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [stockMovements, setStockMovements] = useState<StockMovement[]>([]);
  const [riders, setRiders] = useState<DeliveryRider[]>([]);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [shifts, setShifts] = useState<EmployeeShift[]>([]);
  const [cashDrawers, setCashDrawers] = useState<CashDrawerSession[]>([]);
  const [loyaltyAccounts, setLoyaltyAccounts] = useState<LoyaltyAccount[]>([]);
  const [refunds, setRefunds] = useState<RefundRecord[]>([]);

  const [chartWindow, setChartWindow] = useState<7 | 30>(7);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittingAction, setSubmittingAction] = useState(false);

  // Menu form states
  const [catNameEn, setCatNameEn] = useState('');
  const [catNameUr, setCatNameUr] = useState('');
  const [itemDraft, setItemDraft] = useState<Partial<MenuItem>>({});
  const [itemFormDirty, setItemFormDirty] = useState(false);
  const [bulkPercent, setBulkPercent] = useState('5');

  // Inventory filter & tab states
  const [invMode, setInvMode] = useState<'raw' | 'dishes'>('raw');
  const [invFilter, setInvFilter] = useState<'all' | 'available' | 'out'>('all');
  const [invCatFilter, setInvCatFilter] = useState<string>('all');
  const [invSearch, setInvSearch] = useState('');

  // Tables form
  const [newTableLabel, setNewTableLabel] = useState('');
  const [newTableSeats, setNewTableSeats] = useState('4');
  const [printQRMode, setPrintQRMode] = useState(false);
  const [pdfExportingId, setPdfExportingId] = useState<string | null>(null);
  const [qrBaseInput, setQrBaseInput] = useState<string>(() => getSavedQrBaseOrigin());
  const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const resolvedQrOrigin = useMemo(() => resolvePublicQrOrigin(qrBaseInput), [qrBaseInput]);

  // Staff form
  const [staffName, setStaffName] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffPass, setStaffPass] = useState<string>('');
  const [staffRole, setStaffRole] = useState<'kitchen' | 'waiter' | 'cashier'>('waiter');

  // Orders & Reports filter & cancel/refund
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState('all');
  const [reportRange, setReportRange] = useState<'today' | '7d' | '30d' | 'all'>('7d');
  const [showFiltersMobile, setShowFiltersMobile] = useState(false);
  const [cancelTarget, setCancelTarget] = useState<Order | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [refundTarget, setRefundTarget] = useState<Order | null>(null);
  const [refundAmount, setRefundAmount] = useState('');
  const [refundReason, setRefundReason] = useState('');

  // Settings form
  const [settingsDraft, setSettingsDraft] = useState<Partial<Restaurant>>({});
  const [settingsDirty, setSettingsDirty] = useState(false);
  const [notifDraft, setNotifDraft] = useState<NotificationSettings>({
    whatsappBusinessNumber: '',
    webhookUrl: '',
    notifyOnOrderReceived: true,
    notifyOnOrderReady: true,
    notifyOnReservation: true,
  });

  useEffect(() => {
    if (profile?.restaurantId) {
      setSelectedRestId(profile.restaurantId);
    } else if (profile?.role === 'super_admin') {
      return subscribeAllRestaurants((list) => {
        setRestaurants(list);
        if (list.length > 0 && !selectedRestId) setSelectedRestId(list[0].id);
      });
    }
  }, [profile?.restaurantId, profile?.role, selectedRestId]);

  useEffect(() => {
    if (!selectedRestId) return;
    const unsubs = [
      subscribeRestaurantById(selectedRestId, (r) => {
        setRestaurant(r);
        if (r) {
          setSettingsDraft(r);
          setSettingsDirty(false);
          if (r.notificationSettings) {
            setNotifDraft(r.notificationSettings);
          }
        }
      }),
      subscribeCategories(selectedRestId, setCategories),
      subscribeMenuItems(selectedRestId, setMenuItems),
      subscribeTables(selectedRestId, setTables),
      subscribeRestaurantOrders(selectedRestId, setOrders),
      subscribeStaffUsers(selectedRestId, setStaff),
      subscribeAuditLogs(setAuditLogs, selectedRestId),
      subscribeIngredients(selectedRestId, setIngredients),
      subscribeSuppliers(selectedRestId, setSuppliers),
      subscribePurchases(selectedRestId, setPurchases),
      subscribeRecipes(selectedRestId, setRecipes),
      subscribeStockMovements(selectedRestId, setStockMovements),
      subscribeDeliveryRiders(selectedRestId, setRiders),
      subscribeReservations(selectedRestId, setReservations),
      subscribeExpenses(selectedRestId, setExpenses),
      subscribeShifts(selectedRestId, setShifts),
      subscribeCashDrawers(selectedRestId, setCashDrawers),
      subscribeLoyaltyAccounts(selectedRestId, setLoyaltyAccounts),
      subscribeRefunds(selectedRestId, setRefunds),
    ];
    return () => {
      for (const u of unsubs) u();
    };
  }, [selectedRestId]);

  useEffect(() => {
    if (!restaurant?.planId) return;
    return subscribePlanById(restaurant.planId, setPlan);
  }, [restaurant?.planId]);

  const hasFeatureConfig = Boolean(plan || restaurant?.featureOverrides);
  const features = useMemo(
    () => resolveRestaurantFeatures(plan, restaurant),
    [plan, restaurant]
  );

  const lockedNavKeys = useMemo(() => {
    if (!hasFeatureConfig) return [];
    const locked: string[] = [];
    if (!features.hasInventory) locked.push('inventory');
    if (!features.hasDelivery) locked.push('delivery');
    if (!features.hasReservations) locked.push('reservations');
    if (!features.hasLoyalty) locked.push('loyalty');
    if (!features.hasReports) locked.push('reports');
    return locked;
  }, [hasFeatureConfig, features]);

  // Populate Dish Editor draft when entering /admin/menu/new or /admin/menu/:itemId
  const isNewDishRoute = location.pathname === '/admin/menu/new';
  useEffect(() => {
    if (section !== 'menu-editor') {
      setItemFormDirty(false);
      return;
    }
    if (isNewDishRoute) {
      setItemDraft({
        categoryId: categories[0]?.id || '',
        nameEn: '',
        nameUr: '',
        descriptionEn: '',
        descriptionUr: '',
        price: 450,
        popular: false,
        available: true,
        prepTimeMin: 15,
        spiceLevel: 'medium',
        variants: [],
        addons: [],
        sortOrder: menuItems.length + 1,
      });
      setItemFormDirty(false);
    } else if (itemId) {
      const found = menuItems.find((m) => m.id === itemId);
      if (found) {
        setItemDraft(found);
        setItemFormDirty(false);
      }
    }
  }, [section, isNewDishRoute, itemId, categories, menuItems]);

  // Sync unsaved form flags
  useEffect(() => {
    setDirtyKey('admin-menu-item', section === 'menu-editor' && itemFormDirty);
  }, [section, itemFormDirty, setDirtyKey]);

  useEffect(() => {
    setDirtyKey('admin-settings', section === 'settings' && settingsDirty);
  }, [section, settingsDirty, setDirtyKey]);

  useEffect(() => {
    const dirtyStaff =
      section === 'staff' &&
      (staffName.trim().length > 0 || staffEmail.trim().length > 0 || staffPass.length > 0);
    setDirtyKey('admin-staff', dirtyStaff);
  }, [section, staffName, staffEmail, staffPass, setDirtyKey]);

  useEffect(() => {
    return () => {
      setDirtyKey('admin-menu-item', false);
      setDirtyKey('admin-settings', false);
      setDirtyKey('admin-staff', false);
    };
  }, [setDirtyKey]);

  const flash = (msg: string) => {
    setNotice(msg);
    setErrorMsg(null);
    showToast(msg, 'success');
    window.setTimeout(() => setNotice(null), 4000);
  };

  // Dashboard Metrics
  const nonCancelledOrders = useMemo(
    () => orders.filter((o) => o.status !== 'cancelled'),
    [orders]
  );

  const todayOrders = useMemo(() => {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    return nonCancelledOrders.filter(
      (o) => timestampToMillis(o.createdAt) >= startOfDay.getTime()
    );
  }, [nonCancelledOrders]);

  const todayRevenue = useMemo(
    () => todayOrders.reduce((s, o) => s + o.total, 0),
    [todayOrders]
  );
  const avgOrderValue = useMemo(
    () => (todayOrders.length > 0 ? Math.round(todayRevenue / todayOrders.length) : 0),
    [todayOrders.length, todayRevenue]
  );
  const tablesInUse = useMemo(
    () => tables.filter((t) => t.status !== 'free').length,
    [tables]
  );
  const cancelledCount = useMemo(
    () => orders.filter((o) => o.status === 'cancelled').length,
    [orders]
  );

  const salesChartData: SalesBarDatum[] = useMemo(() => {
    const days: SalesBarDatum[] = [];
    const now = new Date();
    for (let i = chartWindow - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const start = d.getTime();
      const end = start + 86400000;
      const dayOrders = nonCancelledOrders.filter((o) => {
        const ms = timestampToMillis(o.createdAt);
        return ms >= start && ms < end;
      });
      days.push({
        label:
          chartWindow === 7
            ? d.toLocaleDateString('en-US', { weekday: 'short' })
            : `${d.getDate()}/${d.getMonth() + 1}`,
        value: dayOrders.reduce((s, o) => s + o.total, 0),
        count: dayOrders.length,
      });
    }
    return days;
  }, [nonCancelledOrders, chartWindow]);

  const popularDishes = useMemo(() => {
    const map = new Map<string, { name: string; qty: number; revenue: number }>();
    for (const o of nonCancelledOrders) {
      for (const it of o.items) {
        const prev = map.get(it.nameEn) || { name: it.nameEn, qty: 0, revenue: 0 };
        prev.qty += it.qty;
        prev.revenue += it.price * it.qty;
        map.set(it.nameEn, prev);
      }
    }
    return [...map.values()].sort((a, b) => b.qty - a.qty).slice(0, 6);
  }, [nonCancelledOrders]);

  const busiestHours = useMemo(() => {
    const buckets = new Map<number, number>();
    for (const o of nonCancelledOrders) {
      const hr = new Date(timestampToMillis(o.createdAt)).getHours();
      buckets.set(hr, (buckets.get(hr) || 0) + 1);
    }
    return [...buckets.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([hr, count]) => ({
        label: `${hr % 12 || 12}:00 ${hr >= 12 ? 'PM' : 'AM'}`,
        count,
      }));
  }, [nonCancelledOrders]);

  // Orders & Reports filtered
  const rangedOrders = useMemo(() => {
    const now = Date.now();
    const cutoff =
      reportRange === 'today'
        ? new Date().setHours(0, 0, 0, 0)
        : reportRange === '7d'
        ? now - 7 * 86400000
        : reportRange === '30d'
        ? now - 30 * 86400000
        : 0;

    return orders.filter((o) => {
      if (section === 'reports' && timestampToMillis(o.createdAt) < cutoff) return false;
      if (orderStatusFilter !== 'all' && o.status !== orderStatusFilter) return false;
      if (orderSearch.trim()) {
        const q = orderSearch.trim().toLowerCase();
        const hit =
          o.tableLabel.toLowerCase().includes(q) ||
          String(o.orderNumber).includes(q) ||
          o.items.some((i) => i.nameEn.toLowerCase().includes(q));
        if (!hit) return false;
      }
      return true;
    });
  }, [orders, reportRange, orderStatusFilter, orderSearch, section]);

  const reportSummary = useMemo(() => {
    const valid = rangedOrders.filter((o) => o.status !== 'cancelled');
    const revenue = valid.reduce((s, o) => s + o.total, 0);
    const tax = valid.reduce((s, o) => s + o.tax, 0);
    const split: Record<string, number> = { cash: 0, card: 0, jazzcash: 0, easypaisa: 0, unpaid: 0 };
    for (const o of valid) {
      split[o.paymentMethod] = (split[o.paymentMethod] || 0) + o.total;
    }
    return { count: valid.length, revenue, tax, split };
  }, [rangedOrders]);

  const ratedOrders = useMemo(
    () => orders.filter((o) => typeof o.rating === 'number' && o.rating > 0),
    [orders]
  );

  const inventoryItems = useMemo(() => {
    const q = invSearch.trim().toLowerCase();
    return menuItems.filter((item) => {
      if (invFilter === 'available' && !item.available) return false;
      if (invFilter === 'out' && item.available) return false;
      if (invCatFilter !== 'all' && item.categoryId !== invCatFilter) return false;
      if (q && !item.nameEn.toLowerCase().includes(q) && !item.nameUr.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [menuItems, invFilter, invCatFilter, invSearch]);

  const categoryNameMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const c of categories) m.set(c.id, c.nameEn);
    return m;
  }, [categories]);

  const detailTable = useMemo(
    () => (tableId ? tables.find((t) => t.id === tableId) || null : null),
    [tables, tableId]
  );

  const pnlSummary = useMemo(() => {
    const cutoffMs = getRangeCutoffMs(reportRange);
    return computePnlSummary({
      grossSales: reportSummary.revenue,
      cutoffMs,
      refunds: refunds.map((r) => ({
        amount: r.amount,
        createdAtMs: timestampToMillis(r.createdAt),
      })),
      purchases: purchases.map((p) => ({
        totalCost: p.totalCost,
        createdAtMs: timestampToMillis(p.createdAt),
      })),
      expenses: expenses.map((ex) => ({
        amount: ex.amount,
        dateKey: ex.dateKey,
        createdAtMs: timestampToMillis(ex.createdAt),
      })),
    });
  }, [reportSummary.revenue, reportRange, refunds, purchases, expenses]);

  // Handlers
  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restaurant || !catNameEn.trim() || submittingAction) return;
    setSubmittingAction(true);
    try {
      await saveCategory({
        restaurantId: restaurant.id,
        nameEn: catNameEn,
        nameUr: catNameUr,
        sortOrder: categories.length + 1,
        visible: true,
      });
      setCatNameEn('');
      setCatNameUr('');
      flash('Category saved.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save category.');
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleSaveMenuItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restaurant || submittingAction) return;
    setSubmittingAction(true);
    try {
      await saveMenuItem(
        {
          id: itemDraft.id,
          restaurantId: restaurant.id,
          categoryId: itemDraft.categoryId || categories[0]?.id || '',
          nameEn: itemDraft.nameEn || 'Untitled Dish',
          nameUr: itemDraft.nameUr || '',
          descriptionEn: itemDraft.descriptionEn || '',
          descriptionUr: itemDraft.descriptionUr || '',
          price: Number(itemDraft.price || 0),
          imageUrl: itemDraft.imageUrl || '',
          popular: Boolean(itemDraft.popular),
          available: itemDraft.available ?? true,
          prepTimeMin: Number(itemDraft.prepTimeMin || 15),
          spiceLevel: (itemDraft.spiceLevel as SpiceLevel) || 'medium',
          variants: itemDraft.variants || [],
          addons: itemDraft.addons || [],
          sortOrder: itemDraft.sortOrder ?? menuItems.length + 1,
        },
        profile
      );
      setItemFormDirty(false);
      setDirtyKey('admin-menu-item', false);
      flash('Menu item saved.');
      navigate('/admin/menu');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save menu item.');
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleExportMenuCsv = () => {
    const header = 'nameEn,nameUr,price,categoryId,popular,available,descriptionEn\n';
    const rows = menuItems
      .map(
        (m) =>
          `"${m.nameEn.replace(/"/g, '""')}","${m.nameUr.replace(/"/g, '""')}",${m.price},${m.categoryId},${m.popular},${m.available},"${m.descriptionEn.replace(/"/g, '""')}"`
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${restaurant?.slug || 'menu'}-items.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const parseCsvLine = (line: string): string[] => {
    const cells: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        cells.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    cells.push(current.trim());
    return cells;
  };

  const handleImportMenuCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file || !restaurant || submittingAction) return;
    setSubmittingAction(true);
    setErrorMsg(null);
    try {
      const text = await file.text();
      const lines = text.split(/\r?\n/).slice(1).filter((l) => l.trim().length > 0);
      let imported = 0;
      for (const line of lines) {
        const cols = parseCsvLine(line);
        const parsedPrice = Number(cols[2]);
        if (!cols[0] || !Number.isFinite(parsedPrice) || parsedPrice <= 0) continue;
        await saveMenuItem(
          {
            restaurantId: restaurant.id,
            categoryId: cols[3] || categories[0]?.id || '',
            nameEn: cols[0],
            nameUr: cols[1] || '',
            price: Math.round(parsedPrice),
            popular: cols[4] === 'true',
            available: cols[5] !== 'false',
            descriptionEn: cols[6] || '',
            descriptionUr: '',
            prepTimeMin: 15,
            spiceLevel: 'medium',
            variants: [],
            addons: [],
            sortOrder: menuItems.length + imported + 1,
          },
          profile
        );
        imported += 1;
      }
      flash(`Imported ${imported} menu items from CSV.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to import menu CSV.');
    } finally {
      input.value = '';
      setSubmittingAction(false);
    }
  };

  const handleExportOrdersCsv = () => {
    const header = 'orderNumber,table,status,paymentMethod,subtotal,tax,discount,total\n';
    const rows = rangedOrders
      .map(
        (o) =>
          `${o.orderNumber},${o.tableLabel},${o.status},${o.paymentMethodLabel || o.paymentMethod},${o.subtotal},${o.tax},${o.discount},${o.total}`
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${restaurant?.slug || 'orders'}-report.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleAddTable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restaurant || !newTableLabel.trim() || submittingAction) return;
    if (plan && tables.length >= plan.maxTables) {
      setErrorMsg(`Plan limit reached (${plan.maxTables} tables). Upgrade to Pro for more tables.`);
      return;
    }
    setSubmittingAction(true);
    try {
      await createTable({
        restaurantId: restaurant.id,
        restaurantSlug: restaurant.slug,
        label: newTableLabel,
        seats: Number(newTableSeats) || 4,
      });
      setNewTableLabel('');
      flash('Table created with QR code.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to create table.');
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleQuickPdfDownload = async (targetTables: DiningTable[], key: string) => {
    if (!restaurant) return;
    if (targetTables.length === 0) {
      setErrorMsg('Add at least one table before downloading PDF QR sheets.');
      return;
    }
    setPdfExportingId(key);
    try {
      const res = await generateBrandedQrPdf({
        restaurant,
        tables: targetTables,
        originUrl: resolvedQrOrigin,
        paperSize: 'a4',
        layout: targetTables.length === 1 ? 'poster-1' : 'grid-6',
        theme: 'heritage-cream',
        headline: 'Scan to View Menu & Order',
        subtitle: 'Point your phone camera at the code — no app required.',
        footerNote: restaurant.phone ? `${restaurant.city} · ${restaurant.phone}` : restaurant.city,
        showSeats: true,
        showScanUrl: false,
        showCutGuides: true,
      });
      flash(`Downloaded ${res.filename}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to generate PDF QR sheet.');
    } finally {
      setPdfExportingId(null);
    }
  };

  const handleInviteStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restaurant || submittingAction) return;
    if (plan && staff.length >= plan.maxStaff) {
      setErrorMsg(`Staff limit reached (${plan.maxStaff} accounts) on ${plan.name} plan.`);
      return;
    }
    setErrorMsg(null);
    setSubmittingAction(true);
    try {
      const { verificationSent } = await inviteStaffAccount({
        restaurantId: restaurant.id,
        name: staffName,
        email: staffEmail,
        password: staffPass,
        role: staffRole,
        actor: profile,
      });
      setStaffName('');
      setStaffEmail('');
      setStaffPass('');
      setDirtyKey('admin-staff', false);
      flash(
        verificationSent
          ? 'Staff account created and verification email dispatched.'
          : 'Staff account created.'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to create staff account.';
      setErrorMsg(msg);
      showToast(msg, 'error');
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restaurant || submittingAction) return;
    setSubmittingAction(true);
    try {
      await updateRestaurantSettings(restaurant.id, {
        name: settingsDraft.name || restaurant.name,
        logoUrl: settingsDraft.logoUrl || '',
        address: settingsDraft.address || restaurant.address,
        city: settingsDraft.city || restaurant.city,
        phone: settingsDraft.phone || '',
        openingHours: settingsDraft.openingHours || restaurant.openingHours,
        taxRate: Number(settingsDraft.taxRate ?? 16),
        serviceChargePercent: Number(settingsDraft.serviceChargePercent ?? 0),
        targetPrepTimeMin: Number(settingsDraft.targetPrepTimeMin ?? 15),
        receiptFooter: settingsDraft.receiptFooter || '',
        orderingEnabled: settingsDraft.orderingEnabled ?? true,
        ratingsEnabled: settingsDraft.ratingsEnabled ?? true,
        defaultLang: (settingsDraft.defaultLang as 'en' | 'ur') || 'en',
        allowWaiterDiscount: settingsDraft.allowWaiterDiscount ?? true,
        paymentMethods: settingsDraft.paymentMethods || DEFAULT_PAYMENT_METHODS,
      });
      setSettingsDirty(false);
      setDirtyKey('admin-settings', false);
      flash('Restaurant settings updated.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleSaveNotifications = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restaurant || submittingAction) return;
    setSubmittingAction(true);
    try {
      await updateNotificationSettings(restaurant.id, notifDraft);
      flash('Notification preferences saved.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save notifications.');
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleRefundSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refundTarget || !profile || submittingAction) return;
    setSubmittingAction(true);
    try {
      await processOrderRefund({
        orderId: refundTarget.id,
        amount: Number(refundAmount),
        reason: refundReason,
        actor: profile,
      });
      setRefundTarget(null);
      setRefundAmount('');
      setRefundReason('');
      flash('Order refund recorded and logged.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Refund failed.');
    } finally {
      setSubmittingAction(false);
    }
  };

  const shellMeta: {
    pageTitle: string;
    pageSubtitle: string;
    breadcrumbs?: BreadcrumbItem[];
    backTo?: string;
    backLabel?: string;
  } = useMemo(() => {
    const planLabel = plan
      ? `${plan.name} (${plan.priceMonthly === 0 ? 'Free · Ad-Supported' : `${formatRs(plan.priceMonthly)}/mo`}) · ${restaurant?.city || ''}`
      : restaurant?.city || 'Owner console';

    switch (section) {
      case 'orders':
        return { pageTitle: 'Orders', pageSubtitle: 'Live restaurant orders & cancellations' };
      case 'menu':
        return { pageTitle: 'Menu', pageSubtitle: `${menuItems.length} dishes · ${categories.length} categories` };
      case 'menu-editor':
        return {
          pageTitle: isNewDishRoute ? 'New Dish' : itemDraft.nameEn || 'Edit Dish',
          pageSubtitle: 'Printed menu item details',
          breadcrumbs: [
            { label: 'Menu', to: '/admin/menu' },
            { label: isNewDishRoute ? 'New Dish' : itemDraft.nameEn || 'Edit Dish' },
          ],
          backTo: '/admin/menu',
          backLabel: 'Menu',
        };
      case 'tables':
        return { pageTitle: 'Tables & QR', pageSubtitle: `${tables.length} active dining tables` };
      case 'tables-pdf':
        return {
          pageTitle: 'Branded PDF QR Studio',
          pageSubtitle: 'Configure layout & print-ready PDF QR sheets',
          breadcrumbs: [
            { label: 'Tables & QR', to: '/admin/tables' },
            { label: 'PDF QR Studio' },
          ],
          backTo: '/admin/tables',
          backLabel: 'Tables & QR',
        };
      case 'table-detail':
        return {
          pageTitle: detailTable ? `Table ${detailTable.label}` : 'Table Details',
          pageSubtitle: detailTable ? `${detailTable.seats} seats · ${detailTable.status}` : 'QR & floor status',
          breadcrumbs: [
            { label: 'Tables & QR', to: '/admin/tables' },
            { label: detailTable ? `Table ${detailTable.label}` : 'Details' },
          ],
          backTo: '/admin/tables',
          backLabel: 'Tables & QR',
        };
      case 'staff':
        return {
          pageTitle: 'Staff',
          pageSubtitle: `${staff.length} / ${plan?.maxStaff ?? '∞'} staff accounts`,
        };
      case 'inventory':
        return {
          pageTitle: 'Inventory',
          pageSubtitle: `${ingredients.filter((i) => i.currentStock <= i.minStockAlert).length} low-stock ingredients · ${menuItems.filter((m) => !m.available).length} dishes 86'd`,
        };
      case 'delivery':
        return {
          pageTitle: 'Delivery & Riders',
          pageSubtitle: `${riders.length} riders · ${orders.filter((o) => o.orderType === 'delivery' && o.status !== 'completed' && o.status !== 'cancelled').length} active deliveries`,
        };
      case 'reservations':
        return {
          pageTitle: 'Table Reservations',
          pageSubtitle: `${reservations.filter((r) => r.status === 'confirmed' || r.status === 'pending').length} upcoming bookings`,
        };
      case 'expenses':
        return {
          pageTitle: 'Expenses',
          pageSubtitle: `Operating costs ledger (${expenses.length} entries)`,
        };
      case 'shifts':
        return {
          pageTitle: 'Shifts & Cash Drawers',
          pageSubtitle: 'Staff roster attendance & POS cash reconciliation',
        };
      case 'loyalty':
        return {
          pageTitle: 'Customer Loyalty',
          pageSubtitle: `${loyaltyAccounts.length} enrolled loyalty members`,
        };
      case 'reports':
        return { pageTitle: 'Reports & P&L', pageSubtitle: 'Sales trends, P&L summary, refunds & audit logs' };
      case 'settings':
        return { pageTitle: 'Settings', pageSubtitle: 'Branch details, notifications, taxes & ratings inbox' };
      default:
        return {
          pageTitle: restaurant?.name || 'Owner Dashboard',
          pageSubtitle: planLabel,
        };
    }
  }, [section, plan, restaurant, menuItems, categories.length, isNewDishRoute, itemDraft.nameEn, tables.length, detailTable, staff.length, ingredients, riders.length, orders, reservations, expenses.length, loyaltyAccounts.length]);

  const headerActions =
    profile?.role === 'super_admin' && restaurants.length > 0 ? (
      <select
        aria-label="Select branch"
        value={selectedRestId}
        onChange={(e) => setSelectedRestId(e.target.value)}
        className="min-h-[44px] px-3 py-1.5 bg-card border border-hairline rounded-[6px] text-xs font-medium text-ink"
      >
        {restaurants.map((r) => (
          <option key={r.id} value={r.id}>
            {r.name}
          </option>
        ))}
      </select>
    ) : undefined;

  return (
    <StaffShell
      pageTitle={shellMeta.pageTitle}
      pageSubtitle={shellMeta.pageSubtitle}
      restaurantName={restaurant?.name}
      logoUrl={restaurant?.logoUrl}
      breadcrumbs={shellMeta.breadcrumbs}
      backTo={shellMeta.backTo}
      backLabel={shellMeta.backLabel}
      headerActions={headerActions}
      lockedNavKeys={lockedNavKeys}
      footer={<CreditLine className="border-t border-hairline" />}
    >
      <div className="space-y-6">
        {notice && (
          <div role="status" className="bg-kiwi/25 border border-forest rounded-[6px] px-4 py-3 text-xs font-medium text-ink no-print">
            {notice}
          </div>
        )}
        {errorMsg && (
          <div role="alert" className="bg-tomato/10 border border-tomato rounded-[6px] px-4 py-3 text-xs font-medium text-ink no-print">
            {errorMsg}
          </div>
        )}

        {/* Subscription Status / Expiry Warning */}
        {restaurant && (restaurant.subscriptionStatus === 'expired' || restaurant.subscriptionStatus === 'suspended' || (restaurant.subscriptionExpiresAtMs && restaurant.subscriptionExpiresAtMs - Date.now() < 7 * 86400000)) && (
          <div className="bg-sunshine/25 dark:bg-carrot/15 border border-carrot rounded-[6px] px-4 py-3 text-xs text-ink flex flex-wrap items-center justify-between gap-2 no-print">
            <span>
              <strong>Subscription Notice:</strong> Status is{' '}
              <strong className="capitalize">{restaurant.subscriptionStatus || restaurant.status}</strong>
              {restaurant.subscriptionExpiresAtMs
                ? ` · Period ends ${new Date(restaurant.subscriptionExpiresAtMs).toLocaleDateString()}`
                : ''}. Contact platform Super Admin to renew.
            </span>
          </div>
        )}

        {/* 1. DASHBOARD */}
        {section === 'dashboard' && (
          <div className="space-y-6">
            <section className="grid grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
              <div className="bg-card border border-hairline rounded-[6px] p-4 flex flex-col justify-between">
                <div className="text-xs text-muted">Today’s revenue</div>
                <div className="font-display text-2xl font-semibold text-carrot tabular-nums mt-1">
                  <CountUpNumber value={todayRevenue} formatter={formatRs} />
                </div>
              </div>
              <div className="bg-card border border-hairline rounded-[6px] p-4 flex flex-col justify-between">
                <div className="text-xs text-muted">Today’s orders</div>
                <div className="font-display text-2xl font-semibold text-ink tabular-nums mt-1">
                  <CountUpNumber value={todayOrders.length} />
                </div>
              </div>
              <div className="bg-card border border-hairline rounded-[6px] p-4 flex flex-col justify-between">
                <div className="text-xs text-muted">Average order value</div>
                <div className="font-display text-2xl font-semibold text-ink tabular-nums mt-1">
                  <CountUpNumber value={avgOrderValue} formatter={formatRs} />
                </div>
              </div>
              <div className="bg-card border border-hairline rounded-[6px] p-4 flex flex-col justify-between">
                <div className="text-xs text-muted">Tables in use</div>
                <div className="font-display text-2xl font-semibold text-ink tabular-nums mt-1">
                  <CountUpNumber value={tablesInUse} /> / {tables.length}
                </div>
              </div>
            </section>

            {/* Plan, Quota & Enabled Features Summary */}
            {plan && (
              <section className="bg-card border border-hairline rounded-[6px] p-4 md:p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-dashed border-hairline">
                  <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                    <span className="font-display text-base font-semibold text-ink">
                      {plan.name}
                    </span>
                    <span className="text-xs font-semibold tabular-nums text-carrot">
                      {isFreePlan(plan) || plan.priceMonthly === 0
                        ? 'Free · Rs 0/mo'
                        : `${formatRs(plan.priceMonthly)}/mo`}
                    </span>
                    {features.showAds && (
                      <span className="text-xs font-medium text-forest dark:text-sunshine">
                        · Sponsor brand ads active on QR menu
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-muted tabular-nums">
                    Tables {tables.length}/{plan.maxTables} · Staff {staff.length}/{plan.maxStaff}
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-2 text-xs">
                  {FEATURE_META.map((feat) => {
                    const on = features[feat.key];
                    return (
                      <div
                        key={feat.key}
                        className={`flex items-center gap-1.5 min-w-0 ${
                          on
                            ? feat.key === 'showAds'
                              ? 'text-carrot font-medium'
                              : 'text-ink font-medium'
                            : 'text-muted opacity-65'
                        }`}
                      >
                        {on ? (
                          <CheckCircle2
                            className={`w-3.5 h-3.5 shrink-0 ${
                              feat.key === 'showAds'
                                ? 'text-carrot'
                                : 'text-forest dark:text-kiwi'
                            }`}
                            aria-hidden="true"
                          />
                        ) : (
                          <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        )}
                        <span className="truncate">{feat.label}</span>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <section className="lg:col-span-8 bg-card border border-hairline rounded-[6px] p-4 md:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-lg font-semibold text-ink">Sales Trend</h2>
                    <p className="text-xs text-muted">Peak day highlighted in Sunshine</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {[7, 30].map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setChartWindow(d as 7 | 30)}
                        className={`text-xs ${
                          chartWindow === d ? 'btn-primary' : 'btn-secondary'
                        }`}
                      >
                        {d} days
                      </button>
                    ))}
                  </div>
                </div>
                <Suspense fallback={<ContentSkeleton />}>
                  <LazySalesBarChart data={salesChartData} />
                </Suspense>
              </section>

              <section className="lg:col-span-4 bg-card border border-hairline rounded-[6px] p-4 md:p-6 space-y-4">
                <h2 className="font-display text-lg font-semibold text-ink">Popular Dishes</h2>
                {popularDishes.length === 0 ? (
                  <p className="text-xs text-muted">No order history yet.</p>
                ) : (
                  <ul className="space-y-3 text-sm">
                    {popularDishes.map((d) => (
                      <li key={d.name} className="flex items-baseline">
                        <span className="truncate font-medium text-ink">
                          {d.name} ({d.qty})
                        </span>
                        <span className="dotted-leader" aria-hidden="true" />
                        <span className="tabular-nums text-xs text-muted shrink-0">
                          {formatRs(d.revenue)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}

                <div className="pt-3 border-t border-dashed border-hairline space-y-2">
                  <h3 className="text-xs font-semibold text-ink">Busiest Hours</h3>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    {busiestHours.map((b) => (
                      <div
                        key={b.label}
                        className="border border-hairline bg-cream rounded-[6px] px-2.5 py-1.5 flex justify-between tabular-nums"
                      >
                        <span>{b.label}</span>
                        <span className="font-semibold">{b.count}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </section>
            </div>

            <section className="bg-card border border-hairline rounded-[6px] p-4 md:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-lg font-semibold text-ink">Recent Orders</h2>
                <div className="flex items-center gap-3">
                  <span className="text-xs text-muted tabular-nums">
                    Cancellations: {cancelledCount}
                  </span>
                  <button
                    type="button"
                    onClick={() => navigate('/admin/orders')}
                    className="btn-ghost text-xs text-forest dark:text-kiwi underline underline-offset-4"
                  >
                    View all
                  </button>
                </div>
              </div>
              <div className="md:hidden space-y-3">
                {orders.slice(0, 8).map((o) => (
                  <div
                    key={o.id}
                    className="border border-hairline bg-cream rounded-[6px] p-3 space-y-2 text-sm"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium tabular-nums">
                        #{o.orderNumber} · {o.tableLabel}
                      </span>
                      <span className="font-semibold tabular-nums">{formatRs(o.total)}</span>
                    </div>
                    <div className="text-xs text-muted truncate">
                      {o.items.map((i) => `${i.qty}x ${i.nameEn}`).join(', ')}
                    </div>
                    <div
                      className={`text-xs font-medium capitalize ${
                        o.status === 'cancelled'
                          ? 'text-tomato'
                          : o.status === 'ready' || o.status === 'completed'
                          ? 'text-forest dark:text-kiwi'
                          : 'text-ink'
                      }`}
                    >
                      {o.status}
                    </div>
                  </div>
                ))}
              </div>
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-sm text-start">
                  <thead className="border-b border-hairline text-xs text-muted">
                    <tr>
                      <th className="py-2 pe-4">Order</th>
                      <th className="py-2 pe-4">Table</th>
                      <th className="py-2 pe-4">Items</th>
                      <th className="py-2 pe-4">Status</th>
                      <th className="py-2 text-end">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-hairline">
                    {orders.slice(0, 8).map((o) => (
                      <tr key={o.id} className="h-12">
                        <td className="py-2 pe-4 font-medium tabular-nums">#{o.orderNumber}</td>
                        <td className="py-2 pe-4">{o.tableLabel}</td>
                        <td className="py-2 pe-4 text-xs text-muted truncate max-w-[240px]">
                          {o.items.map((i) => `${i.qty}x ${i.nameEn}`).join(', ')}
                        </td>
                        <td className="py-2 pe-4 text-xs">
                          <span
                            className={`font-medium capitalize ${
                              o.status === 'cancelled'
                                ? 'text-tomato'
                                : o.status === 'ready' || o.status === 'completed'
                                ? 'text-forest dark:text-kiwi'
                                : 'text-ink'
                            }`}
                          >
                            {o.status}
                          </span>
                        </td>
                        <td className="py-2 text-end font-medium tabular-nums">
                          {formatRs(o.total)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}

        {/* 2. ORDERS */}
        {section === 'orders' && (
          <div className="space-y-6">
            <div className="bg-card border border-hairline rounded-[6px] p-4 space-y-3 no-print">
              <div className="flex items-center gap-2">
                <input
                  type="search"
                  placeholder="Search order #, table, dish..."
                  value={orderSearch}
                  onChange={(e) => setOrderSearch(e.target.value)}
                  className="input-field flex-1 min-w-0"
                />
                <button
                  type="button"
                  onClick={() => setShowFiltersMobile((v) => !v)}
                  aria-expanded={showFiltersMobile}
                  className={`md:hidden btn-secondary text-xs shrink-0 ${
                    showFiltersMobile || orderStatusFilter !== 'all'
                      ? 'border-forest text-forest dark:border-kiwi dark:text-kiwi'
                      : ''
                  }`}
                >
                  <SlidersHorizontal className="w-4 h-4" />
                  Filters{orderStatusFilter !== 'all' ? ' (1)' : ''}
                </button>
              </div>
              <div
                className={`${
                  showFiltersMobile ? 'flex' : 'hidden md:flex'
                } flex-wrap items-center justify-between gap-2`}
              >
                <select
                  aria-label="Filter orders by status"
                  value={orderStatusFilter}
                  onChange={(e) => setOrderStatusFilter(e.target.value)}
                  className="input-field md:w-auto text-xs"
                >
                  <option value="all">All statuses</option>
                  <option value="received">Received</option>
                  <option value="preparing">Preparing</option>
                  <option value="ready">Ready</option>
                  <option value="served">Served</option>
                  <option value="completed">Completed</option>
                  <option value="cancelled">Cancelled</option>
                </select>
                <button
                  type="button"
                  onClick={() => navigate('/admin/reports')}
                  className="btn-secondary w-full md:w-auto text-xs"
                >
                  Open Sales Reports →
                </button>
              </div>
            </div>

            {/* Mobile Order Cards */}
            <section className="md:hidden space-y-3">
              {rangedOrders.map((o) => (
                <div
                  key={o.id}
                  className="bg-card border border-hairline rounded-[6px] p-4 space-y-2 text-sm"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-semibold text-ink tabular-nums">
                        #{o.orderNumber} · {o.tableLabel} {o.orderType && o.orderType !== 'dine_in' ? `(${o.orderType})` : ''}
                      </div>
                      <div className="text-xs text-muted capitalize">
                        {o.status} · {o.paymentStatus} ({o.paymentMethodLabel || o.paymentMethod})
                        {o.refundStatus && o.refundStatus !== 'none' ? ` · Refunded ${formatRs(o.refundAmount || 0)}` : ''}
                      </div>
                    </div>
                    <div className="font-semibold tabular-nums text-ink shrink-0">
                      {formatRs(o.total)}
                    </div>
                  </div>
                  <p className="text-xs text-muted">
                    {o.items.map((i) => `${i.qty}x ${i.nameEn}`).join(', ')}
                  </p>
                  <div className="pt-2 border-t border-dashed border-hairline flex flex-wrap justify-end gap-2 no-print">
                    {o.customerPhone && (
                      <a
                        href={`https://wa.me/${o.customerPhone.replace(/[^0-9]/g, '').replace(/^0/, '92')}?text=${encodeURIComponent(`Your order #${o.orderNumber} (${formatRs(o.total)}) is ${o.status}.`)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-secondary px-3 text-xs"
                      >
                        WhatsApp
                      </a>
                    )}
                    {o.status === 'completed' && o.paymentStatus === 'paid' && (!o.refundStatus || o.refundStatus === 'none') && (
                      <button
                        type="button"
                        onClick={() => {
                          setRefundTarget(o);
                          setRefundAmount(String(o.total));
                          setRefundReason('');
                        }}
                        className="btn-secondary text-xs text-tomato border-tomato/50"
                      >
                        Refund
                      </button>
                    )}
                    {o.status !== 'cancelled' && o.status !== 'completed' && (
                      <button
                        type="button"
                        onClick={() => setCancelTarget(o)}
                        className="btn-ghost text-xs text-tomato border-tomato/50"
                      >
                        Cancel Order
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </section>

            {/* Desktop Orders Table */}
            <section className="hidden md:block bg-card border border-hairline rounded-[6px] p-4 overflow-x-auto">
              <table className="w-full text-sm text-start">
                <thead className="border-b border-hairline text-xs text-muted">
                  <tr>
                    <th className="py-2 pe-4">Order</th>
                    <th className="py-2 pe-4">Table / Type</th>
                    <th className="py-2 pe-4">Items</th>
                    <th className="py-2 pe-4">Status</th>
                    <th className="py-2 pe-4">Payment</th>
                    <th className="py-2 pe-4 text-end">Total</th>
                    <th className="py-2 text-end no-print">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline">
                  {rangedOrders.map((o) => (
                    <tr key={o.id} className="h-12">
                      <td className="py-2 pe-4 font-medium tabular-nums">#{o.orderNumber}</td>
                      <td className="py-2 pe-4 text-xs">
                        {o.tableLabel}
                        {o.orderType && o.orderType !== 'dine_in' ? ` · ${o.orderType}` : ''}
                      </td>
                      <td className="py-2 pe-4 text-xs text-muted max-w-[240px] truncate">
                        {o.items.map((i) => `${i.qty}x ${i.nameEn}`).join(', ')}
                      </td>
                      <td className="py-2 pe-4 text-xs capitalize">
                        {o.status}
                        {o.refundStatus && o.refundStatus !== 'none' ? ` · refunded` : ''}
                      </td>
                      <td className="py-2 pe-4 text-xs capitalize">
                        {o.paymentStatus} ({o.paymentMethodLabel || o.paymentMethod})
                      </td>
                      <td className="py-2 pe-4 text-end tabular-nums font-medium">
                        {formatRs(o.total)}
                      </td>
                      <td className="py-2 text-end no-print whitespace-nowrap space-x-2">
                        {o.status === 'completed' && o.paymentStatus === 'paid' && (!o.refundStatus || o.refundStatus === 'none') && (
                          <button
                            type="button"
                            onClick={() => {
                              setRefundTarget(o);
                              setRefundAmount(String(o.total));
                              setRefundReason('');
                            }}
                            className="btn-ghost text-xs text-tomato"
                          >
                            Refund
                          </button>
                        )}
                        {o.status !== 'cancelled' && o.status !== 'completed' && (
                          <button
                            type="button"
                            onClick={() => setCancelTarget(o)}
                            className="btn-ghost text-xs text-tomato"
                          >
                            Cancel
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </div>
        )}

        {/* 3. MENU LIST */}
        {section === 'menu' && (
          <div className="space-y-6">
            <div className="bg-card border border-hairline rounded-[6px] p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => navigate('/admin/menu/new')}
                  className="btn-primary text-xs"
                >
                  <Plus className="w-4 h-4" />
                  Add dish
                </button>
                <button
                  type="button"
                  onClick={handleExportMenuCsv}
                  className="btn-secondary text-xs"
                >
                  <Download className="w-4 h-4" />
                  Export CSV
                </button>
                <label className="btn-secondary text-xs">
                  <Upload className="w-4 h-4" />
                  Import CSV
                  <input type="file" accept=".csv" onChange={handleImportMenuCsv} className="sr-only" />
                </label>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="number"
                  inputMode="numeric"
                  aria-label="Bulk price adjustment percentage"
                  value={bulkPercent}
                  onChange={(e) => setBulkPercent(e.target.value)}
                  className="input-field w-20 tabular-nums"
                />
                <button
                  type="button"
                  onClick={() =>
                    restaurant &&
                    void bulkUpdatePrices(restaurant.id, menuItems, Number(bulkPercent) || 0, profile)
                      .then(() => flash(`Updated all prices by ${bulkPercent}%.`))
                      .catch((err) => setErrorMsg(err instanceof Error ? err.message : 'Unable to update prices.'))
                  }
                  className="btn-secondary text-xs hover:border-carrot shrink-0"
                >
                  Bulk % update
                </button>
              </div>
            </div>

            {/* Categories CRUD */}
            <section className="bg-card border border-hairline rounded-[6px] p-4 md:p-6 space-y-4">
              <h2 className="font-display text-base font-semibold text-ink">Categories</h2>
              <form onSubmit={handleAddCategory} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                <label className="sm:col-span-5 space-y-1">
                  <span className="block text-xs font-medium text-muted">English name</span>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Karahi & BBQ"
                    value={catNameEn}
                    onChange={(e) => setCatNameEn(e.target.value)}
                    className="input-field"
                  />
                </label>
                <label className="sm:col-span-5 space-y-1">
                  <span className="block text-xs font-medium text-muted">Urdu name (اردو)</span>
                  <input
                    type="text"
                    placeholder="e.g. کڑاہی"
                    value={catNameUr}
                    onChange={(e) => setCatNameUr(e.target.value)}
                    className="input-field"
                  />
                </label>
                <div className="sm:col-span-2 flex sm:justify-end">
                  <button
                    type="submit"
                    className="btn-primary w-full sm:w-auto text-xs whitespace-nowrap"
                  >
                    Add category
                  </button>
                </div>
              </form>
              <div className="flex flex-wrap gap-2">
                <AnimatePresence initial={false}>
                  {categories.map((c) => (
                    <motion.div
                      key={c.id}
                      layout={!reducedMotion}
                      initial={reducedMotion ? false : { opacity: 0, scale: 0.96 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={reducedMotion ? undefined : { opacity: 0, scale: 0.92 }}
                      transition={{ duration: reducedMotion ? 0 : 0.16, ease: EASE_OUT }}
                      className="border border-hairline bg-cream rounded-[6px] ps-3 pe-1 py-1 text-xs flex items-center gap-1"
                    >
                      <span>
                        {c.nameEn} {c.nameUr ? `· ${c.nameUr}` : ''}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          void deleteCategory(c.id).catch((err) =>
                            setErrorMsg(err instanceof Error ? err.message : 'Unable to delete category.')
                          )
                        }
                        aria-label={`Delete ${c.nameEn}`}
                        className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-muted hover:text-tomato btn-press"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            </section>

            {/* Menu Items Mobile Cards */}
            <section className="md:hidden space-y-3">
              <AnimatePresence initial={false}>
                {menuItems.map((item) => (
                  <motion.div
                    key={item.id}
                    layout={!reducedMotion}
                    exit={reducedMotion ? undefined : { opacity: 0, scale: 0.97 }}
                    transition={{ duration: reducedMotion ? 0 : 0.18, ease: EASE_OUT }}
                    className="bg-card border border-hairline rounded-[6px] p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        {item.imageUrl && (
                          <SafeImage
                            src={item.imageUrl}
                            alt={item.nameEn}
                            hideOnError
                            className="w-12 h-12 rounded-[6px] object-cover border border-hairline shrink-0 bg-cream"
                          />
                        )}
                        <div className="min-w-0">
                          <div className="font-medium text-ink truncate">{item.nameEn}</div>
                          {item.nameUr && (
                            <div className="text-xs text-muted font-urdu" dir="rtl">
                              {item.nameUr}
                            </div>
                          )}
                          {item.descriptionEn && (
                            <div className="text-xs text-muted line-clamp-2 mt-1">
                              {item.descriptionEn}
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="font-semibold tabular-nums text-ink shrink-0">
                        {formatRs(item.price)}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-dashed border-hairline">
                      <button
                        type="button"
                        onClick={() =>
                          void toggleMenuItemAvailability(item.id, !item.available).catch((err) =>
                            setErrorMsg(err instanceof Error ? err.message : 'Unable to update availability.')
                          )
                        }
                        className={`min-h-[44px] px-3 py-1.5 rounded-[6px] text-xs font-medium transition-colors duration-200 btn-press ${
                          item.available ? 'bg-kiwi text-forest' : 'bg-tomato text-white'
                        }`}
                      >
                        {item.available ? 'Available' : 'Out of stock'}
                      </button>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => navigate(`/admin/menu/${item.id}`)}
                          className="btn-secondary text-xs text-forest dark:text-kiwi"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void deleteMenuItem(item.id).catch((err) =>
                              setErrorMsg(err instanceof Error ? err.message : 'Unable to delete menu item.')
                            )
                          }
                          aria-label={`Delete ${item.nameEn}`}
                          className="min-h-[44px] min-w-[44px] border border-hairline rounded-[6px] text-muted hover:text-tomato inline-flex items-center justify-center btn-press"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
            </section>

            {/* Menu Items Desktop Table */}
            <section className="hidden md:block bg-card border border-hairline rounded-[6px] p-4 overflow-x-auto">
              <table className="w-full text-sm text-start">
                <thead className="border-b border-hairline text-xs text-muted">
                  <tr>
                    <th className="py-2 pe-4">Dish</th>
                    <th className="py-2 pe-4">Urdu</th>
                    <th className="py-2 pe-4 text-end">Price</th>
                    <th className="py-2 pe-4">Available</th>
                    <th className="py-2 text-end">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline">
                  <AnimatePresence initial={false}>
                    {menuItems.map((item) => (
                      <motion.tr
                        key={item.id}
                        exit={reducedMotion ? undefined : { opacity: 0 }}
                        transition={{ duration: reducedMotion ? 0 : 0.16 }}
                        className="h-12"
                      >
                        <td className="py-2 pe-4">
                          <div className="flex items-center gap-3">
                            {item.imageUrl && (
                              <SafeImage
                                src={item.imageUrl}
                                alt={item.nameEn}
                                hideOnError
                                className="w-10 h-10 rounded-[6px] object-cover border border-hairline shrink-0 bg-cream"
                              />
                            )}
                            <div className="min-w-0">
                              <div className="font-medium text-ink">{item.nameEn}</div>
                              <div className="text-xs text-muted truncate max-w-xs">
                                {item.descriptionEn}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-2 pe-4 text-xs text-muted">{item.nameUr}</td>
                        <td className="py-2 pe-4 text-end tabular-nums font-medium">
                          {formatRs(item.price)}
                        </td>
                        <td className="py-2 pe-4">
                          <button
                            type="button"
                            onClick={() =>
                              void toggleMenuItemAvailability(item.id, !item.available).catch((err) =>
                                setErrorMsg(err instanceof Error ? err.message : 'Unable to update availability.')
                              )
                            }
                            className={`min-h-[44px] px-3 py-1 rounded-[6px] text-xs font-medium transition-colors duration-200 btn-press ${
                              item.available
                                ? 'bg-kiwi text-forest'
                                : 'bg-tomato text-white'
                            }`}
                          >
                            {item.available ? 'Available' : 'Out of stock'}
                          </button>
                        </td>
                        <td className="py-2 text-end whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => navigate(`/admin/menu/${item.id}`)}
                              className="btn-ghost text-xs text-forest dark:text-kiwi underline underline-offset-4"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void deleteMenuItem(item.id).catch((err) =>
                                  setErrorMsg(err instanceof Error ? err.message : 'Unable to delete menu item.')
                                )
                              }
                              aria-label={`Delete ${item.nameEn}`}
                              className="min-h-[44px] min-w-[44px] text-muted hover:text-tomato inline-flex items-center justify-center btn-press"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </motion.tr>
                    ))}
                  </AnimatePresence>
                </tbody>
              </table>
            </section>
          </div>
        )}

        {/* 3b. INNER PAGE: MENU ITEM EDITOR (/admin/menu/new & /admin/menu/:itemId) */}
        {section === 'menu-editor' && (
          <form
            onSubmit={handleSaveMenuItem}
            className="max-w-2xl bg-card border border-hairline rounded-[6px] p-4 md:p-6 space-y-4"
          >
            <h2 className="font-display text-lg font-semibold text-ink border-b border-dashed border-hairline pb-3">
              {isNewDishRoute ? 'Add New Dish' : `Edit ${itemDraft.nameEn || 'Dish'}`}
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <label className="space-y-1">
                <span className="block text-xs font-medium text-muted">English name</span>
                <input
                  type="text"
                  required
                  placeholder="English name"
                  value={itemDraft.nameEn || ''}
                  onChange={(e) => {
                    setItemDraft((p) => ({ ...p, nameEn: e.target.value }));
                    setItemFormDirty(true);
                  }}
                  className="input-field"
                />
              </label>
              <label className="space-y-1">
                <span className="block text-xs font-medium text-muted">Urdu name (اردو)</span>
                <input
                  type="text"
                  placeholder="Urdu name (اردو)"
                  value={itemDraft.nameUr || ''}
                  onChange={(e) => {
                    setItemDraft((p) => ({ ...p, nameUr: e.target.value }));
                    setItemFormDirty(true);
                  }}
                  className="input-field"
                />
              </label>
              <label className="space-y-1">
                <span className="block text-xs font-medium text-muted">Price (Rs)</span>
                <input
                  type="number"
                  inputMode="numeric"
                  required
                  min={1}
                  placeholder="Price (Rs)"
                  value={itemDraft.price ?? 0}
                  onChange={(e) => {
                    setItemDraft((p) => ({ ...p, price: Number(e.target.value) }));
                    setItemFormDirty(true);
                  }}
                  className="input-field tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="block text-xs font-medium text-muted">Category</span>
                <select
                  value={itemDraft.categoryId || ''}
                  onChange={(e) => {
                    setItemDraft((p) => ({ ...p, categoryId: e.target.value }));
                    setItemFormDirty(true);
                  }}
                  className="input-field"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nameEn}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="block text-xs font-medium text-muted">English 1-line description</span>
                <input
                  type="text"
                  placeholder="English 1-line description"
                  value={itemDraft.descriptionEn || ''}
                  onChange={(e) => {
                    setItemDraft((p) => ({ ...p, descriptionEn: e.target.value }));
                    setItemFormDirty(true);
                  }}
                  className="input-field"
                />
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="block text-xs font-medium text-muted">Urdu description</span>
                <input
                  type="text"
                  placeholder="Urdu description"
                  value={itemDraft.descriptionUr || ''}
                  onChange={(e) => {
                    setItemDraft((p) => ({ ...p, descriptionUr: e.target.value }));
                    setItemFormDirty(true);
                  }}
                  className="input-field"
                />
              </label>
              <div className="sm:col-span-2">
                <ImageUploadField
                  label="Dish photo (optional)"
                  preset="dish"
                  value={itemDraft.imageUrl || ''}
                  hint="Upload a photo from your phone or computer (auto-optimized), or paste an image link."
                  onChange={(nextUrl) => {
                    setItemDraft((p) => ({ ...p, imageUrl: nextUrl }));
                    setItemFormDirty(true);
                  }}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <ToggleSwitch
                id="dish-popular"
                checked={Boolean(itemDraft.popular)}
                onChange={(next) => {
                  setItemDraft((p) => ({ ...p, popular: next }));
                  setItemFormDirty(true);
                }}
                label="House favourite"
              />
              <ToggleSwitch
                id="dish-available"
                checked={itemDraft.available ?? true}
                onChange={(next) => {
                  setItemDraft((p) => ({ ...p, available: next }));
                  setItemFormDirty(true);
                }}
                label="Available"
              />
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-3 pt-3 border-t border-dashed border-hairline">
              <button
                type="button"
                onClick={() => confirmLeave(() => navigate('/admin/menu'))}
                className="btn-secondary w-full sm:w-auto"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn-primary w-full sm:w-auto"
              >
                Save dish
              </button>
            </div>
          </form>
        )}

        {/* 4. TABLES & QR */}
        {section === 'tables' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 no-print">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => navigate('/admin/tables/pdf')}
                  className="btn-secondary text-xs border-forest text-forest dark:border-kiwi dark:text-kiwi"
                >
                  <FileDown className="w-4 h-4" />
                  Branded PDF QR Studio
                </button>
                <button
                  type="button"
                  disabled={tables.length === 0 || pdfExportingId === 'all'}
                  onClick={() => void handleQuickPdfDownload(tables, 'all')}
                  className="btn-primary text-xs"
                >
                  <FileDown className="w-4 h-4" />
                  {pdfExportingId === 'all' ? 'Generating PDF...' : 'Download All PDF'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPrintQRMode(true);
                    window.setTimeout(() => window.print(), 100);
                  }}
                  className="btn-secondary text-xs"
                >
                  <Printer className="w-4 h-4" />
                  Print A4 Sheet
                </button>
              </div>
            </div>

            <div className="bg-card border border-hairline rounded-[6px] p-4 flex flex-wrap items-end justify-between gap-4 no-print">
              <form onSubmit={handleAddTable} className="grid grid-cols-1 sm:flex sm:flex-wrap sm:items-end gap-3 w-full sm:w-auto">
                <label className="space-y-1 sm:w-36">
                  <span className="block text-xs font-medium text-muted">Table label</span>
                  <input
                    type="text"
                    required
                    placeholder="e.g. T13"
                    value={newTableLabel}
                    onChange={(e) => setNewTableLabel(e.target.value)}
                    className="input-field"
                  />
                </label>
                <label className="space-y-1 sm:w-24">
                  <span className="block text-xs font-medium text-muted">Seats</span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={24}
                    value={newTableSeats}
                    onChange={(e) => setNewTableSeats(e.target.value)}
                    className="input-field tabular-nums"
                  />
                </label>
                <button
                  type="submit"
                  className="btn-primary w-full sm:w-auto text-xs"
                >
                  Add table
                </button>
              </form>

              <button
                type="button"
                onClick={() => navigate('/admin/tables/pdf')}
                className="btn-ghost text-xs text-forest dark:text-kiwi hover:underline underline-offset-4"
              >
                Customize layout, theme & table selection in PDF Studio →
              </button>
            </div>

            <div className="bg-card border border-hairline rounded-[6px] p-4 space-y-2.5 no-print">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold text-ink">
                  Phone QR Link Domain:{' '}
                  <span className="font-mono font-normal text-forest dark:text-kiwi break-all">
                    {resolvedQrOrigin}
                  </span>
                </div>
                {qrBaseInput && (
                  <button
                    type="button"
                    onClick={() => {
                      setSavedQrBaseOrigin('');
                      setQrBaseInput('');
                      flash('Reset QR link domain to default public URL.');
                    }}
                    className="text-xs text-muted hover:text-ink underline underline-offset-4"
                  >
                    Reset to auto
                  </button>
                )}
              </div>
              {isDevPreviewOrigin(currentOrigin) && !qrBaseInput && (
                <p className="text-xs text-muted leading-relaxed">
                  Dev preview URLs (<code className="font-mono">ais-dev-…</code>) require Google login on phones, so QR codes automatically point to your public Shared App URL (<code className="font-mono">ais-pre-…</code>). Make sure anonymous ordering is enabled in Firebase Authentication.
                </p>
              )}
              {isLocalhostOrigin(resolvedQrOrigin) && (
                <p className="text-xs text-carrot leading-relaxed">
                  Phones cannot open <code className="font-mono">localhost</code>. Enter your public app URL or local network URL below so phones on Wi-Fi/mobile data can scan QR codes.
                </p>
              )}
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="url"
                  value={qrBaseInput}
                  onChange={(e) => setQrBaseInput(e.target.value)}
                  placeholder={`Custom public URL (auto: ${resolvePublicQrOrigin()})`}
                  aria-label="Custom public QR domain"
                  className="input-field text-xs flex-1"
                />
                <button
                  type="button"
                  onClick={() => {
                    const trimmed = qrBaseInput.trim();
                    if (!trimmed) {
                      setSavedQrBaseOrigin('');
                      flash('QR domain set to automatic public URL.');
                      return;
                    }
                    const valid = normalizeBaseOrigin(trimmed);
                    if (!valid) {
                      setErrorMsg('Enter a valid URL starting with https:// or http://');
                      return;
                    }
                    setSavedQrBaseOrigin(valid);
                    setQrBaseInput(valid);
                    flash(`Updated QR domain to ${valid}`);
                  }}
                  className="btn-secondary text-xs shrink-0"
                >
                  Apply QR Domain
                </button>
              </div>
            </div>

            <div
              className={`grid gap-4 items-stretch ${
                printQRMode ? 'grid-cols-3' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
              }`}
            >
              <AnimatePresence initial={false}>
                {tables.map((table) => {
                  const url = buildTableQrUrl(restaurant?.slug || '', table.label, resolvedQrOrigin);
                  return (
                    <motion.div
                      key={table.id}
                      layout={!reducedMotion}
                      exit={reducedMotion ? undefined : { opacity: 0, scale: 0.96 }}
                      transition={{ duration: reducedMotion ? 0 : 0.18, ease: EASE_OUT }}
                      className="bg-card border border-hairline rounded-[6px] p-4 h-full flex flex-col items-center justify-between text-center gap-3 print-sheet card-lift"
                    >
                      <BrandLogo
                        compact
                        title={restaurant?.name || 'Restaurant'}
                        logoUrl={restaurant?.logoUrl}
                      />
                      <div className="p-2.5 bg-white border border-hairline rounded-[6px]">
                        <QRCodeSVG
                          value={url}
                          size={144}
                          marginSize={2}
                          level="M"
                          bgColor="#FFFFFF"
                          fgColor="#10281A"
                        />
                      </div>
                      <div>
                        <div className="font-display font-semibold text-lg text-ink">
                          Table {table.label}
                        </div>
                        <div className="text-xs text-muted tabular-nums">
                          {table.seats} seats · {table.status.replace('_', ' ')}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center justify-center gap-2 text-xs no-print pt-2 border-t border-dashed border-hairline w-full">
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard?.writeText(url).then(() =>
                              flash(`Copied Table ${table.label} link.`)
                            );
                          }}
                          className="btn-ghost text-xs text-ink hover:text-forest dark:hover:text-kiwi"
                          aria-label={`Copy QR link for Table ${table.label}`}
                        >
                          <Copy className="w-3.5 h-3.5" />
                          Copy
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate(`/admin/tables/${table.id}`)}
                          className="btn-ghost text-xs text-forest dark:text-kiwi underline underline-offset-4"
                        >
                          Details
                        </button>
                        <button
                          type="button"
                          disabled={pdfExportingId === table.id}
                          onClick={() => void handleQuickPdfDownload([table], table.id)}
                          className="btn-ghost text-xs text-ink hover:text-forest dark:hover:text-kiwi underline underline-offset-4"
                        >
                          {pdfExportingId === table.id ? 'Exporting...' : 'PDF'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void deleteTable(table.id).catch((err) =>
                              setErrorMsg(err instanceof Error ? err.message : 'Unable to remove table.')
                            )
                          }
                          className="btn-ghost text-xs text-tomato hover:underline"
                        >
                          Remove
                        </button>
                      </div>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </div>
          </div>
        )}

        {/* 4b. INNER PAGE: PDF STUDIO (/admin/tables/pdf) */}
        {section === 'tables-pdf' && (
          <Suspense fallback={<ContentSkeleton />}>
            <LazyQrPdfSheetModule
              restaurant={restaurant}
              tables={tables}
              onSuccess={flash}
              onError={(msg) => setErrorMsg(msg)}
              onAddTablesClick={() => navigate('/admin/tables')}
            />
          </Suspense>
        )}

        {/* 4c. INNER PAGE: TABLE DETAILS (/admin/tables/:tableId) */}
        {section === 'table-detail' && (
          <div className="max-w-xl bg-card border border-hairline rounded-[6px] p-4 md:p-6 space-y-4">
            {!detailTable ? (
              <div className="text-center space-y-3 py-6">
                <p className="text-sm text-muted">Table not found.</p>
                <button
                  type="button"
                  onClick={() => navigate('/admin/tables')}
                  className="btn-primary"
                >
                  Back to Tables & QR
                </button>
              </div>
            ) : (() => {
              const detailQrUrl = buildTableQrUrl(
                restaurant?.slug || 'demo',
                detailTable.label,
                resolvedQrOrigin
              );
              return (
                <>
                  <div className="flex items-center justify-between border-b border-dashed border-hairline pb-3">
                    <div>
                      <h2 className="font-display text-xl font-semibold text-ink">
                        Table {detailTable.label}
                      </h2>
                      <p className="text-xs text-muted tabular-nums">
                        {detailTable.seats} seats · Status: {detailTable.status.replace('_', ' ')}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col items-center gap-3 py-4 bg-cream border border-hairline rounded-[6px]">
                    <BrandLogo
                      compact
                      title={restaurant?.name || mockRestaurant.name}
                      logoUrl={restaurant?.logoUrl}
                    />
                    <div className="p-3 bg-white border border-hairline rounded-[6px]">
                      <QRCodeSVG
                        value={detailQrUrl}
                        size={220}
                        marginSize={2}
                        level="M"
                        bgColor="#FFFFFF"
                        fgColor="#10281A"
                      />
                    </div>
                    <p className="text-xs text-muted break-all px-4 text-center">
                      {detailQrUrl}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <a
                      href={`/m/${encodeURIComponent(restaurant?.slug || 'demo')}/${encodeURIComponent(detailTable.label)}`}
                      className="btn-secondary text-xs"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Open Menu
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(detailQrUrl).then(() =>
                          flash(`Copied Table ${detailTable.label} QR URL.`)
                        );
                      }}
                      className="btn-secondary text-xs"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      Copy Link
                    </button>
                    <button
                      type="button"
                      disabled={pdfExportingId === detailTable.id}
                      onClick={() => void handleQuickPdfDownload([detailTable], detailTable.id)}
                      className="btn-primary text-xs"
                    >
                      <FileDown className="w-4 h-4" />
                      Poster PDF
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void deleteTable(detailTable.id)
                          .then(() => {
                            flash(`Table ${detailTable.label} removed.`);
                            navigate('/admin/tables');
                          })
                          .catch((err) =>
                            setErrorMsg(err instanceof Error ? err.message : 'Unable to remove table.')
                          )
                      }
                      className="btn-ghost text-xs border-tomato text-tomato"
                    >
                      <Trash2 className="w-4 h-4" />
                      Remove
                    </button>
                  </div>
                </>
              );
            })()}
          </div>
        )}

        {/* 5. STAFF */}
        {section === 'staff' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <form
              onSubmit={handleInviteStaff}
              className="lg:col-span-5 bg-card border border-hairline rounded-[6px] p-4 md:p-6 space-y-4"
            >
              <h2 className="font-display text-lg font-semibold text-ink">
                Create Staff Account
              </h2>
              <label className="space-y-1 block">
                <span className="block text-xs font-medium text-muted">Full name</span>
                <input
                  type="text"
                  required
                  placeholder="Full name"
                  value={staffName}
                  onChange={(e) => setStaffName(e.target.value)}
                  className="input-field"
                />
              </label>
              <label className="space-y-1 block">
                <span className="block text-xs font-medium text-muted">Email address</span>
                <input
                  type="email"
                  required
                  placeholder="staff@restaurant.pk"
                  value={staffEmail}
                  onChange={(e) => setStaffEmail(e.target.value)}
                  className="input-field"
                />
              </label>
              <label className="space-y-1 block">
                <span className="block text-xs font-medium text-muted">Temporary password</span>
                <input
                  type="password"
                  required
                  minLength={6}
                  placeholder="Minimum 6 characters"
                  value={staffPass}
                  onChange={(e) => setStaffPass(e.target.value)}
                  className="input-field"
                />
              </label>
              <label className="space-y-1 block">
                <span className="block text-xs font-medium text-muted">Role</span>
                <select
                  value={staffRole}
                  onChange={(e) => setStaffRole(e.target.value as 'kitchen' | 'waiter' | 'cashier')}
                  className="input-field"
                >
                  <option value="waiter">Waiter</option>
                  <option value="cashier">Cashier</option>
                  <option value="kitchen">Kitchen</option>
                </select>
              </label>
              <div className="flex sm:justify-end pt-1">
                <button
                  type="submit"
                  disabled={submittingAction}
                  className="btn-primary w-full sm:w-auto"
                >
                  {submittingAction ? 'Creating...' : 'Create staff account'}
                </button>
              </div>
            </form>

            <section className="lg:col-span-7 bg-card border border-hairline rounded-[6px] p-4 md:p-6 space-y-4">
              <h2 className="font-display text-lg font-semibold text-ink">
                Staff Roster ({staff.length} / {plan?.maxStaff ?? '∞'})
              </h2>
              <div className="divide-y divide-hairline">
                {staff.map((member) => (
                  <div
                    key={member.uid}
                    className="py-3 flex flex-wrap items-center justify-between gap-3 text-sm"
                  >
                    <div>
                      <div className="font-medium text-ink">
                        {member.name} ·{' '}
                        <span className="capitalize text-xs text-muted">{member.role}</span>
                      </div>
                      <div className="text-xs text-muted">{member.email}</div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          void triggerStaffPasswordReset(member.email)
                            .then(() => flash(`Password reset email sent to ${member.email}.`))
                            .catch((err) =>
                              setErrorMsg(err instanceof Error ? err.message : 'Unable to send password reset email.')
                            )
                        }
                        className="btn-secondary text-xs"
                      >
                        <KeyRound className="w-4 h-4" />
                        Reset password
                      </button>
                      {member.role !== 'owner' && (
                        <button
                          type="button"
                          onClick={() =>
                            void updateStaffMember(member, { active: !member.active }, profile).catch((err) =>
                              setErrorMsg(err instanceof Error ? err.message : 'Unable to update staff status.')
                            )
                          }
                          className={`min-h-[44px] px-3 rounded-[6px] text-xs font-medium transition-colors duration-200 btn-press ${
                            member.active
                              ? 'bg-kiwi text-forest'
                              : 'bg-tomato text-white'
                          }`}
                        >
                          {member.active ? 'Active' : 'Deactivated'}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* 6. INVENTORY (Raw Stock + Dish 86 Quick Controls) */}
        {section === 'inventory' && restaurant && profile && (
          hasFeatureConfig && !features.hasInventory ? (
            <section className="max-w-lg mx-auto bg-card border border-hairline rounded-[6px] p-8 text-center space-y-3">
              <Lock className="w-8 h-8 text-muted mx-auto" />
              <h2 className="font-display text-lg font-semibold text-ink">
                Inventory & Recipes Disabled
              </h2>
              <p className="text-xs text-muted">
                This module is disabled on your current plan ({plan?.name || 'current tier'}) or by the platform Super Admin. Contact your Super Admin to enable Inventory & Recipes.
              </p>
              <button
                type="button"
                onClick={() => navigate('/admin/dashboard')}
                className="btn-primary text-xs"
              >
                Back to Dashboard
              </button>
            </section>
          ) : (
            <div className="space-y-6">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setInvMode('raw')}
                className={`text-xs ${invMode === 'raw' ? 'btn-primary' : 'btn-secondary'}`}
              >
                Raw Ingredients, Recipes & Suppliers
              </button>
              <button
                type="button"
                onClick={() => setInvMode('dishes')}
                className={`text-xs ${invMode === 'dishes' ? 'btn-primary' : 'btn-secondary'}`}
              >
                Dish 86 Quick Availability ({menuItems.filter((m) => !m.available).length} out)
              </button>
            </div>

            {invMode === 'raw' ? (
              <Suspense fallback={<ContentSkeleton />}>
                <LazyInventoryModule
                  restaurantId={restaurant.id}
                  actor={profile}
                  menuItems={menuItems}
                  ingredients={ingredients}
                  suppliers={suppliers}
                  purchases={purchases}
                  recipes={recipes}
                  stockMovements={stockMovements}
                  onFlash={flash}
                  onError={(msg) => setErrorMsg(msg)}
                />
              </Suspense>
            ) : (
              <div className="space-y-6">
                <section className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-stretch">
                  <div className="bg-card border border-hairline rounded-[6px] p-4 flex flex-col justify-between">
                    <div className="text-xs text-muted">Total dishes</div>
                    <div className="font-display text-2xl font-semibold text-ink tabular-nums mt-1">
                      <CountUpNumber value={menuItems.length} />
                    </div>
                  </div>
                  <div className="bg-card border border-hairline rounded-[6px] p-4 flex flex-col justify-between">
                    <div className="text-xs text-muted">In stock</div>
                    <div className="font-display text-2xl font-semibold text-forest dark:text-kiwi tabular-nums mt-1">
                      <CountUpNumber value={menuItems.filter((m) => m.available).length} />
                    </div>
                  </div>
                  <div className="bg-card border border-hairline rounded-[6px] p-4 flex flex-col justify-between">
                    <div className="text-xs text-muted">Out of stock (86)</div>
                    <div className="font-display text-2xl font-semibold text-tomato tabular-nums mt-1">
                      <CountUpNumber value={menuItems.filter((m) => !m.available).length} />
                    </div>
                  </div>
                </section>

                <div className="bg-card border border-hairline rounded-[6px] p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    {(
                      [
                        ['all', 'All items'],
                        ['available', 'In stock'],
                        ['out', 'Out of stock'],
                      ] as const
                    ).map(([k, label]) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setInvFilter(k)}
                        className={`text-xs ${invFilter === k ? 'btn-primary' : 'btn-secondary'}`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 flex-1 sm:flex-initial">
                    <select
                      aria-label="Filter inventory category"
                      value={invCatFilter}
                      onChange={(e) => setInvCatFilter(e.target.value)}
                      className="input-field sm:w-auto text-xs"
                    >
                      <option value="all">All categories</option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.nameEn}
                        </option>
                      ))}
                    </select>
                    <input
                      type="search"
                      placeholder="Search dish..."
                      value={invSearch}
                      onChange={(e) => setInvSearch(e.target.value)}
                      className="input-field sm:w-52"
                    />
                  </div>
                </div>

                <section className="bg-card border border-hairline rounded-[6px] divide-y divide-hairline">
                  {inventoryItems.length === 0 ? (
                    <div className="p-8 text-center text-sm text-muted">
                      No menu items match this stock filter.
                    </div>
                  ) : (
                    inventoryItems.map((item) => (
                      <div key={item.id} className="p-4 flex items-center justify-between gap-4">
                        <div className="min-w-0">
                          <div className="font-medium text-ink truncate">{item.nameEn}</div>
                          <div className="text-xs text-muted tabular-nums">
                            {categoryNameMap.get(item.categoryId) || 'Menu'} · {formatRs(item.price)}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            void toggleMenuItemAvailability(item.id, !item.available)
                              .then(() =>
                                flash(
                                  `${item.nameEn} marked ${!item.available ? 'in stock' : 'out of stock'}.`
                                )
                              )
                              .catch((err) =>
                                setErrorMsg(err instanceof Error ? err.message : 'Unable to update stock status.')
                              )
                          }
                          className={`min-h-[44px] px-4 py-2 rounded-[6px] text-xs font-semibold inline-flex items-center gap-2 shrink-0 transition-colors duration-200 btn-press ${
                            item.available ? 'bg-kiwi text-forest' : 'bg-tomato text-white'
                          }`}
                        >
                          {item.available ? (
                            <>
                              <CheckCircle2 className="w-4 h-4" />
                              In stock
                            </>
                          ) : (
                            <>
                              <PackageX className="w-4 h-4" />
                              Out (Tap to restore)
                            </>
                          )}
                        </button>
                      </div>
                    ))
                  )}
                </section>
              </div>
            )}
            </div>
          )
        )}

        {/* 6b. OPERATIONS SECTIONS (Delivery, Reservations, Expenses, Shifts, Loyalty) */}
        {(section === 'delivery' ||
          section === 'reservations' ||
          section === 'expenses' ||
          section === 'shifts' ||
          section === 'loyalty') &&
          restaurant &&
          profile && (
            hasFeatureConfig &&
            ((section === 'delivery' && !features.hasDelivery) ||
              (section === 'reservations' && !features.hasReservations) ||
              (section === 'loyalty' && !features.hasLoyalty)) ? (
              <section className="max-w-lg mx-auto bg-card border border-hairline rounded-[6px] p-8 text-center space-y-3">
                <Lock className="w-8 h-8 text-muted mx-auto" />
                <h2 className="font-display text-lg font-semibold text-ink capitalize">
                  {section} Module Disabled
                </h2>
                <p className="text-xs text-muted">
                  This feature is not active on your current plan ({plan?.name || 'current tier'}) or has been disabled by the Super Admin.
                </p>
                <button
                  type="button"
                  onClick={() => navigate('/admin/dashboard')}
                  className="btn-primary text-xs"
                >
                  Back to Dashboard
                </button>
              </section>
            ) : (
              <Suspense fallback={<ContentSkeleton />}>
                <LazyOperationsModules
                  section={section}
                  restaurant={restaurant}
                  actor={profile}
                  tables={tables}
                  orders={orders}
                  staff={staff}
                  riders={riders}
                  reservations={reservations}
                  expenses={expenses}
                  shifts={shifts}
                  cashDrawers={cashDrawers}
                  loyaltyAccounts={loyaltyAccounts}
                  onFlash={flash}
                  onError={(msg) => setErrorMsg(msg)}
                />
              </Suspense>
            )
          )}

        {/* 7. REPORTS */}
        {section === 'reports' && (
          hasFeatureConfig && !features.hasReports ? (
            <section className="max-w-lg mx-auto bg-card border border-hairline rounded-[6px] p-8 text-center space-y-3">
              <Lock className="w-8 h-8 text-muted mx-auto" />
              <h2 className="font-display text-lg font-semibold text-ink">
                Reports & P&amp;L Disabled
              </h2>
              <p className="text-xs text-muted">
                Analytics, P&amp;L ledgers, and CSV exports are disabled on your current plan ({plan?.name || 'current tier'}) or by the Super Admin.
              </p>
              <button
                type="button"
                onClick={() => navigate('/admin/dashboard')}
                className="btn-primary text-xs"
              >
                Back to Dashboard
              </button>
            </section>
          ) : (
          <div className="space-y-6">
            <div className="bg-card border border-hairline rounded-[6px] p-4 space-y-3 no-print">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setShowFiltersMobile((v) => !v)}
                  aria-expanded={showFiltersMobile}
                  className="md:hidden btn-secondary text-xs"
                >
                  <SlidersHorizontal className="w-4 h-4" />
                  Range: {reportRange === 'today' ? 'Today' : reportRange === 'all' ? 'All time' : reportRange}
                </button>
                <div className={`${showFiltersMobile ? 'flex' : 'hidden md:flex'} flex-wrap items-center gap-2 w-full md:w-auto`}>
                  {(['today', '7d', '30d', 'all'] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setReportRange(r)}
                      className={`text-xs ${
                        reportRange === r ? 'btn-primary' : 'btn-secondary'
                      }`}
                    >
                      {r === 'today' ? 'Today' : r === 'all' ? 'All time' : r}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleExportOrdersCsv}
                    className="btn-secondary text-xs"
                  >
                    <FileSpreadsheet className="w-4 h-4" />
                    Export CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="btn-secondary text-xs"
                  >
                    <Printer className="w-4 h-4" />
                    Print EOD Report
                  </button>
                </div>
              </div>
            </div>

            {/* EOD / Period Summary */}
            <section className="grid grid-cols-2 lg:grid-cols-4 gap-4 items-stretch print-sheet">
              <div className="bg-card border border-hairline rounded-[6px] p-4 flex flex-col justify-between">
                <div className="text-xs text-muted">Sales ({reportRange})</div>
                <div className="font-display text-xl font-semibold text-carrot tabular-nums mt-1">
                  <CountUpNumber value={reportSummary.revenue} formatter={formatRs} />
                </div>
              </div>
              <div className="bg-card border border-hairline rounded-[6px] p-4 flex flex-col justify-between">
                <div className="text-xs text-muted">Orders</div>
                <div className="font-display text-xl font-semibold text-ink tabular-nums mt-1">
                  <CountUpNumber value={reportSummary.count} />
                </div>
              </div>
              <div className="bg-card border border-hairline rounded-[6px] p-4 flex flex-col justify-between">
                <div className="text-xs text-muted">Tax Collected</div>
                <div className="font-display text-xl font-semibold text-ink tabular-nums mt-1">
                  <CountUpNumber value={reportSummary.tax} formatter={formatRs} />
                </div>
              </div>
              <div className="bg-card border border-hairline rounded-[6px] p-4 text-xs space-y-1 flex flex-col justify-between">
                <div className="text-muted">Payment Split</div>
                <div className="max-h-28 overflow-y-auto space-y-1">
                  {(restaurant?.paymentMethods || DEFAULT_PAYMENT_METHODS).map((method) => (
                    <div key={method.id} className="flex justify-between gap-2 tabular-nums">
                      <span className="truncate">{method.label}:</span>
                      <span className="shrink-0">{formatRs(reportSummary.split[method.id] || 0)}</span>
                    </div>
                  ))}
                  {Object.keys(reportSummary.split)
                    .filter((id) => !(restaurant?.paymentMethods || DEFAULT_PAYMENT_METHODS).some((method) => method.id === id) && id !== 'unpaid')
                    .map((id) => (
                      <div key={id} className="flex justify-between gap-2 tabular-nums">
                        <span className="truncate capitalize">{id} (legacy):</span>
                        <span className="shrink-0">{formatRs(reportSummary.split[id])}</span>
                      </div>
                    ))}
                </div>
              </div>
            </section>

            {/* P&L Summary */}
            <section className="bg-card border border-hairline rounded-[6px] p-4 md:p-6 space-y-3 print-sheet">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-dashed border-hairline pb-2">
                <h2 className="font-display text-lg font-semibold text-ink">
                  Profit & Loss Summary (P&L)
                </h2>
                <span className={`font-display text-lg font-semibold tabular-nums ${pnlSummary.netProfit >= 0 ? 'text-forest dark:text-kiwi' : 'text-tomato'}`}>
                  Net: {formatRs(pnlSummary.netProfit)}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs tabular-nums">
                <div className="border border-hairline bg-cream rounded-[6px] p-3">
                  <div className="text-muted">Gross Sales ({reportRange})</div>
                  <div className="font-semibold text-ink mt-1">{formatRs(pnlSummary.grossSales)}</div>
                </div>
                <div className="border border-hairline bg-cream rounded-[6px] p-3">
                  <div className="text-muted">Refunds Issued ({reportRange})</div>
                  <div className="font-semibold text-tomato mt-1">-{formatRs(pnlSummary.totalRefunds)}</div>
                </div>
                <div className="border border-hairline bg-cream rounded-[6px] p-3">
                  <div className="text-muted">Stock Purchases ({reportRange})</div>
                  <div className="font-semibold text-tomato mt-1">-{formatRs(pnlSummary.totalPurchases)}</div>
                </div>
                <div className="border border-hairline bg-cream rounded-[6px] p-3">
                  <div className="text-muted">Operating Expenses ({reportRange})</div>
                  <div className="font-semibold text-tomato mt-1">-{formatRs(pnlSummary.totalOpExpenses)}</div>
                </div>
              </div>
            </section>

            {/* Chart */}
            <section className="bg-card border border-hairline rounded-[6px] p-4 md:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-lg font-semibold text-ink">Sales Chart</h2>
                <div className="flex items-center gap-2">
                  {[7, 30].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setChartWindow(d as 7 | 30)}
                      className={`text-xs ${
                        chartWindow === d ? 'btn-primary' : 'btn-secondary'
                      }`}
                    >
                      {d} days
                    </button>
                  ))}
                </div>
              </div>
              <Suspense fallback={<ContentSkeleton />}>
                <LazySalesBarChart data={salesChartData} />
              </Suspense>
            </section>

            {/* Refunds History */}
            {refunds.length > 0 && (
              <section className="bg-card border border-hairline rounded-[6px] p-4 space-y-2 no-print">
                <h2 className="font-display text-base font-semibold text-ink">Refunds Log</h2>
                <ul className="divide-y divide-hairline text-xs">
                  {refunds.slice(0, 12).map((rf) => (
                    <li key={rf.id} className="py-2 flex items-center justify-between gap-3 tabular-nums">
                      <span>
                        <strong>Order #{rf.orderNumber}</strong> ({rf.type}) — {rf.reason} · by {rf.actorName}
                      </span>
                      <span className="font-semibold text-tomato shrink-0">-{formatRs(rf.amount)}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* Audit Log */}
            {auditLogs.length > 0 && (
              <section className="bg-card border border-hairline rounded-[6px] p-4 space-y-2 no-print">
                <h2 className="font-display text-base font-semibold text-ink">Audit Log</h2>
                <ul className="divide-y divide-hairline text-xs">
                  {auditLogs.slice(0, 12).map((log) => (
                    <li key={log.id} className="py-2 flex items-center justify-between gap-3">
                      <span>
                        <strong>{log.actorName}</strong> · {log.action} ({log.target}) — {log.details}
                      </span>
                      <span className="text-muted tabular-nums shrink-0">
                        {new Date(timestampToMillis(log.createdAt)).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
          )
        )}

        {/* 8. SETTINGS & RATINGS */}
        {section === 'settings' && restaurant && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <form
              onSubmit={handleSaveSettings}
              className="lg:col-span-7 bg-card border border-hairline rounded-[6px] p-4 md:p-6 space-y-4"
            >
              <h2 className="font-display text-lg font-semibold text-ink">Restaurant Settings</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <label className="space-y-1">
                  <span className="block text-xs font-medium text-muted">Restaurant name</span>
                  <input
                    type="text"
                    value={settingsDraft.name || ''}
                    onChange={(e) => {
                      setSettingsDraft((p) => ({ ...p, name: e.target.value }));
                      setSettingsDirty(true);
                    }}
                    className="input-field"
                  />
                </label>
                <label className="space-y-1">
                  <span className="block text-xs font-medium text-muted">Opening hours</span>
                  <input
                    type="text"
                    value={settingsDraft.openingHours || ''}
                    onChange={(e) => {
                      setSettingsDraft((p) => ({ ...p, openingHours: e.target.value }));
                      setSettingsDirty(true);
                    }}
                    className="input-field"
                  />
                </label>
                <div className="sm:col-span-2">
                  <ImageUploadField
                    label="Restaurant logo (optional)"
                    preset="logo"
                    value={settingsDraft.logoUrl || ''}
                    hint="Appears on your QR menu, staff header, and printable QR table sheets."
                    onChange={(nextUrl) => {
                      setSettingsDraft((p) => ({ ...p, logoUrl: nextUrl }));
                      setSettingsDirty(true);
                    }}
                  />
                </div>
                <label className="space-y-1">
                  <span className="block text-xs font-medium text-muted">Sales tax %</span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={50}
                    value={settingsDraft.taxRate ?? 16}
                    onChange={(e) => {
                      setSettingsDraft((p) => ({ ...p, taxRate: Number(e.target.value) }));
                      setSettingsDirty(true);
                    }}
                    className="input-field tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="block text-xs font-medium text-muted">Service charge %</span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={30}
                    value={settingsDraft.serviceChargePercent ?? 0}
                    onChange={(e) => {
                      setSettingsDraft((p) => ({
                        ...p,
                        serviceChargePercent: Number(e.target.value),
                      }));
                      setSettingsDirty(true);
                    }}
                    className="input-field tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="block text-xs font-medium text-muted">Target prep time (min)</span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={5}
                    max={120}
                    value={settingsDraft.targetPrepTimeMin ?? 15}
                    onChange={(e) => {
                      setSettingsDraft((p) => ({
                        ...p,
                        targetPrepTimeMin: Number(e.target.value),
                      }));
                      setSettingsDirty(true);
                    }}
                    className="input-field tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="block text-xs font-medium text-muted">Default language</span>
                  <select
                    value={settingsDraft.defaultLang || 'en'}
                    onChange={(e) => {
                      setSettingsDraft((p) => ({
                        ...p,
                        defaultLang: e.target.value as 'en' | 'ur',
                      }));
                      setSettingsDirty(true);
                    }}
                    className="input-field"
                  >
                    <option value="en">English</option>
                    <option value="ur">Urdu (اردو)</option>
                  </select>
                </label>
                <label className="space-y-1 sm:col-span-2">
                  <span className="block text-xs font-medium text-muted">Receipt footer text</span>
                  <input
                    type="text"
                    value={settingsDraft.receiptFooter || ''}
                    onChange={(e) => {
                      setSettingsDraft((p) => ({ ...p, receiptFooter: e.target.value }));
                      setSettingsDirty(true);
                    }}
                    className="input-field"
                  />
                </label>
              </div>

              <div className="space-y-1 pt-2 border-t border-dashed border-hairline">
                <ToggleSwitch
                  id="settings-ordering"
                  checked={settingsDraft.orderingEnabled ?? true}
                  onChange={(next) => {
                    setSettingsDraft((p) => ({ ...p, orderingEnabled: next }));
                    setSettingsDirty(true);
                  }}
                  label="Enable QR table ordering"
                />
                <ToggleSwitch
                  id="settings-ratings"
                  checked={settingsDraft.ratingsEnabled ?? true}
                  onChange={(next) => {
                    setSettingsDraft((p) => ({ ...p, ratingsEnabled: next }));
                    setSettingsDirty(true);
                  }}
                  label="Show post-meal rating prompt"
                />
                <ToggleSwitch
                  id="settings-waiter-discount"
                  checked={settingsDraft.allowWaiterDiscount ?? true}
                  onChange={(next) => {
                    setSettingsDraft((p) => ({ ...p, allowWaiterDiscount: next }));
                    setSettingsDirty(true);
                  }}
                  label="Allow waiters to apply table discounts"
                />
              </div>

              <section className="space-y-4 border-t border-dashed border-hairline pt-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-base font-semibold text-ink">Payment Methods</h3>
                    <p className="text-xs text-muted">Waiters select a method while generating the bill. Digital methods show your QR and account details.</p>
                  </div>
                  <button type="button" className="btn-secondary text-xs shrink-0" onClick={() => {
                    const methods = settingsDraft.paymentMethods || DEFAULT_PAYMENT_METHODS;
                    const id = `custom-${Date.now().toString(36)}`;
                    setSettingsDraft((p) => ({ ...p, paymentMethods: [...methods, { id, label: 'New method', type: 'digital', enabled: true }] }));
                    setSettingsDirty(true);
                  }}>+ Add method</button>
                </div>
                {(settingsDraft.paymentMethods || DEFAULT_PAYMENT_METHODS).map((method, index) => (
                  <div key={method.id} className="rounded-[6px] border border-hairline bg-cream/30 p-3 space-y-3">
                    <div className="flex items-center gap-3">
                      <div className="flex-1 min-w-0">
                        <label className="block text-[11px] text-muted mb-1">Method name</label>
                        <input className="input-field" maxLength={40} value={method.label} onChange={(e) => {
                          const methods = [...(settingsDraft.paymentMethods || DEFAULT_PAYMENT_METHODS)];
                          methods[index] = { ...method, label: e.target.value };
                          setSettingsDraft((p) => ({ ...p, paymentMethods: methods })); setSettingsDirty(true);
                        }} />
                      </div>
                      <div className="pt-5">
                        <ToggleSwitch checked={method.enabled} label="Enabled" onChange={(enabled) => {
                          const methods = [...(settingsDraft.paymentMethods || DEFAULT_PAYMENT_METHODS)];
                          methods[index] = { ...method, enabled };
                          setSettingsDraft((p) => ({ ...p, paymentMethods: methods })); setSettingsDirty(true);
                        }} />
                      </div>
                      {!method.isBuiltIn && (
                        <button type="button" aria-label={`Remove ${method.label}`} className="btn-ghost text-tomato mt-4" onClick={() => {
                          const methods = (settingsDraft.paymentMethods || DEFAULT_PAYMENT_METHODS).filter((m) => m.id !== method.id);
                          setSettingsDraft((p) => ({ ...p, paymentMethods: methods })); setSettingsDirty(true);
                        }}><Trash2 className="w-4 h-4" /></button>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="text-[11px] text-muted space-y-1">Payment type
                        <select className="input-field" value={method.type} onChange={(e) => {
                          const methods = [...(settingsDraft.paymentMethods || DEFAULT_PAYMENT_METHODS)];
                          methods[index] = { ...method, type: e.target.value as 'cash' | 'digital' };
                          setSettingsDraft((p) => ({ ...p, paymentMethods: methods })); setSettingsDirty(true);
                        }}><option value="cash">Cash / physical</option><option value="digital">Online / digital</option></select>
                      </label>
                      <label className="text-[11px] text-muted space-y-1">Account title
                        <input className="input-field" value={method.accountTitle || ''} onChange={(e) => {
                          const methods = [...(settingsDraft.paymentMethods || DEFAULT_PAYMENT_METHODS)];
                          methods[index] = { ...method, accountTitle: e.target.value };
                          setSettingsDraft((p) => ({ ...p, paymentMethods: methods })); setSettingsDirty(true);
                        }} placeholder="Account holder name" />
                      </label>
                      <label className="text-[11px] text-muted space-y-1">Account / wallet number
                        <input className="input-field" value={method.accountNumber || ''} onChange={(e) => {
                          const methods = [...(settingsDraft.paymentMethods || DEFAULT_PAYMENT_METHODS)];
                          methods[index] = { ...method, accountNumber: e.target.value };
                          setSettingsDraft((p) => ({ ...p, paymentMethods: methods })); setSettingsDirty(true);
                        }} placeholder="03xx... / account number" />
                      </label>
                      <label className="text-[11px] text-muted space-y-1">IBAN (optional)
                        <input className="input-field" value={method.iban || ''} onChange={(e) => {
                          const methods = [...(settingsDraft.paymentMethods || DEFAULT_PAYMENT_METHODS)];
                          methods[index] = { ...method, iban: e.target.value };
                          setSettingsDraft((p) => ({ ...p, paymentMethods: methods })); setSettingsDirty(true);
                        }} placeholder="PK..." />
                      </label>
                    </div>
                    <label className="block text-[11px] text-muted space-y-1">Instructions / payment reference
                      <textarea className="input-field min-h-16" maxLength={240} value={method.instructions || ''} onChange={(e) => {
                        const methods = [...(settingsDraft.paymentMethods || DEFAULT_PAYMENT_METHODS)];
                        methods[index] = { ...method, instructions: e.target.value };
                        setSettingsDraft((p) => ({ ...p, paymentMethods: methods })); setSettingsDirty(true);
                      }} placeholder="Tell waiter what to verify..." />
                    </label>
                    {method.type === 'digital' && (
                      <ImageUploadField label={`${method.label} QR code`} preset="payment-qr" value={method.qrImageUrl || ''} hint="QR image is compressed before saving. Waiter can show it to the customer." onChange={(qrImageUrl) => {
                        const methods = [...(settingsDraft.paymentMethods || DEFAULT_PAYMENT_METHODS)];
                        methods[index] = { ...method, qrImageUrl };
                        setSettingsDraft((p) => ({ ...p, paymentMethods: methods })); setSettingsDirty(true);
                      }} />
                    )}
                  </div>
                ))}
              </section>

              <div className="flex sm:justify-end pt-2">
                <button
                  type="submit"
                  className="btn-primary w-full sm:w-auto"
                >
                  Save settings
                </button>
              </div>
            </form>

            <div className="lg:col-span-5 space-y-6">
              <form
                onSubmit={handleSaveNotifications}
                className="bg-card border border-hairline rounded-[6px] p-4 md:p-6 space-y-4"
              >
                <h2 className="font-display text-lg font-semibold text-ink">
                  Notifications & WhatsApp Preferences
                </h2>
                <p className="text-xs text-muted">
                  Staff can send manual WhatsApp updates via order links. Automated background SMS/WhatsApp webhook dispatch is marked <strong>BLOCKED</strong> on Starter Tier (requires Cloud Functions).
                </p>
                <label className="block space-y-1">
                  <span className="block text-xs font-medium text-muted">WhatsApp Business Number</span>
                  <input
                    type="tel"
                    placeholder="0300-1234567"
                    value={notifDraft.whatsappBusinessNumber || ''}
                    onChange={(e) =>
                      setNotifDraft((p) => ({ ...p, whatsappBusinessNumber: e.target.value }))
                    }
                    className="input-field"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="block text-xs font-medium text-muted">Webhook Endpoint (Future Blaze Tier)</span>
                  <input
                    type="url"
                    placeholder="https://hooks.example.com/orders"
                    value={notifDraft.webhookUrl || ''}
                    onChange={(e) =>
                      setNotifDraft((p) => ({ ...p, webhookUrl: e.target.value }))
                    }
                    className="input-field"
                  />
                </label>
                <div className="space-y-1">
                  <ToggleSwitch
                    checked={notifDraft.notifyOnOrderReceived}
                    onChange={(next) => setNotifDraft((p) => ({ ...p, notifyOnOrderReceived: next }))}
                    label="Flag new orders for notification"
                  />
                  <ToggleSwitch
                    checked={notifDraft.notifyOnOrderReady}
                    onChange={(next) => setNotifDraft((p) => ({ ...p, notifyOnOrderReady: next }))}
                    label="Prompt WhatsApp dispatch when Ready"
                  />
                  <ToggleSwitch
                    checked={notifDraft.notifyOnReservation}
                    onChange={(next) => setNotifDraft((p) => ({ ...p, notifyOnReservation: next }))}
                    label="Log reservation reminder alerts"
                  />
                </div>
                <button type="submit" disabled={submittingAction} className="btn-secondary w-full sm:w-auto text-xs">
                  Save notification preferences
                </button>
              </form>

              <section className="bg-card border border-hairline rounded-[6px] p-4 md:p-6 space-y-4">
                <h2 className="font-display text-lg font-semibold text-ink">
                  Customer Ratings Inbox
                </h2>
                {ratedOrders.length === 0 ? (
                  <p className="text-xs text-muted">No customer ratings submitted yet.</p>
                ) : (
                  <ul className="divide-y divide-hairline">
                    {ratedOrders.map((o) => (
                      <li key={o.id} className="py-3 space-y-1 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-ink tabular-nums">
                            {o.tableLabel} · Order #{o.orderNumber}
                          </span>
                          <span className="inline-flex items-center gap-1 font-semibold text-forest dark:text-kiwi tabular-nums">
                            <Star className="w-4 h-4" />
                            {o.rating}/5
                          </span>
                        </div>
                        {o.ratingComment && <p className="text-muted">{o.ratingComment}</p>}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </div>
        )}
      </div>

      {/* Cancel Order Modal */}
      <BottomSheetModal
        open={Boolean(cancelTarget && profile)}
        onClose={() => setCancelTarget(null)}
        ariaLabel={cancelTarget ? `Cancel Order #${cancelTarget.orderNumber}` : 'Cancel Order'}
        maxWidthClass="sm:max-w-md"
      >
        {cancelTarget && profile && (
          <div
            className="p-4 md:p-6 space-y-4"
            style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}
          >
            <h3 className="font-display text-lg font-semibold text-tomato">
              Cancel Order #{cancelTarget.orderNumber}
            </h3>
            <label className="space-y-1 block">
              <span className="block text-xs font-medium text-muted">
                Cancellation reason (logged in audit trail)
              </span>
              <input
                type="text"
                required
                placeholder="e.g. Guest changed order before cooking"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                className="input-field"
              />
            </label>
            <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2">
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                className="btn-secondary w-full sm:w-auto text-xs"
              >
                Keep order
              </button>
              <button
                type="button"
                disabled={!cancelReason.trim() || submittingAction}
                onClick={() => {
                  setSubmittingAction(true);
                  void cancelOrderWithAudit({
                    order: cancelTarget,
                    reason: cancelReason,
                    actor: profile,
                  })
                    .then(() => {
                      setCancelTarget(null);
                      setCancelReason('');
                      flash('Order cancelled and logged.');
                    })
                    .catch((err) =>
                      setErrorMsg(err instanceof Error ? err.message : 'Unable to cancel order.')
                    )
                    .finally(() => setSubmittingAction(false));
                }}
                className="min-h-[44px] px-4 bg-tomato text-white rounded-[6px] text-xs font-semibold disabled:opacity-50 btn-press w-full sm:w-auto"
              >
                Confirm cancel
              </button>
            </div>
          </div>
        )}
      </BottomSheetModal>

      {/* Refund Order Modal */}
      <BottomSheetModal
        open={Boolean(refundTarget && profile)}
        onClose={() => setRefundTarget(null)}
        ariaLabel={refundTarget ? `Refund Order #${refundTarget.orderNumber}` : 'Refund Order'}
        maxWidthClass="sm:max-w-md"
      >
        {refundTarget && profile && (
          <form
            onSubmit={handleRefundSubmit}
            className="p-4 md:p-6 space-y-4"
            style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}
          >
            <h3 className="font-display text-lg font-semibold text-tomato">
              Refund Order #{refundTarget.orderNumber} (Max {formatRs(refundTarget.total)})
            </h3>
            <label className="space-y-1 block">
              <span className="block text-xs font-medium text-muted">Refund Amount (Rs)</span>
              <input
                type="number"
                required
                min={1}
                max={refundTarget.total}
                value={refundAmount}
                onChange={(e) => setRefundAmount(e.target.value)}
                className="input-field tabular-nums"
              />
            </label>
            <label className="space-y-1 block">
              <span className="block text-xs font-medium text-muted">Refund Reason</span>
              <input
                type="text"
                required
                minLength={2}
                placeholder="e.g. Wrong dish delivered / guest dissatisfaction"
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                className="input-field"
              />
            </label>
            <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2">
              <button
                type="button"
                onClick={() => setRefundTarget(null)}
                className="btn-secondary w-full sm:w-auto text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingAction || !refundReason.trim()}
                className="min-h-[44px] px-4 bg-tomato text-white rounded-[6px] text-xs font-semibold disabled:opacity-50 btn-press w-full sm:w-auto"
              >
                {submittingAction ? 'Processing...' : 'Confirm refund'}
              </button>
            </div>
          </form>
        )}
      </BottomSheetModal>
    </StaffShell>
  );
};
