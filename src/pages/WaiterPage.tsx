import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowRightLeft,
  Bell,
  Check,
  Plus,
  Printer,
  ReceiptText,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { StaffShell, type BreadcrumbItem } from '../components/layout/StaffShell';
import { BottomSheetModal, EASE_OUT } from '../components/shared/MotionPrimitives';
import { ReceiptCard } from '../components/shared/ReceiptCard';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useUnsavedChanges } from '../context/UnsavedChangesContext';
import { restaurant as mockRestaurant } from '../lib/mock';
import { formatRs } from '../lib/pricing';
import {
  applyOrderDiscount,
  closeTableAndPay,
  moveTableOrders,
  placeOrder,
  resolveServiceRequest,
  serveOrder,
  subscribeAllRestaurants,
  subscribeMenuItems,
  subscribePlanById,
  subscribeRestaurantById,
  subscribeRestaurantOrders,
  subscribeServiceRequests,
  subscribeTables,
  timestampToMillis,
} from '../services/firestoreService';
import { DEMO_RESTAURANT_ID } from '../services/seedService';
import type {
  DiningTable,
  MenuItem,
  Order,
  OrderItem,
  PaymentMethod,
  Plan,
  Restaurant,
  ServiceRequest,
} from '../types/models';

function chimeWaiter() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.setValueAtTime(880, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.36);
  } catch {
    // Ignore audio lock
  }
}

interface WaiterPageProps {
  mode?: 'waiter' | 'pos';
}

