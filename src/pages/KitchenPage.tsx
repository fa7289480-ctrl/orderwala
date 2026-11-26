import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'motion/react';
import {
  Ban,
  Check,
  Flame,
  Maximize2,
  Minimize2,
  Printer,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { StaffShell } from '../components/layout/StaffShell';
import { EASE_OUT } from '../components/shared/MotionPrimitives';
import { useAuth } from '../context/AuthContext';
import { resolveRestaurantFeatures } from '../lib/features';
import {
  advanceKitchenOrderStatus,
  subscribeAllRestaurants,
  subscribeCategories,
  subscribeMenuItems,
  subscribePlanById,
  subscribeRestaurantById,
  subscribeRestaurantOrders,
  timestampToMillis,
  toggleMenuItemAvailability,
} from '../services/firestoreService';
import { DEMO_RESTAURANT_ID } from '../services/seedService';
import type { Category, MenuItem, Order, Plan, Restaurant } from '../types/models';

function playKitchenBell() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(784, ctx.currentTime);
    osc.frequency.setValueAtTime(1046.5, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.46);
  } catch {
    // Ignore autoplay blocks
  }
}

export const KitchenPage: React.FC = () => {
  const { profile } = useAuth();
  const reduced = useReducedMotion();
  const [selectedRestId, setSelectedRestId] = useState<string>(
    profile?.restaurantId || DEMO_RESTAURANT_ID
  );
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);

  const [stationCatId, setStationCatId] = useState<string>('all');
  const [mobileCol, setMobileCol] = useState<'received' | 'preparing' | 'ready'>('received');
  const [muted, setMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [flashNew, setFlashNew] = useState(false);
  const [highlightedIds, setHighlightedIds] = useState<Record<string, boolean>>({});
  const [nowMs, setNowMs] = useState(Date.now());
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const knownReceivedIds = useRef<Set<string>>(new Set());
  const firstSnapshotLoaded = useRef(false);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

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
    const u2 = subscribeCategories(selectedRestId, setCategories);
    const u3 = subscribeMenuItems(selectedRestId, setMenuItems);
    const u4 = subscribeRestaurantOrders(selectedRestId, (list) => {
      setOrders(list);
      const received = list.filter((o) => o.status === 'received');
      if (firstSnapshotLoaded.current) {
        const newlyArrived = received.filter((o) => !knownReceivedIds.current.has(o.id));
        if (newlyArrived.length > 0) {
          if (!muted) playKitchenBell();
          setFlashNew(true);
          window.setTimeout(() => setFlashNew(false), 2000);
          setHighlightedIds((prev) => {
            const next = { ...prev };
            for (const o of newlyArrived) next[o.id] = true;
            return next;
          });
          window.setTimeout(() => {
            setHighlightedIds((prev) => {
              const next = { ...prev };
              for (const o of newlyArrived) delete next[o.id];
              return next;
            });
          }, 2000);
        }
      }
      firstSnapshotLoaded.current = true;
      knownReceivedIds.current = new Set(received.map((o) => o.id));
    });
    return () => {
      u1();
      u2();
      u3();
      u4();
    };
  }, [selectedRestId, muted]);

  useEffect(() => {
    if (!restaurant?.planId) return;
    return subscribePlanById(restaurant.planId, setPlan);
  }, [restaurant?.planId]);

  const features = useMemo(
    () => resolveRestaurantFeatures(plan, restaurant),
    [plan, restaurant]
  );

  const itemCategoryMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of menuItems) map.set(item.id, item.categoryId);
    return map;
  }, [menuItems]);

  const itemAvailableMap = useMemo(() => {
    const map = new Map<string, boolean>();
    for (const item of menuItems) map.set(item.id, item.available);
    return map;
  }, [menuItems]);

  const filterOrderByStation = (order: Order) => {
    if (stationCatId === 'all') return true;
    return order.items.some((it) => itemCategoryMap.get(it.menuItemId) === stationCatId);
  };

  const targetPrepMin = restaurant?.targetPrepTimeMin ?? 15;

  const columns: {
    key: 'received' | 'preparing' | 'ready';
    title: string;
    emptyText: string;
  }[] = [
    { key: 'received', title: 'New', emptyText: 'No incoming kitchen tickets.' },
    { key: 'preparing', title: 'Preparing', emptyText: 'Nothing on the stove right now.' },
    { key: 'ready', title: 'Ready', emptyText: 'No plated orders waiting for pickup.' },
  ];

  const recentCancelled = useMemo(
    () => orders.filter((o) => o.status === 'cancelled').slice(0, 4),
    [orders]
  );

  const outOfStockItems = useMemo(
    () => menuItems.filter((m) => !m.available),
    [menuItems]
  );

  const firstNotedOrderId = useMemo(
    () =>
      orders.find(
        (o) =>
          (o.status === 'received' || o.status === 'preparing' || o.status === 'ready') &&
          o.kitchenNote.trim().length > 0
      )?.id ?? null,
    [orders]
  );

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      // Ignore fullscreen denial
    }
  };

  const handleAdvance = async (orderId: string, next: 'preparing' | 'ready') => {
    setErrorMsg(null);
    setBusyOrderId(orderId);
    try {
      await advanceKitchenOrderStatus(orderId, next);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update ticket.');
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleToggleAvailability = async (menuItemId: string, available: boolean) => {
    setErrorMsg(null);
    try {
      await toggleMenuItemAvailability(menuItemId, available);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update dish availability.');
    }
  };

  return (
    <StaffShell
      pageTitle="Kitchen Display"
      pageSubtitle={`Target prep time: ${targetPrepMin} min · Tickets turn urgent after ${targetPrepMin} min`}
      restaurantName={restaurant?.name}
      logoUrl={restaurant?.logoUrl}
      hideChrome={isFullscreen}
    >
      {!features.hasKitchenDisplay && (plan || restaurant?.featureOverrides) ? (
        <div className="max-w-3xl mx-auto py-8">
          <div className="bg-card border border-hairline rounded-[6px] p-8 text-center space-y-3">
            <h2 className="font-display text-2xl font-semibold text-ink">
              Kitchen Display is Disabled
            </h2>
            <p className="text-sm text-muted">
              {restaurant?.name} is currently on the <strong>{plan?.name || 'current'}</strong> plan. Upgrade your plan or ask the platform Super Admin to enable the Kitchen Display System.
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Toolbar */}
          <div
            className={`bg-card border rounded-[6px] p-4 flex flex-wrap items-center justify-between gap-4 no-print transition-colors duration-300 ${
              flashNew ? 'border-sunshine bg-sunshine/15' : 'border-hairline'
            }`}
          >
            <div className="flex items-center gap-2">
              <Flame className="w-4 h-4 text-carrot shrink-0" aria-hidden="true" />
              <div className="text-xs font-medium text-muted tabular-nums">
                Live kitchen ticket stream · Target {targetPrepMin} min
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {profile?.role === 'super_admin' && restaurants.length > 0 && (
                <select
                  aria-label="Select branch"
                  value={selectedRestId}
                  onChange={(e) => setSelectedRestId(e.target.value)}
                  className="input-field w-auto text-xs font-medium"
                >
                  {restaurants.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              )}

              <select
                aria-label="Filter by station category"
                value={stationCatId}
                onChange={(e) => setStationCatId(e.target.value)}
                className="input-field w-auto text-xs font-medium"
              >
                <option value="all">All stations</option>
                {categories
                  .filter((c) => c.nameEn.toLowerCase() !== 'popular')
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nameEn}
                    </option>
                  ))}
              </select>

              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                className="btn-secondary text-xs"
              >
                {muted ? <VolumeX className="w-4 h-4 shrink-0" /> : <Volume2 className="w-4 h-4 shrink-0" />}
                {muted ? 'Muted' : 'Sound on'}
              </button>

              <button
                type="button"
                onClick={() => window.print()}
                className="btn-secondary text-xs"
              >
                <Printer className="w-4 h-4 shrink-0" />
                Print
              </button>

              <button
                type="button"
                onClick={() => void toggleFullscreen()}
                className="btn-secondary text-xs"
              >
                {isFullscreen ? (
                  <Minimize2 className="w-4 h-4 shrink-0" />
                ) : (
                  <Maximize2 className="w-4 h-4 shrink-0" />
                )}
                {isFullscreen ? 'Exit full screen' : 'Full screen'}
              </button>
            </div>
          </div>

          {errorMsg && (
            <div role="alert" className="border border-tomato bg-tomato/10 rounded-[6px] p-3 text-xs text-ink">
              {errorMsg}
            </div>
          )}

          {/* Out-of-stock quick restore strip */}
          {outOfStockItems.length > 0 && (
            <div className="bg-card border border-hairline rounded-[6px] p-4 flex flex-wrap items-center gap-2 no-print">
              <span className="text-xs font-semibold text-tomato">Out of stock:</span>
              {outOfStockItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => void handleToggleAvailability(item.id, true)}
                  className="btn-secondary bg-cream text-xs"
                >
                  {item.nameEn} · Restore
                </button>
              ))}
            </div>
          )}

          {/* Mobile Status Tabs with Count Badges (<lg) */}
          <div className="lg:hidden grid grid-cols-3 gap-2 no-print" role="tablist" aria-label="Kitchen ticket stages">
            {columns.map((col) => {
              const count = orders.filter((o) => o.status === col.key).filter(filterOrderByStation).length;
              const active = mobileCol === col.key;
              return (
                <button
                  key={col.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setMobileCol(col.key)}
                  className={
                    active
                      ? 'btn-primary text-xs font-semibold'
                      : 'btn-secondary text-xs font-semibold'
                  }
                >
                  <span>{col.title}</span>
                  <span
                    className={`px-2 py-0.5 rounded-[4px] text-xs tabular-nums ${
                      active ? 'bg-white/20 text-white' : 'bg-cream text-muted'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* 3-Column Live Board */}
          <LayoutGroup>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
              {columns.map((col) => {
                const colOrders = orders
                  .filter((o) => o.status === col.key)
                  .filter(filterOrderByStation)
                  .sort((a, b) => timestampToMillis(a.createdAt) - timestampToMillis(b.createdAt));

                return (
                  <section
                    key={col.key}
                    className={`space-y-3 ${col.key === mobileCol ? 'block' : 'hidden lg:block'}`}
                  >
                    <div className="flex items-center justify-between pb-2 border-b-2 border-hairline">
                      <h2 className="font-display text-lg font-semibold text-ink">
                        {col.title}
                      </h2>
                      <span className="text-xs font-medium text-muted tabular-nums">
                        {colOrders.length} {colOrders.length === 1 ? 'ticket' : 'tickets'}
                      </span>
                    </div>

                    {colOrders.length === 0 ? (
                      <div className="bg-card border border-hairline rounded-[6px] p-6 text-center text-xs text-muted">
                        {col.emptyText}
                      </div>
                    ) : (
                      <div className="space-y-4">
                        <AnimatePresence mode="popLayout">
                          {colOrders.map((order) => {
                            const ageMin = Math.max(
                              0,
                              Math.floor((nowMs - timestampToMillis(order.createdAt)) / 60000)
                            );
                            const isLate = col.key !== 'ready' && ageMin >= targetPrepMin;
                            const isOverTenMin = col.key !== 'ready' && (ageMin >= 10 || isLate);
                            const isNewlyArrived = Boolean(highlightedIds[order.id]);
                            const isHighlightedNote = order.id === firstNotedOrderId;

                            return (
                              <motion.article
                                key={order.id}
                                layout
                                initial={reduced ? false : { opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={reduced ? undefined : { opacity: 0, scale: 0.96 }}
                                transition={{ duration: reduced ? 0 : 0.22, ease: EASE_OUT }}
                                className={`border rounded-[6px] p-4 space-y-3 print-sheet transition-colors duration-300 ${
                                  isNewlyArrived
                                    ? 'bg-sunshine/25 border-sunshine'
                                    : isOverTenMin
                                    ? 'bg-card border-2 border-tomato pulse-late-border'
                                    : 'bg-card border-hairline'
                                }`}
                              >
                                <div className="flex items-baseline justify-between border-b border-dashed border-hairline pb-3">
                                  <div className="flex items-baseline gap-2">
                                    <span className="font-display font-semibold text-lg text-ink">
                                      {order.tableLabel}
                                    </span>
                                    <span className="text-xs text-muted tabular-nums">
                                      #{order.orderNumber}
                                    </span>
                                  </div>
                                  <span
                                    className={`text-sm font-semibold tabular-nums px-2.5 py-0.5 rounded-[4px] ${
                                      isLate
                                        ? 'bg-tomato text-white'
                                        : col.key === 'ready'
                                        ? 'bg-kiwi text-forest'
                                        : 'text-muted'
                                    }`}
                                  >
                                    {ageMin} min
                                  </span>
                                </div>

                                <ul className="space-y-3 text-sm">
                                  {order.items.map((item, idx) => {
                                    const stillAvailable =
                                      itemAvailableMap.get(item.menuItemId) ?? true;
                                    return (
                                      <li
                                        key={`${item.menuItemId}-${idx}`}
                                        className="flex items-start justify-between gap-2"
                                      >
                                        <div className="min-w-0">
                                          <div className="font-medium text-ink tabular-nums">
                                            {item.qty}x {item.nameEn}
                                            {item.variant ? ` (${item.variant})` : ''}
                                          </div>
                                          {item.addons && item.addons.length > 0 && (
                                            <div className="text-xs text-muted">
                                              + {item.addons.join(', ')}
                                            </div>
                                          )}
                                          {item.note && (
                                            <div className="text-xs italic text-muted">
                                              {item.note}
                                            </div>
                                          )}
                                        </div>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            void handleToggleAvailability(
                                              item.menuItemId,
                                              !stillAvailable
                                            )
                                          }
                                          title={stillAvailable ? 'Mark out of stock' : 'Mark available'}
                                          className={`min-h-[44px] min-w-[44px] px-3 py-1 border rounded-[6px] text-xs font-medium shrink-0 no-print btn-press ${
                                            stillAvailable
                                              ? 'border-hairline text-muted hover:border-tomato hover:text-tomato'
                                              : 'border-tomato bg-tomato text-white'
                                          }`}
                                        >
                                          {stillAvailable ? '86' : 'Out'}
                                        </button>
                                      </li>
                                    );
                                  })}
                                </ul>

                                {order.kitchenNote && (
                                  <div
                                    className={`ps-3 py-1 text-xs italic text-ink border-s-2 ${
                                      isHighlightedNote ? 'border-sunshine' : 'border-hairline'
                                    }`}
                                  >
                                    {order.kitchenNote}
                                  </div>
                                )}

                                <div className="pt-2 border-t border-dashed border-hairline no-print">
                                  {col.key === 'received' && (
                                    <button
                                      type="button"
                                      disabled={busyOrderId === order.id}
                                      onClick={() => void handleAdvance(order.id, 'preparing')}
                                      className="btn-primary w-full"
                                    >
                                      Start prep
                                    </button>
                                  )}
                                  {col.key === 'preparing' && (
                                    <button
                                      type="button"
                                      disabled={busyOrderId === order.id}
                                      onClick={() => void handleAdvance(order.id, 'ready')}
                                      className="btn-primary bg-kiwi border-kiwi text-forest font-semibold w-full"
                                    >
                                      <Check className="w-4 h-4 shrink-0" />
                                      Mark ready
                                    </button>
                                  )}
                                  {col.key === 'ready' && (
                                    <div className="text-center text-xs font-medium text-forest dark:text-kiwi py-3">
                                      Waiting for waiter pickup
                                    </div>
                                  )}
                                </div>
                              </motion.article>
                            );
                          })}
                        </AnimatePresence>
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          </LayoutGroup>

          {/* Recent Cancelled Orders */}
          {recentCancelled.length > 0 && (
            <section className="bg-card border border-hairline rounded-[6px] p-4 space-y-3 no-print">
              <h2 className="font-display text-sm font-semibold text-tomato flex items-center gap-2">
                <Ban className="w-4 h-4 shrink-0" />
                Recently Cancelled Orders
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {recentCancelled.map((o) => (
                  <div
                    key={o.id}
                    className="border border-tomato/40 bg-tomato/5 rounded-[6px] p-3 text-xs space-y-1"
                  >
                    <div className="font-semibold text-ink tabular-nums">
                      {o.tableLabel} · Order #{o.orderNumber}
                    </div>
                    <div className="text-muted">
                      Cancelled by: {o.cancelledBy || 'Owner'}
                    </div>
                    {o.cancelReason && <div className="italic text-ink">{o.cancelReason}</div>}
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </StaffShell>
  );
};