export const WaiterPage: React.FC<WaiterPageProps> = ({ mode = 'waiter' }) => {
  const { profile } = useAuth();
  const { showToast } = useToast();
  const { setDirtyKey, confirmLeave } = useUnsavedChanges();
  const location = useLocation();
  const navigate = useNavigate();
  const { tableId: routeTableId } = useParams<{ tableId?: string }>();
  const reduced = useReducedMotion();

  const isOrdersView = location.pathname.endsWith('/orders');
  const baseTablesPath = mode === 'pos' ? '/pos' : '/waiter/tables';
  const baseOrdersPath = mode === 'pos' ? '/pos/orders' : '/waiter/orders';

  const [selectedRestId, setSelectedRestId] = useState<string>(
    profile?.restaurantId || DEMO_RESTAURANT_ID
  );
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [tables, setTables] = useState<DiningTable[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [requests, setRequests] = useState<ServiceRequest[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);

  const [soundOn, setSoundOn] = useState(true);
  const [nowMs, setNowMs] = useState(Date.now());
  const [showBillModal, setShowBillModal] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<Exclude<PaymentMethod, 'unpaid'>>('cash');
  const [showManualOrderModal, setShowManualOrderModal] = useState(false);
  const [manualItems, setManualItems] = useState<Record<string, number>>({});
  const [manualNote, setManualNote] = useState('');
  const [moveTargetId, setMoveTargetId] = useState('');
  const [discountAmount, setDiscountAmount] = useState('');
  const [discountReason, setDiscountReason] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<string>('active');
  const [quickSheetTableId, setQuickSheetTableId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const knownReadyIds = useRef<Set<string>>(new Set());
  const readyInit = useRef(false);

  useEffect(() => {
    const hasManualEdits =
      showManualOrderModal &&
      (Object.values(manualItems).some((q) => q > 0) || manualNote.trim().length > 0);
    setDirtyKey('waiter-manual-order', hasManualEdits);
  }, [showManualOrderModal, manualItems, manualNote, setDirtyKey]);

  useEffect(() => {
    return () => setDirtyKey('waiter-manual-order', false);
  }, [setDirtyKey]);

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
    const tId = window.setInterval(() => setNowMs(Date.now()), 15000);
    return () => window.clearInterval(tId);
  }, []);

  useEffect(() => {
    if (!selectedRestId) return;
    const u1 = subscribeRestaurantById(selectedRestId, setRestaurant);
    const u2 = subscribeTables(selectedRestId, setTables);
    const u3 = subscribeRestaurantOrders(selectedRestId, (list) => {
      setOrders(list);
      const ready = list.filter((o) => o.status === 'ready');
      if (readyInit.current && soundOn) {
        if (ready.some((o) => !knownReadyIds.current.has(o.id))) {
          chimeWaiter();
        }
      }
      readyInit.current = true;
      knownReadyIds.current = new Set(ready.map((o) => o.id));
    });
    const u4 = subscribeServiceRequests(selectedRestId, setRequests);
    const u5 = subscribeMenuItems(selectedRestId, setMenuItems);
    return () => {
      u1();
      u2();
      u3();
      u4();
      u5();
    };
  }, [selectedRestId, soundOn]);

  useEffect(() => {
    if (!restaurant?.planId) return;
    return subscribePlanById(restaurant.planId, setPlan);
  }, [restaurant?.planId]);

  const activeOrdersByTable = useMemo(() => {
    const map = new Map<string, Order[]>();
    for (const o of orders) {
      if (o.status === 'completed' || o.status === 'cancelled') continue;
      const list = map.get(o.tableId) || [];
      list.push(o);
      map.set(o.tableId, list);
    }
    return map;
  }, [orders]);

  const sortedTables = useMemo(() => {
    return [...tables].sort((a, b) => {
      const aReady = (activeOrdersByTable.get(a.id) || []).some((o) => o.status === 'ready') ? 0 : 1;
      const bReady = (activeOrdersByTable.get(b.id) || []).some((o) => o.status === 'ready') ? 0 : 1;
      if (aReady !== bReady) return aReady - bReady;
      return a.label.localeCompare(b.label, undefined, { numeric: true });
    });
  }, [tables, activeOrdersByTable]);

  const selectedTable = useMemo(() => {
    if (routeTableId) {
      return tables.find((t) => t.id === routeTableId) || null;
    }
    return sortedTables[0] || null;
  }, [routeTableId, tables, sortedTables]);

  const selectedTableOrders = useMemo(
    () => (selectedTable ? activeOrdersByTable.get(selectedTable.id) || [] : []),
    [selectedTable, activeOrdersByTable]
  );

  const openRequests = useMemo(
    () => requests.filter((r) => r.status === 'open'),
    [requests]
  );

  const selectedTableRequests = useMemo(
    () => (selectedTable ? openRequests.filter((r) => r.tableId === selectedTable.id) : []),
    [openRequests, selectedTable]
  );

  const quickSheetTable = useMemo(
    () => (quickSheetTableId ? tables.find((t) => t.id === quickSheetTableId) || null : null),
    [tables, quickSheetTableId]
  );
  const quickSheetOrders = useMemo(
    () => (quickSheetTable ? activeOrdersByTable.get(quickSheetTable.id) || [] : []),
    [quickSheetTable, activeOrdersByTable]
  );
  const quickSheetRequests = useMemo(
    () => (quickSheetTable ? openRequests.filter((r) => r.tableId === quickSheetTable.id) : []),
    [openRequests, quickSheetTable]
  );

  const notifications = useMemo(() => {
    const items: { id: string; tableId: string; title: string; timeMs: number; urgent: boolean }[] =
      [];
    for (const req of openRequests) {
      const label =
        req.type === 'request_bill'
          ? 'requested the bill'
          : req.type === 'water'
          ? 'requested water'
          : 'called a waiter';
      items.push({
        id: `req-${req.id}`,
        tableId: req.tableId,
        title: `${req.tableLabel} ${label}`,
        timeMs: timestampToMillis(req.createdAt),
        urgent: true,
      });
    }
    for (const ord of orders.filter((o) => o.status === 'ready')) {
      items.push({
        id: `ord-${ord.id}`,
        tableId: ord.tableId,
        title: `${ord.tableLabel} Order #${ord.orderNumber} is ready to serve`,
        timeMs: timestampToMillis(ord.readyAt || ord.updatedAt),
        urgent: false,
      });
    }
    return items.sort((a, b) => b.timeMs - a.timeMs).slice(0, 12);
  }, [openRequests, orders]);

  const combinedBillItems: OrderItem[] = useMemo(
    () => selectedTableOrders.flatMap((o) => o.items),
    [selectedTableOrders]
  );

  const billSummary = useMemo(() => {
    const subtotal = selectedTableOrders.reduce((s, o) => s + o.subtotal, 0);
    const tax = selectedTableOrders.reduce((s, o) => s + o.tax, 0);
    const serviceCharge = selectedTableOrders.reduce((s, o) => s + o.serviceCharge, 0);
    const discount = selectedTableOrders.reduce((s, o) => s + o.discount, 0);
    const total = selectedTableOrders.reduce((s, o) => s + o.total, 0);
    return { subtotal, tax, serviceCharge, discount, total };
  }, [selectedTableOrders]);

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (orderStatusFilter === 'active') {
        return o.status !== 'completed' && o.status !== 'cancelled';
      }
      if (orderStatusFilter === 'all') return true;
      return o.status === orderStatusFilter;
    });
  }, [orders, orderStatusFilter]);

  const handleManualOrderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restaurant || !selectedTable) return;
    const chosen: OrderItem[] = [];
    for (const item of menuItems) {
      const qty = manualItems[item.id] || 0;
      if (qty > 0 && item.available) {
        chosen.push({
          menuItemId: item.id,
          nameEn: item.nameEn,
          nameUr: item.nameUr,
          price: item.price,
          qty,
        });
      }
    }
    if (chosen.length === 0) return;
    setBusy(true);
    try {
      await placeOrder({
        restaurantId: restaurant.id,
        tableId: selectedTable.id,
        tableLabel: selectedTable.label,
        sessionId: selectedTable.activeSessionId || `waiter_${Date.now()}`,
        items: chosen,
        kitchenNote: manualNote,
        source: 'waiter',
        guests: Math.max(1, selectedTable.guests || 2),
      });
      setManualItems({});
      setManualNote('');
      setDirtyKey('waiter-manual-order', false);
      setShowManualOrderModal(false);
      showToast(`Order sent to kitchen for ${selectedTable.label}.`, 'success');
    } finally {
      setBusy(false);
    }
  };

  const closeManualModalSafe = () => {
    confirmLeave(() => {
      setManualItems({});
      setManualNote('');
      setShowManualOrderModal(false);
    });
  };

  const handleApplyDiscount = async () => {
    if (!selectedTableOrders[0]) return;
    const amt = Number(discountAmount);
    if (!Number.isFinite(amt) || amt < 0 || !discountReason.trim()) return;
    setBusy(true);
    try {
      await applyOrderDiscount({
        order: selectedTableOrders[0],
        discountRupees: amt,
        reason: discountReason,
      });
      setDiscountAmount('');
      setDiscountReason('');
      showToast('Discount applied to order.', 'success');
    } finally {
      setBusy(false);
    }
  };

  const handleMoveTable = async () => {
    if (!restaurant || !selectedTable || !moveTargetId) return;
    const target = tables.find((t) => t.id === moveTargetId);
    if (!target) return;
    setBusy(true);
    try {
      await moveTableOrders({
        restaurantId: restaurant.id,
        fromTable: selectedTable,
        toTable: target,
        sessionOrders: selectedTableOrders,
      });
      setMoveTargetId('');
      showToast(`Moved ${selectedTable.label} to ${target.label}.`, 'success');
      navigate(`${baseTablesPath}/${target.id}`);
    } finally {
      setBusy(false);
    }
  };

  const handleCloseTable = async () => {
    if (!selectedTable) return;
    setBusy(true);
    try {
      await closeTableAndPay({
        table: selectedTable,
        ordersToClose: selectedTableOrders,
        paymentMethod,
      });
      setShowBillModal(false);
      showToast(`${selectedTable.label} marked paid (${paymentMethod}) and closed.`, 'success');
      if (routeTableId) navigate(baseTablesPath);
    } finally {
      setBusy(false);
    }
  };

  const pageTitle = isOrdersView
    ? mode === 'pos'
      ? 'POS Orders'
      : 'Waiter Orders'
    : routeTableId && selectedTable
    ? `${mode === 'pos' ? 'POS' : 'Table'} · ${selectedTable.label}`
    : mode === 'pos'
    ? 'POS Counter'
    : 'Waiter Floor';

  const pageSubtitle = isOrdersView
    ? 'Live serving queue and guest requests'
    : 'Ready tables appear first with a Forest Green border.';

  const breadcrumbs: BreadcrumbItem[] | undefined =
    routeTableId && !isOrdersView
      ? [
          { label: mode === 'pos' ? 'POS' : 'Tables', to: baseTablesPath },
          { label: selectedTable ? `Table ${selectedTable.label}` : 'Table Details' },
        ]
      : undefined;

  const headerActions = (
    <>
      {profile?.role === 'super_admin' && restaurants.length > 0 && (
        <select
          aria-label="Select branch"
          value={selectedRestId}
          onChange={(e) => setSelectedRestId(e.target.value)}
          className="input-field w-auto text-xs font-medium bg-card"
        >
          {restaurants.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
      )}
      <button
        type="button"
        onClick={() => setSoundOn((s) => !s)}
        className="btn-secondary text-xs"
      >
        {soundOn ? <Volume2 className="w-4 h-4 shrink-0" /> : <VolumeX className="w-4 h-4 shrink-0" />}
        {soundOn ? 'Alerts on' : 'Muted'}
      </button>
    </>
  );

  return (
    <StaffShell
      pageTitle={pageTitle}
      pageSubtitle={pageSubtitle}
      restaurantName={restaurant?.name}
      logoUrl={restaurant?.logoUrl}
      breadcrumbs={breadcrumbs}
      backTo={routeTableId && !isOrdersView ? baseTablesPath : undefined}
      backLabel={mode === 'pos' ? 'All POS tables' : 'All tables'}
      headerActions={headerActions}
    >
      {plan && !plan.hasWaiterDashboard && mode === 'waiter' ? (
        <div className="max-w-3xl mx-auto py-8">
          <div className="bg-card border border-hairline rounded-[6px] p-8 text-center space-y-3">
            <h2 className="font-display text-2xl font-semibold text-ink">
              Waiter Station requires Pro Plan
            </h2>
            <p className="text-sm text-muted">
              Upgrade {restaurant?.name} to Pro (Rs 9,999/mo) to unlock live floor tables, service requests, and table billing.
            </p>
          </div>
        </div>
      ) : isOrdersView ? (
        <div className="space-y-6">
          {/* Open Service Requests Strip */}
          {openRequests.length > 0 && (
            <section className="bg-card border border-tomato rounded-[6px] p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-dashed border-hairline pb-2">
                <h2 className="font-display text-base font-semibold text-tomato flex items-center gap-2">
                  <Bell className="w-4 h-4 shrink-0 pulse-alert-subtle" />
                  Open Guest Requests ({openRequests.length})
                </h2>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 items-stretch">
                {openRequests.map((req) => (
                  <div
                    key={req.id}
                    className="border border-tomato/50 bg-tomato/5 rounded-[6px] p-3 flex items-center justify-between gap-2 text-xs pulse-alert-subtle"
                  >
                    <div>
                      <div className="font-semibold text-ink">Table {req.tableLabel}</div>
                      <div className="text-muted capitalize">{req.type.replace('_', ' ')}</div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => navigate(`${baseTablesPath}/${req.tableId}`)}
                        className="btn-secondary px-3 text-xs"
                      >
                        Table
                      </button>
                      <button
                        type="button"
                        onClick={() => void resolveServiceRequest(req.id)}
                        className="btn-primary px-3 text-xs"
                      >
                        <Check className="w-4 h-4 shrink-0" />
                        Done
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Filter strip */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  ['active', 'Active'],
                  ['ready', 'Ready'],
                  ['served', 'Served'],
                  ['completed', 'Paid / Closed'],
                  ['all', 'All'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setOrderStatusFilter(key)}
                  className={
                    orderStatusFilter === key
                      ? 'btn-primary px-3 text-xs'
                      : 'btn-secondary px-3 text-xs'
                  }
                >
                  {label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => navigate(baseTablesPath)}
              className="btn-secondary text-xs"
            >
              Open {mode === 'pos' ? 'POS tables' : 'floor grid'}
            </button>
          </div>

          {filteredOrders.length === 0 ? (
            <div className="bg-card border border-hairline rounded-[6px] p-8 text-center text-sm text-muted">
              No orders matching this filter right now.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 items-stretch">
              {filteredOrders.map((ord, idx) => (
                <motion.article
                  key={ord.id}
                  layout="position"
                  initial={reduced ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: reduced ? 0 : 0.2,
                    delay: reduced ? 0 : Math.min(idx, 9) * 0.03,
                    ease: EASE_OUT,
                  }}
                  className={`h-full bg-card border rounded-[6px] p-4 flex flex-col justify-between gap-3 card-lift ${
                    ord.status === 'ready' ? 'border-2 border-forest' : 'border-hairline'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between border-b border-dashed border-hairline pb-3">
                      <div>
                        <div className="font-display font-semibold text-base text-ink tabular-nums">
                          {ord.tableLabel} · #{ord.orderNumber}
                        </div>
                        <div className="text-xs text-muted capitalize">
                          Source: {ord.source} · {ord.paymentStatus}
                        </div>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-[4px] text-xs font-semibold ${
                          ord.status === 'ready'
                            ? 'bg-kiwi text-forest'
                            : ord.status === 'cancelled'
                            ? 'bg-tomato text-white'
                            : 'bg-cream border border-hairline text-ink'
                        }`}
                      >
                        {ord.status}
                      </span>
                    </div>

                    <ul className="space-y-1 text-xs">
                      {ord.items.map((it, i) => (
                        <li key={i} className="flex items-baseline">
                          <span className="truncate">
                            {it.qty}x {it.nameEn}
                          </span>
                          <span className="dotted-leader" aria-hidden="true" />
                          <span className="tabular-nums shrink-0 text-end">
                            {formatRs(it.price * it.qty)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="pt-3 border-t border-dashed border-hairline flex items-center justify-between gap-2">
                    <span className="font-display font-semibold text-base text-carrot tabular-nums">
                      {formatRs(ord.total)}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => navigate(`${baseTablesPath}/${ord.tableId}`)}
                        className="btn-secondary px-3 text-xs"
                      >
                        Table
                      </button>
                      {ord.status === 'ready' && (
                        <button
                          type="button"
                          onClick={() => void serveOrder(ord.id)}
                          className="btn-primary px-3 text-xs font-semibold"
                        >
                          Serve now
                        </button>
                      )}
                    </div>
                  </div>
                </motion.article>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Tables Grid + Notifications */}
          <div
            className={`lg:col-span-7 space-y-6 no-print ${
              routeTableId ? 'hidden lg:block' : 'block'
            }`}
          >
            {/* Live Call-Waiter / Request-Bill Alerts Banner */}
            {openRequests.length > 0 && (
              <section className="bg-card border border-tomato rounded-[6px] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-tomato flex items-center gap-2">
                    <Bell className="w-4 h-4 shrink-0 pulse-alert-subtle" />
                    Live Table Alerts ({openRequests.length})
                  </span>
                </div>
                <div className="space-y-2">
                  {openRequests.slice(0, 4).map((req) => (
                    <div
                      key={req.id}
                      className="flex items-center justify-between gap-2 bg-tomato/5 border border-tomato/30 rounded-[6px] px-3 py-2 text-xs pulse-alert-subtle"
                    >
                      <span className="font-medium text-ink">
                        <strong>{req.tableLabel}</strong> ·{' '}
                        {req.type === 'request_bill'
                          ? 'Requested bill'
                          : req.type === 'water'
                          ? 'Requested water'
                          : 'Called waiter'}
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => navigate(`${baseTablesPath}/${req.tableId}`)}
                          className="btn-secondary px-3 text-xs"
                        >
                          Open
                        </button>
                        <button
                          type="button"
                          onClick={() => void resolveServiceRequest(req.id)}
                          className="btn-primary px-3 text-xs"
                        >
                          <Check className="w-4 h-4 shrink-0" />
                          Done
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section className="grid grid-cols-2 sm:grid-cols-3 gap-3 items-stretch">
              {sortedTables.map((table) => {
                const tOrders = activeOrdersByTable.get(table.id) || [];
                const hasReady = tOrders.some((o) => o.status === 'ready');
                const hasCall = openRequests.some((r) => r.tableId === table.id);
                const isSelected = table.id === selectedTable?.id;
                const minutesSeated = table.seatedAt
                  ? Math.max(0, Math.floor((nowMs - timestampToMillis(table.seatedAt)) / 60000))
                  : 0;

                const statusLabel = hasReady
                  ? 'Ready to serve'
                  : table.status === 'needs_bill'
                  ? 'Needs bill'
                  : table.status === 'occupied'
                  ? 'Occupied'
                  : 'Free';

                return (
                  <motion.button
                    key={table.id}
                    layout="position"
                    type="button"
                    onClick={() => {
                      if (window.innerWidth < 1024 && !routeTableId) {
                        setQuickSheetTableId(table.id);
                      } else {
                        navigate(`${baseTablesPath}/${table.id}`);
                      }
                    }}
                    className={`h-full min-h-[96px] text-left p-4 rounded-[6px] flex flex-col justify-between transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-forest btn-press card-lift ${
                      isSelected
                        ? 'bg-sunshine text-forest border-2 border-forest'
                        : hasCall
                        ? 'bg-card border-2 border-tomato text-ink pulse-alert-subtle'
                        : hasReady
                        ? 'bg-card border-2 border-forest text-ink'
                        : 'bg-card border border-hairline text-ink hover:border-forest'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 w-full">
                      <span className="font-display font-semibold text-lg">{table.label}</span>
                      <span
                        className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                          hasCall
                            ? 'bg-tomato pulse-alert-subtle'
                            : hasReady
                            ? 'bg-kiwi'
                            : table.status === 'needs_bill'
                            ? 'bg-carrot'
                            : table.status === 'occupied'
                            ? 'bg-forest'
                            : 'bg-hairline'
                        }`}
                      />
                    </div>
                    <div className="mt-2">
                      <div className="text-xs font-medium">{statusLabel}</div>
                      <div
                        className={`mt-1 text-xs tabular-nums ${
                          isSelected ? 'text-forest/80' : 'text-muted'
                        }`}
                      >
                        {table.status === 'free'
                          ? `${table.seats} seats`
                          : `${table.guests || 2} guests · ${minutesSeated} min`}
                      </div>
                    </div>
                  </motion.button>
                );
              })}
            </section>

            {/* Notifications List */}
            <section className="bg-card border border-hairline rounded-[6px] p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-dashed border-hairline pb-2">
                <h2 className="font-display text-base font-semibold text-ink flex items-center gap-2">
                  <Bell className="w-4 h-4 shrink-0" />
                  Notifications
                </h2>
                <button
                  type="button"
                  onClick={() => navigate(baseOrdersPath)}
                  className="text-xs font-medium text-forest dark:text-kiwi underline underline-offset-4"
                >
                  Open queue ({notifications.length})
                </button>
              </div>
              {notifications.length === 0 ? (
                <p className="text-xs text-muted py-2">No active alerts or ready orders.</p>
              ) : (
                <ul className="divide-y divide-hairline">
                  {notifications.map((n) => (
                    <li key={n.id} className="py-2 flex items-center justify-between gap-3 text-xs">
                      <button
                        type="button"
                        onClick={() => navigate(`${baseTablesPath}/${n.tableId}`)}
                        className="flex items-center gap-2 text-ink text-left hover:underline min-h-[36px]"
                      >
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            n.urgent ? 'bg-tomato pulse-alert-subtle' : 'bg-kiwi'
                          }`}
                        />
                        {n.title}
                      </button>
                      <span className="text-muted tabular-nums shrink-0 text-end">
                        {new Date(n.timeMs).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          {/* Right: Selected Table Detail */}
          <aside
            className={`lg:col-span-5 space-y-4 ${
              routeTableId ? 'block' : 'hidden lg:block'
            }`}
          >
            {!selectedTable ? (
              <div className="bg-card border border-hairline rounded-[6px] p-6 text-center text-sm text-muted">
                Select a table to inspect orders and billing.
              </div>
            ) : (
              <div className="bg-card border border-hairline rounded-[6px] p-4 md:p-6 space-y-4 no-print">
                <div className="flex items-center justify-between border-b border-dashed border-hairline pb-3 gap-2">
                  <div>
                    <h2 className="font-display text-xl font-semibold text-ink">
                      Table {selectedTable.label}
                    </h2>
                    <p className="text-xs text-muted tabular-nums">
                      {selectedTable.seats} seats · {selectedTable.status.replace('_', ' ')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowManualOrderModal(true)}
                    className="btn-primary text-xs"
                  >
                    <Plus className="w-4 h-4 shrink-0" />
                    Take order
                  </button>
                </div>

                {/* Open Service Requests */}
                {selectedTableRequests.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-tomato">Open Requests</div>
                    {selectedTableRequests.map((req) => (
                      <div
                        key={req.id}
                        className="border border-tomato/50 bg-tomato/5 rounded-[6px] px-3 py-2 flex items-center justify-between gap-2 text-xs pulse-alert-subtle"
                      >
                        <span className="font-medium text-ink capitalize">
                          {req.type.replace('_', ' ')}
                        </span>
                        <button
                          type="button"
                          onClick={() => void resolveServiceRequest(req.id)}
                          className="btn-primary px-3 text-xs"
                        >
                          <Check className="w-4 h-4 shrink-0" />
                          Done
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Orders for this table */}
                {selectedTableOrders.length === 0 ? (
                  <p className="text-xs text-muted py-4 text-center">
                    No active orders on {selectedTable.label}.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {selectedTableOrders.map((ord) => (
                      <div
                        key={ord.id}
                        className="border border-hairline bg-cream rounded-[6px] p-4 space-y-2"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-ink tabular-nums">
                            Order #{ord.orderNumber} ({ord.source})
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-[4px] font-medium ${
                              ord.status === 'ready'
                                ? 'bg-kiwi text-forest'
                                : 'bg-card border border-hairline text-ink'
                            }`}
                          >
                            {ord.status}
                          </span>
                        </div>
                        <ul className="text-xs space-y-1">
                          {ord.items.map((it, idx) => (
                            <li key={idx} className="flex items-baseline">
                              <span>
                                {it.qty}x {it.nameEn}
                              </span>
                              <span className="dotted-leader" aria-hidden="true" />
                              <span className="tabular-nums text-end">{formatRs(it.price * it.qty)}</span>
                            </li>
                          ))}
                        </ul>
                        {ord.status === 'ready' && (
                          <button
                            type="button"
                            onClick={() => void serveOrder(ord.id)}
                            className="btn-primary w-full text-xs font-semibold"
                          >
                            Serve now
                          </button>
                        )}
                      </div>
                    ))}

                    {/* Move / Merge Table */}
                    <div className="pt-2 border-t border-dashed border-hairline flex items-center gap-2">
                      <select
                        aria-label="Move orders to another table"
                        value={moveTargetId}
                        onChange={(e) => setMoveTargetId(e.target.value)}
                        className="input-field flex-1 text-xs"
                      >
                        <option value="">Move / merge to table...</option>
                        {tables
                          .filter((t) => t.id !== selectedTable.id)
                          .map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.label} ({t.status})
                            </option>
                          ))}
                      </select>
                      <button
                        type="button"
                        disabled={!moveTargetId || busy}
                        onClick={() => void handleMoveTable()}
                        className="btn-secondary text-xs"
                      >
                        <ArrowRightLeft className="w-4 h-4 shrink-0" />
                        Move
                      </button>
                    </div>

                    {/* Discount */}
                    {restaurant?.allowWaiterDiscount && (
                      <div className="pt-2 border-t border-dashed border-hairline space-y-2">
                        <div className="text-xs font-medium text-muted">Apply discount (Rs)</div>
                        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                          <input
                            type="number"
                            inputMode="numeric"
                            min={0}
                            placeholder="Amount"
                            value={discountAmount}
                            onChange={(e) => setDiscountAmount(e.target.value)}
                            className="input-field w-28 tabular-nums"
                          />
                          <input
                            type="text"
                            placeholder="Reason"
                            value={discountReason}
                            onChange={(e) => setDiscountReason(e.target.value)}
                            className="input-field flex-1 min-w-[120px]"
                          />
                          <button
                            type="button"
                            disabled={busy || !discountAmount || !discountReason.trim()}
                            onClick={() => void handleApplyDiscount()}
                            className="btn-secondary text-xs"
                          >
                            Apply
                          </button>
                        </div>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => setShowBillModal(true)}
                      className="btn-primary w-full"
                    >
                      <ReceiptText className="w-4 h-4 shrink-0" />
                      Generate bill · {formatRs(billSummary.total)}
                    </button>
                  </div>
                )}
              </div>
            )}
          </aside>
        </div>
      )}

      {/* Bill & Payment Modal / Bottom Sheet */}
      <BottomSheetModal
        open={Boolean(showBillModal && selectedTable)}
        onClose={() => setShowBillModal(false)}
        ariaLabel={selectedTable ? `Table ${selectedTable.label} Final Bill` : 'Final Bill'}
        maxWidthClass="sm:max-w-md"
        isPrintSheet
      >
        {selectedTable && (
          <div
            className="p-4 sm:p-6 space-y-4 overflow-y-auto flex-1 print-sheet"
            style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
          >
            <div className="flex items-center justify-between no-print">
              <h3 className="font-display text-lg font-semibold text-ink">
                Table {selectedTable.label} Final Bill
              </h3>
              <button
                type="button"
                onClick={() => setShowBillModal(false)}
                aria-label="Close bill modal"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center text-muted hover:text-ink btn-press"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <ReceiptCard
              title={restaurant?.name || mockRestaurant.name}
              subtitle={`Table ${selectedTable.label}`}
              items={combinedBillItems}
              subtotal={billSummary.subtotal}
              tax={billSummary.tax}
              taxRate={restaurant?.taxRate ?? 16}
              serviceCharge={billSummary.serviceCharge}
              discount={billSummary.discount}
              total={billSummary.total}
              footerText={restaurant?.receiptFooter}
            />

            <div className="space-y-2 no-print">
              <div className="text-xs font-semibold text-ink">Record payment method</div>
              <div className="grid grid-cols-2 gap-2">
                {(['cash', 'card', 'jazzcash', 'easypaisa'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setPaymentMethod(m)}
                    className={
                      paymentMethod === m
                        ? 'btn-primary text-xs capitalize'
                        : 'btn-secondary bg-cream text-xs capitalize'
                    }
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2 pt-1 no-print sticky bottom-0 bg-card pb-1">
              <button
                type="button"
                onClick={() => window.print()}
                className="btn-secondary text-xs"
              >
                <Printer className="w-4 h-4 shrink-0" />
                Print bill
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleCloseTable()}
                className="btn-primary flex-1 font-semibold"
              >
                Close table & mark paid
              </button>
            </div>
          </div>
        )}
      </BottomSheetModal>

      {/* Waiter Manual Order Sheet */}
      <BottomSheetModal
        open={Boolean(showManualOrderModal && selectedTable)}
        onClose={closeManualModalSafe}
        ariaLabel="Take manual order"
        maxWidthClass="sm:max-w-lg"
      >
        {selectedTable && (
          <form
            onSubmit={handleManualOrderSubmit}
            className="p-4 sm:p-6 space-y-4 max-h-[88dvh] flex flex-col"
            style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
          >
            <div className="flex items-center justify-between border-b border-dashed border-hairline pb-3 shrink-0">
              <h3 className="font-display text-lg font-semibold text-ink">
                New {mode === 'pos' ? 'POS' : 'Waiter'} Order · {selectedTable.label}
              </h3>
              <button
                type="button"
                onClick={closeManualModalSafe}
                aria-label="Close order modal"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center text-muted hover:text-ink btn-press"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2 flex-1 overflow-y-auto pe-1">
              {menuItems
                .filter((m) => m.available)
                .map((m) => {
                  const qty = manualItems[m.id] || 0;
                  return (
                    <div
                      key={m.id}
                      className="flex items-center justify-between gap-3 py-2 border-b border-dotted border-hairline text-sm"
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-ink truncate">{m.nameEn}</div>
                        <div className="text-xs text-muted tabular-nums">{formatRs(m.price)}</div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setManualItems((p) => ({
                              ...p,
                              [m.id]: Math.max(0, (p[m.id] || 0) - 1),
                            }))
                          }
                          aria-label={`Decrease ${m.nameEn}`}
                          className="btn-secondary min-w-[44px] px-0"
                        >
                          -
                        </button>
                        <span className="w-6 text-center tabular-nums font-semibold">{qty}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setManualItems((p) => ({ ...p, [m.id]: (p[m.id] || 0) + 1 }))
                          }
                          aria-label={`Increase ${m.nameEn}`}
                          className="btn-secondary min-w-[44px] px-0"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  );
                })}
            </div>

            <div className="space-y-3 pt-2 border-t border-dashed border-hairline shrink-0">
              <div>
                <label htmlFor="manual-kitchen-note" className="block text-xs font-medium text-muted mb-1">
                  Kitchen note (optional)
                </label>
                <input
                  id="manual-kitchen-note"
                  type="text"
                  maxLength={250}
                  placeholder="Special prep instructions"
                  value={manualNote}
                  onChange={(e) => setManualNote(e.target.value)}
                  className="input-field"
                />
              </div>

              <button type="submit" disabled={busy} className="btn-primary w-full">
                {busy ? 'Sending...' : 'Send order to kitchen'}
              </button>
            </div>
          </form>
        )}
      </BottomSheetModal>

      {/* Phone Quick Actions Bottom Sheet (<lg) */}
      <BottomSheetModal
        open={Boolean(quickSheetTable)}
        onClose={() => setQuickSheetTableId(null)}
        ariaLabel={quickSheetTable ? `Table ${quickSheetTable.label} actions` : 'Table actions'}
        maxWidthClass="sm:max-w-md lg:hidden"
      >
        {quickSheetTable && (
          <div className="flex flex-col max-h-[84dvh]">
            <div className="px-4 pt-2 pb-3 border-b border-dashed border-hairline flex items-center justify-between gap-2 shrink-0">
              <div>
                <h3 className="font-display text-xl font-semibold text-ink">
                  Table {quickSheetTable.label}
                </h3>
                <p className="text-xs text-muted tabular-nums">
                  {quickSheetTable.seats} seats · {quickSheetTable.status.replace('_', ' ')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQuickSheetTableId(null)}
                aria-label="Close table actions"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center text-muted hover:text-ink btn-press"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="px-4 py-4 space-y-3 overflow-y-auto flex-1">
              {quickSheetRequests.map((req) => (
                <div
                  key={req.id}
                  className="border border-tomato/50 bg-tomato/5 rounded-[6px] px-3 py-2 flex items-center justify-between gap-2 text-xs pulse-alert-subtle"
                >
                  <span className="font-medium text-ink capitalize">
                    {req.type.replace('_', ' ')}
                  </span>
                  <button
                    type="button"
                    onClick={() => void resolveServiceRequest(req.id)}
                    className="btn-primary px-3 text-xs"
                  >
                    <Check className="w-4 h-4 shrink-0" />
                    Done
                  </button>
                </div>
              ))}

              {quickSheetOrders.length === 0 ? (
                <p className="text-sm text-muted py-3 text-center">
                  No active orders on Table {quickSheetTable.label}.
                </p>
              ) : (
                quickSheetOrders.map((ord) => (
                  <div
                    key={ord.id}
                    className="border border-hairline bg-cream rounded-[6px] p-4 space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-ink tabular-nums">
                        Order #{ord.orderNumber}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-[4px] font-medium ${
                          ord.status === 'ready'
                            ? 'bg-kiwi text-forest'
                            : 'bg-card border border-hairline text-ink'
                        }`}
                      >
                        {ord.status}
                      </span>
                    </div>
                    <div className="text-muted">
                      {ord.items.map((it) => `${it.qty}x ${it.nameEn}`).join(', ')}
                    </div>
                    {ord.status === 'ready' && (
                      <button
                        type="button"
                        onClick={() => void serveOrder(ord.id)}
                        className="btn-primary w-full font-semibold"
                      >
                        Serve now
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>

            <div
              className="px-4 pt-3 border-t border-hairline bg-card grid grid-cols-2 gap-2 shrink-0"
              style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
            >
              <button
                type="button"
                onClick={() => {
                  const tid = quickSheetTable.id;
                  setQuickSheetTableId(null);
                  navigate(`${baseTablesPath}/${tid}`);
                  setShowManualOrderModal(true);
                }}
                className="btn-secondary bg-cream"
              >
                <Plus className="w-4 h-4 shrink-0" />
                Take order
              </button>
              <button
                type="button"
                onClick={() => {
                  const tid = quickSheetTable.id;
                  setQuickSheetTableId(null);
                  navigate(`${baseTablesPath}/${tid}`);
                }}
                className="btn-primary"
              >
                <ReceiptText className="w-4 h-4 shrink-0" />
                {mode === 'pos' ? 'Open POS & Bill' : 'Details & Bill'}
              </button>
            </div>
          </div>
        )}
      </BottomSheetModal>
    </StaffShell>
  );
};
