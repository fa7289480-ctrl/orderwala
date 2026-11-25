import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { Eye, Pause, Play, Plus, Printer, Trash2, X } from 'lucide-react';
import { CreditLine } from '../components/credit-line';
import { StaffShell, type BreadcrumbItem } from '../components/layout/StaffShell';
import {
  BottomSheetModal,
  CountUpNumber,
  EASE_OUT,
  ToggleSwitch,
} from '../components/shared/MotionPrimitives';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useUnsavedChanges } from '../context/UnsavedChangesContext';
import { PLATFORM_NAME } from '../lib/mock';
import { formatRs } from '../lib/pricing';
import {
  autoPauseOverdueRestaurants,
  createRestaurantWithOwner,
  deleteRestaurant,
  markSubscriptionPaid,
  savePlan,
  subscribeAllRestaurants,
  subscribeAllUsers,
  subscribeAuditLogs,
  subscribeMenuItems,
  subscribePlans,
  subscribeRestaurantOrders,
  subscribeSubscriptions,
  timestampToMillis,
  toggleRestaurantStatus,
  updateRestaurantPlan,
  writeAuditLog,
} from '../services/firestoreService';
import type {
  AuditLog,
  MenuItem,
  Order,
  Plan,
  Restaurant,
  SubscriptionPayment,
  UserProfile,
} from '../types/models';

type SuperSection = 'restaurants' | 'restaurant-detail' | 'plans' | 'payments';

export const SuperAdminPage: React.FC = () => {
  const { profile } = useAuth();
  const { showToast } = useToast();
  const { setDirtyKey, confirmLeave } = useUnsavedChanges();
  const location = useLocation();
  const navigate = useNavigate();
  const { restaurantId } = useParams<{ restaurantId?: string }>();
  const reduced = useReducedMotion();

  const section: SuperSection = useMemo(() => {
    const p = location.pathname;
    if (p.startsWith('/super-admin/plans')) return 'plans';
    if (p.startsWith('/super-admin/payments')) return 'payments';
    if (p.startsWith('/super-admin/restaurants/') && restaurantId) return 'restaurant-detail';
    return 'restaurants';
  }, [location.pathname, restaurantId]);

  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [subscriptions, setSubscriptions] = useState<SubscriptionPayment[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Add Restaurant modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [newSlug, setNewSlug] = useState('');
  const [newCity, setNewCity] = useState('Lahore');
  const [newAddress, setNewAddress] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newHours, setNewHours] = useState('12:00 PM – 12:30 AM');
  const [newPlanId, setNewPlanId] = useState('plan_pro');
  const [ownerName, setOwnerName] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [ownerPass, setOwnerPass] = useState<string>('');
  const [busy, setBusy] = useState(false);

  // Branch detail & Impersonation preview
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [impersonatingRest, setImpersonatingRest] = useState<Restaurant | null>(null);
  const [impOrders, setImpOrders] = useState<Order[]>([]);
  const [impMenu, setImpMenu] = useState<MenuItem[]>([]);

  // Plan editor
  const [editingPlan, setEditingPlan] = useState<Plan | null>(null);
  const [planDirty, setPlanDirty] = useState(false);
  // Invoice print modal
  const [invoiceSub, setInvoiceSub] = useState<SubscriptionPayment | null>(null);

  useEffect(() => {
    const u1 = subscribeAllRestaurants(setRestaurants);
    const u2 = subscribePlans(setPlans);
    const u3 = subscribeSubscriptions(setSubscriptions);
    const u4 = subscribeAllUsers(setUsers);
    const u5 = subscribeAuditLogs(setAuditLogs);
    return () => {
      u1();
      u2();
      u3();
      u4();
      u5();
    };
  }, []);

  useEffect(() => {
    const targetRest =
      impersonatingRest ||
      (section === 'restaurant-detail' && restaurantId
        ? restaurants.find((r) => r.id === restaurantId) || null
        : null);
    if (!targetRest) return;
    const u1 = subscribeRestaurantOrders(targetRest.id, setImpOrders);
    const u2 = subscribeMenuItems(targetRest.id, setImpMenu);
    return () => {
      u1();
      u2();
    };
  }, [impersonatingRest, section, restaurantId, restaurants]);

  useEffect(() => {
    const dirtyAdd =
      showAddModal &&
      (newName.trim().length > 0 ||
        newAddress.trim().length > 0 ||
        ownerName.trim().length > 0 ||
        ownerEmail.trim().length > 0);
    setDirtyKey('super-add-rest', dirtyAdd);
  }, [showAddModal, newName, newAddress, ownerName, ownerEmail, setDirtyKey]);

  useEffect(() => {
    setDirtyKey('super-edit-plan', Boolean(editingPlan) && planDirty);
  }, [editingPlan, planDirty, setDirtyKey]);

  useEffect(() => {
    return () => {
      setDirtyKey('super-add-rest', false);
      setDirtyKey('super-edit-plan', false);
    };
  }, [setDirtyKey]);

  const flash = (msg: string) => {
    setNotice(msg);
    setErrorMsg(null);
    showToast(msg, 'success');
    window.setTimeout(() => setNotice(null), 4000);
  };

  const planMap = useMemo(() => {
    const m = new Map<string, Plan>();
    for (const p of plans) m.set(p.id, p);
    return m;
  }, [plans]);

  const ownerByUid = useMemo(() => {
    const m = new Map<string, UserProfile>();
    for (const u of users) m.set(u.uid, u);
    return m;
  }, [users]);

  const detailRest = useMemo(
    () => (restaurantId ? restaurants.find((r) => r.id === restaurantId) || null : null),
    [restaurants, restaurantId]
  );

  const activeOwnersCount = useMemo(
    () => users.filter((u) => u.role === 'owner' && u.active).length,
    [users]
  );

  const monthlySubRevenue = useMemo(
    () =>
      restaurants
        .filter((r) => r.status === 'active')
        .reduce((s, r) => s + (planMap.get(r.planId)?.priceMonthly || 0), 0),
    [restaurants, planMap]
  );

  const paidInvoicesTotal = useMemo(
    () => subscriptions.filter((s) => s.status === 'paid').reduce((sum, s) => sum + s.amount, 0),
    [subscriptions]
  );

  const handleAddRestaurant = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    try {
      await createRestaurantWithOwner({
        name: newName,
        slug: newSlug || newName,
        city: newCity,
        address: newAddress,
        phone: newPhone,
        openingHours: newHours,
        planId: newPlanId,
        ownerName,
        ownerEmail,
        ownerPassword: ownerPass,
        actor: profile,
      });
      setShowAddModal(false);
      setNewName('');
      setNewSlug('');
      setNewAddress('');
      setOwnerName('');
      setOwnerEmail('');
      setOwnerPass('');
      setDirtyKey('super-add-rest', false);
      flash('Restaurant and owner account created.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to create restaurant.');
    } finally {
      setBusy(false);
    }
  };

  const closeAddModalSafe = () => {
    confirmLeave(() => {
      setShowAddModal(false);
      setNewName('');
      setNewSlug('');
      setNewAddress('');
      setOwnerName('');
      setOwnerEmail('');
      setOwnerPass('');
    });
  };

  const handleStartImpersonate = async (rest: Restaurant) => {
    setImpersonatingRest(rest);
    await writeAuditLog({
      restaurantId: rest.id,
      action: 'super_admin_impersonate_view',
      target: rest.name,
      details: 'Opened read-only branch inspection view',
      actorName: profile?.name,
      actorRole: profile?.role,
    });
  };

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPlan) return;
    await savePlan(editingPlan);
    setPlanDirty(false);
    setDirtyKey('super-edit-plan', false);
    setEditingPlan(null);
    flash('Plan updated.');
  };

  const closePlanModalSafe = () => {
    confirmLeave(() => {
      setPlanDirty(false);
      setEditingPlan(null);
    });
  };

  const shellMeta: {
    pageTitle: string;
    pageSubtitle: string;
    breadcrumbs?: BreadcrumbItem[];
    backTo?: string;
    backLabel?: string;
  } = useMemo(() => {
    switch (section) {
      case 'restaurant-detail':
        return {
          pageTitle: detailRest?.name || 'Branch Details',
          pageSubtitle: detailRest ? `${detailRest.city} · ${detailRest.address}` : 'Restaurant management',
          breadcrumbs: [
            { label: 'Restaurants', to: '/super-admin/restaurants' },
            { label: detailRest?.name || 'Branch' },
          ],
          backTo: '/super-admin/restaurants',
          backLabel: 'Restaurants',
        };
      case 'plans':
        return {
          pageTitle: 'Subscription Plans',
          pageSubtitle: 'Configure SaaS pricing tiers, seat limits, and module access',
        };
      case 'payments':
        return {
          pageTitle: 'Payments & Activity',
          pageSubtitle: 'Subscription invoices, overdue checks, and platform audit trail',
        };
      default:
        return {
          pageTitle: 'Platform Super Admin',
          pageSubtitle: 'Multi-tenant management across Pakistani hospitality branches',
        };
    }
  }, [section, detailRest]);

  const headerActions =
    section === 'restaurants' ? (
      <button
        type="button"
        onClick={() => setShowAddModal(true)}
        className="btn-primary text-xs"
      >
        <Plus className="w-4 h-4 shrink-0" />
        Add restaurant
      </button>
    ) : undefined;

  return (
    <StaffShell
      pageTitle={shellMeta.pageTitle}
      pageSubtitle={shellMeta.pageSubtitle}
      breadcrumbs={shellMeta.breadcrumbs}
      backTo={shellMeta.backTo}
      backLabel={shellMeta.backLabel}
      headerActions={headerActions}
      footer={<CreditLine className="border-t border-hairline" />}
    >
      <div className="space-y-6">
        {notice && (
          <div role="status" className="bg-kiwi/25 border border-forest rounded-[6px] p-3 text-xs font-medium text-ink no-print">
            {notice}
          </div>
        )}
        {errorMsg && (
          <div role="alert" className="bg-tomato/10 border border-tomato rounded-[6px] p-3 text-xs font-medium text-ink no-print">
            {errorMsg}
          </div>
        )}

        {/* 1. RESTAURANTS */}
        {section === 'restaurants' && (
          <div className="space-y-6">
            <section className="grid grid-cols-2 lg:grid-cols-4 gap-4 items-stretch no-print">
              <div className="h-full bg-card border border-hairline rounded-[6px] p-4 flex flex-col justify-between">
                <div className="text-xs text-muted">Restaurants</div>
                <div className="font-display text-2xl font-semibold text-ink tabular-nums mt-1">
                  <CountUpNumber value={restaurants.length} />
                </div>
              </div>
              <div className="h-full bg-card border border-hairline rounded-[6px] p-4 flex flex-col justify-between">
                <div className="text-xs text-muted">Monthly subscription MRR</div>
                <div className="font-display text-2xl font-semibold text-carrot tabular-nums mt-1">
                  <CountUpNumber value={monthlySubRevenue} formatter={formatRs} />
                </div>
              </div>
              <div className="h-full bg-card border border-hairline rounded-[6px] p-4 flex flex-col justify-between">
                <div className="text-xs text-muted">Collected invoices</div>
                <div className="font-display text-2xl font-semibold text-ink tabular-nums mt-1">
                  <CountUpNumber value={paidInvoicesTotal} formatter={formatRs} />
                </div>
              </div>
              <div className="h-full bg-card border border-hairline rounded-[6px] p-4 flex flex-col justify-between">
                <div className="text-xs text-muted">Active owners</div>
                <div className="font-display text-2xl font-semibold text-ink tabular-nums mt-1">
                  <CountUpNumber value={activeOwnersCount || restaurants.length} />
                </div>
              </div>
            </section>

            {/* Mobile Cards (<md) */}
            <div className="md:hidden space-y-3">
              <AnimatePresence>
                {restaurants.map((rest, idx) => {
                  const p = planMap.get(rest.planId);
                  const owner = ownerByUid.get(rest.ownerUid);
                  return (
                    <motion.article
                      key={rest.id}
                      layout="position"
                      initial={reduced ? false : { opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={reduced ? undefined : { opacity: 0, scale: 0.97 }}
                      transition={{
                        duration: reduced ? 0 : 0.18,
                        delay: reduced ? 0 : Math.min(idx, 9) * 0.03,
                        ease: EASE_OUT,
                      }}
                      className="bg-card border border-hairline rounded-[6px] p-4 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2 border-b border-dashed border-hairline pb-3">
                        <div className="min-w-0">
                          <h3 className="font-display text-base font-semibold text-ink truncate">
                            {rest.name}
                          </h3>
                          <p className="text-xs text-muted truncate">
                            {rest.city} · /m/{rest.slug}/T01
                          </p>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-[4px] text-xs font-semibold shrink-0 ${
                            rest.status === 'active'
                              ? 'bg-kiwi text-forest'
                              : 'bg-tomato text-white'
                          }`}
                        >
                          {rest.status}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div>
                          <div className="text-muted">Owner</div>
                          <div className="font-medium text-ink truncate">
                            {owner?.name || 'Platform Seed Owner'}
                          </div>
                        </div>
                        <div className="text-end">
                          <div className="text-muted">Plan · Fee</div>
                          <div className="font-medium text-ink tabular-nums">
                            {p?.name || rest.planId} · {formatRs(p?.priceMonthly || 0)}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setDeleteConfirm(null);
                          navigate(`/super-admin/restaurants/${rest.id}`);
                        }}
                        className="btn-secondary bg-cream w-full text-xs font-semibold"
                      >
                        Manage branch
                      </button>
                    </motion.article>
                  );
                })}
              </AnimatePresence>
            </div>

            {/* Desktop Table (>=md) */}
            <section className="hidden md:block bg-card border border-hairline rounded-[6px] p-4 overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="border-b border-hairline text-xs text-muted">
                  <tr>
                    <th className="py-3 pe-4">Branch</th>
                    <th className="py-3 pe-4">City</th>
                    <th className="py-3 pe-4">Owner</th>
                    <th className="py-3 pe-4">Plan</th>
                    <th className="py-3 pe-4">Status</th>
                    <th className="py-3 pe-4 text-right">Monthly Fee</th>
                    <th className="py-3 text-right">Manage</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline">
                  <AnimatePresence>
                    {restaurants.map((rest) => {
                      const p = planMap.get(rest.planId);
                      const owner = ownerByUid.get(rest.ownerUid);
                      return (
                        <motion.tr
                          key={rest.id}
                          exit={reduced ? undefined : { opacity: 0 }}
                          transition={{ duration: reduced ? 0 : 0.18 }}
                          className="h-14"
                        >
                          <td className="py-3 pe-4">
                            <div className="font-medium text-ink">{rest.name}</div>
                            <div className="text-xs text-muted">/m/{rest.slug}/T01</div>
                          </td>
                          <td className="py-3 pe-4">{rest.city}</td>
                          <td className="py-3 pe-4 text-xs text-muted">
                            {owner?.name || 'Platform Seed Owner'}
                          </td>
                          <td className="py-3 pe-4 text-xs font-medium">
                            <span
                              className={
                                p?.name === 'Pro'
                                  ? 'bg-sunshine text-forest px-2 py-0.5 rounded-[4px] font-semibold'
                                  : 'text-ink'
                              }
                            >
                              {p?.name || rest.planId}
                            </span>
                          </td>
                          <td className="py-3 pe-4 text-xs">
                            <span className="inline-flex items-center gap-2">
                              <span
                                className={`w-2 h-2 rounded-full ${
                                  rest.status === 'active' ? 'bg-kiwi' : 'bg-tomato'
                                }`}
                              />
                              {rest.status}
                            </span>
                          </td>
                          <td className="py-3 pe-4 text-right tabular-nums">
                            {formatRs(p?.priceMonthly || 0)}
                          </td>
                          <td className="py-3 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteConfirm(null);
                                navigate(`/super-admin/restaurants/${rest.id}`);
                              }}
                              className="btn-secondary px-3 text-xs"
                            >
                              Manage
                            </button>
                          </td>
                        </motion.tr>
                      );
                    })}
                  </AnimatePresence>
                </tbody>
              </table>
            </section>
          </div>
        )}

        {/* 1b. INNER PAGE: RESTAURANT DETAIL */}
        {section === 'restaurant-detail' && (
          <div className="max-w-3xl space-y-6">
            {!detailRest ? (
              <div className="bg-card border border-hairline rounded-[6px] p-8 text-center space-y-3">
                <p className="text-sm text-muted">Restaurant branch not found.</p>
                <button
                  type="button"
                  onClick={() => navigate('/super-admin/restaurants')}
                  className="btn-primary"
                >
                  Back to Restaurants
                </button>
              </div>
            ) : (
              <>
                <section className="bg-card border border-hairline rounded-[6px] p-4 md:p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-dashed border-hairline pb-3">
                    <div>
                      <h2 className="font-display text-xl font-semibold text-ink">
                        {detailRest.name}
                      </h2>
                      <p className="text-xs text-muted">
                        /m/{detailRest.slug}/T01 · {detailRest.openingHours}
                      </p>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-[4px] text-xs font-semibold ${
                        detailRest.status === 'active'
                          ? 'bg-kiwi text-forest'
                          : 'bg-tomato text-white'
                      }`}
                    >
                      {detailRest.status}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-4 text-sm">
                    <div className="border border-hairline bg-cream rounded-[6px] p-3">
                      <div className="text-xs text-muted">Menu items</div>
                      <div className="font-display text-xl font-semibold tabular-nums mt-1">
                        <CountUpNumber value={impMenu.length} />
                      </div>
                    </div>
                    <div className="border border-hairline bg-cream rounded-[6px] p-3">
                      <div className="text-xs text-muted">Orders recorded</div>
                      <div className="font-display text-xl font-semibold tabular-nums mt-1">
                        <CountUpNumber value={impOrders.length} />
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="detail-plan" className="block text-xs font-medium text-muted">
                      Subscription Plan
                    </label>
                    <select
                      id="detail-plan"
                      value={detailRest.planId}
                      onChange={(e) =>
                        void updateRestaurantPlan(detailRest.id, e.target.value).then(() =>
                          flash('Plan updated.')
                        )
                      }
                      className="input-field"
                    >
                      {plans.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({formatRs(p.priceMonthly)}/mo)
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        void toggleRestaurantStatus(
                          detailRest,
                          detailRest.status === 'active' ? 'suspended' : 'active',
                          profile
                        ).then(() => flash('Restaurant status updated.'))
                      }
                      className={`btn-primary text-xs font-semibold ${
                        detailRest.status === 'active'
                          ? 'bg-tomato border-tomato'
                          : 'bg-forest border-forest'
                      }`}
                    >
                      {detailRest.status === 'active' ? (
                        <>
                          <Pause className="w-4 h-4 shrink-0" />
                          Suspend branch
                        </>
                      ) : (
                        <>
                          <Play className="w-4 h-4 shrink-0" />
                          Activate branch
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleStartImpersonate(detailRest)}
                      className="btn-secondary text-xs"
                    >
                      <Eye className="w-4 h-4 shrink-0" />
                      Log read-only inspection
                    </button>
                  </div>

                  <div className="pt-3 border-t border-dashed border-hairline">
                    {deleteConfirm === detailRest.id ? (
                      <div className="space-y-2">
                        <p className="text-xs text-tomato font-medium">
                          Confirm permanent deletion of {detailRest.name}?
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            void deleteRestaurant(detailRest.id).then(() => {
                              flash('Restaurant deleted.');
                              navigate('/super-admin/restaurants');
                            })
                          }
                          className="btn-primary bg-tomato border-tomato w-full text-xs font-semibold"
                        >
                          Yes, delete permanently
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setDeleteConfirm(detailRest.id)}
                        className="btn-ghost px-0 text-xs text-tomato hover:underline"
                      >
                        <Trash2 className="w-4 h-4 shrink-0" />
                        Delete restaurant
                      </button>
                    )}
                  </div>
                </section>

                <section className="bg-card border border-hairline rounded-[6px] p-4 md:p-6 space-y-3">
                  <h3 className="font-display text-base font-semibold text-ink">
                    Latest Branch Orders (Read-Only)
                  </h3>
                  {impOrders.length === 0 ? (
                    <p className="text-xs text-muted">No orders recorded yet.</p>
                  ) : (
                    <div className="divide-y divide-hairline text-xs">
                      {impOrders.slice(0, 8).map((o) => (
                        <div key={o.id} className="flex justify-between py-2 tabular-nums">
                          <span>
                            #{o.orderNumber} · {o.tableLabel} ({o.status})
                          </span>
                          <span className="font-medium text-end">{formatRs(o.total)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </>
            )}
          </div>
        )}

        {/* 2. PLANS */}
        {section === 'plans' && (
          <section className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
            {plans.map((p, idx) => (
              <motion.div
                key={p.id}
                initial={reduced ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: reduced ? 0 : 0.2,
                  delay: reduced ? 0 : idx * 0.04,
                  ease: EASE_OUT,
                }}
                className="h-full bg-card border border-hairline rounded-[6px] p-6 space-y-4 flex flex-col justify-between card-lift"
              >
                <div className="space-y-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <h2 className="font-display text-xl font-semibold text-ink">{p.name}</h2>
                    <span className="font-display text-2xl font-semibold text-carrot tabular-nums text-end">
                      {formatRs(p.priceMonthly)}/mo
                    </span>
                  </div>
                  <div className="text-xs text-muted tabular-nums">
                    Limits: {p.maxTables} tables · {p.maxStaff} staff ·{' '}
                    {p.maxOrdersPerMonth.toLocaleString()} orders/mo
                  </div>
                  <ul className="space-y-2 text-sm text-ink pt-3 border-t border-dashed border-hairline">
                    {p.features.map((f, i) => (
                      <li key={i}>· {f}</li>
                    ))}
                  </ul>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEditingPlan(p);
                    setPlanDirty(false);
                  }}
                  className="btn-secondary w-full sm:w-auto sm:self-end text-xs"
                >
                  Edit plan & limits
                </button>
              </motion.div>
            ))}
          </section>
        )}

        {/* 3. PAYMENTS & ACTIVITY */}
        {section === 'payments' && (
          <div className="space-y-6">
            <div className="flex justify-end no-print">
              <button
                type="button"
                onClick={() =>
                  void autoPauseOverdueRestaurants(subscriptions, restaurants, profile).then((cnt) =>
                    flash(
                      cnt > 0
                        ? `Suspended ${cnt} overdue restaurant(s).`
                        : 'No active restaurants with overdue invoices.'
                    )
                  )
                }
                className="btn-secondary w-full sm:w-auto border-tomato text-tomato hover:bg-tomato hover:text-white text-xs"
              >
                Auto-suspend overdue accounts
              </button>
            </div>

            {/* Mobile Cards (<md) */}
            <div className="md:hidden space-y-3">
              {subscriptions.map((sub) => (
                <article
                  key={sub.id}
                  className="bg-card border border-hairline rounded-[6px] p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2 border-b border-dashed border-hairline pb-2">
                    <div>
                      <div className="font-display font-semibold text-base text-ink">
                        {sub.restaurantName}
                      </div>
                      <div className="text-xs text-muted tabular-nums">
                        {sub.planName} · {sub.period} · Due {sub.dueDate}
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-[4px] text-xs font-medium shrink-0 ${
                        sub.status === 'paid'
                          ? 'bg-kiwi text-forest'
                          : sub.status === 'overdue'
                          ? 'bg-tomato text-white'
                          : 'border border-carrot text-ink'
                      }`}
                    >
                      {sub.status}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-lg font-semibold text-carrot tabular-nums">
                      {formatRs(sub.amount)}
                    </span>
                    <div className="flex items-center gap-2">
                      {sub.status !== 'paid' && (
                        <button
                          type="button"
                          onClick={() =>
                            void markSubscriptionPaid(sub).then(() => flash('Payment recorded.'))
                          }
                          className="btn-primary px-3 text-xs"
                        >
                          Mark paid
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setInvoiceSub(sub)}
                        className="btn-secondary bg-cream px-3 text-xs"
                      >
                        Invoice
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>

            {/* Desktop Table (>=md) */}
            <section className="hidden md:block bg-card border border-hairline rounded-[6px] p-4 overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="border-b border-hairline text-xs text-muted">
                  <tr>
                    <th className="py-3 pe-4">Restaurant</th>
                    <th className="py-3 pe-4">Plan</th>
                    <th className="py-3 pe-4">Period</th>
                    <th className="py-3 pe-4">Due Date</th>
                    <th className="py-3 pe-4">Status</th>
                    <th className="py-3 pe-4 text-right">Amount</th>
                    <th className="py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline">
                  {subscriptions.map((sub) => (
                    <tr key={sub.id} className="h-12">
                      <td className="py-3 pe-4 font-medium">{sub.restaurantName}</td>
                      <td className="py-3 pe-4 text-xs">{sub.planName}</td>
                      <td className="py-3 pe-4 text-xs tabular-nums">{sub.period}</td>
                      <td className="py-3 pe-4 text-xs tabular-nums">{sub.dueDate}</td>
                      <td className="py-3 pe-4 text-xs">
                        <span
                          className={`px-2 py-0.5 rounded-[4px] font-medium ${
                            sub.status === 'paid'
                              ? 'bg-kiwi text-forest'
                              : sub.status === 'overdue'
                              ? 'bg-tomato text-white'
                              : 'border border-carrot text-ink'
                          }`}
                        >
                          {sub.status}
                        </span>
                      </td>
                      <td className="py-3 pe-4 text-right tabular-nums font-medium">
                        {formatRs(sub.amount)}
                      </td>
                      <td className="py-3 text-right space-x-3 whitespace-nowrap">
                        {sub.status !== 'paid' && (
                          <button
                            type="button"
                            onClick={() =>
                              void markSubscriptionPaid(sub).then(() => flash('Payment recorded.'))
                            }
                            className="text-xs font-medium text-forest dark:text-kiwi underline underline-offset-4"
                          >
                            Mark paid
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setInvoiceSub(sub)}
                          className="text-xs text-muted hover:text-ink underline underline-offset-4"
                        >
                          Invoice
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            <section className="bg-card border border-hairline rounded-[6px] p-4 md:p-6 space-y-3">
              <h2 className="font-display text-lg font-semibold text-ink">Platform Activity Log</h2>
              {auditLogs.length === 0 ? (
                <p className="text-xs text-muted">No platform audit entries recorded yet.</p>
              ) : (
                <ul className="divide-y divide-hairline text-xs">
                  {auditLogs.map((log) => (
                    <li key={log.id} className="py-2 flex items-center justify-between gap-4">
                      <span>
                        <strong>{log.actorName}</strong> ({log.actorRole}) · {log.action} ·{' '}
                        <span className="text-muted">{log.target}</span> — {log.details}
                      </span>
                      <span className="text-muted tabular-nums shrink-0 text-end">
                        {new Date(timestampToMillis(log.createdAt)).toLocaleString()}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}
      </div>

      {/* Add Restaurant Modal */}
      <BottomSheetModal
        open={showAddModal}
        onClose={closeAddModalSafe}
        ariaLabel="Add Restaurant"
        maxWidthClass="sm:max-w-lg"
      >
        <form
          onSubmit={handleAddRestaurant}
          className="p-4 sm:p-6 space-y-4 overflow-y-auto flex-1"
          style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
        >
          <div className="flex items-center justify-between border-b border-dashed border-hairline pb-3">
            <h3 className="font-display text-lg font-semibold text-ink">Add Restaurant</h3>
            <button
              type="button"
              onClick={closeAddModalSafe}
              aria-label="Close modal"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center btn-press"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            <label className="space-y-1">
              <span className="block text-xs font-medium text-muted">Branch name</span>
              <input
                type="text"
                required
                placeholder="Branch name"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="input-field"
              />
            </label>
            <label className="space-y-1">
              <span className="block text-xs font-medium text-muted">Slug</span>
              <input
                type="text"
                placeholder="e.g. gulberg-2"
                value={newSlug}
                onChange={(e) => setNewSlug(e.target.value)}
                className="input-field"
              />
            </label>
            <label className="space-y-1">
              <span className="block text-xs font-medium text-muted">City</span>
              <input
                type="text"
                required
                placeholder="City"
                value={newCity}
                onChange={(e) => setNewCity(e.target.value)}
                className="input-field"
              />
            </label>
            <label className="space-y-1">
              <span className="block text-xs font-medium text-muted">Plan</span>
              <select
                value={newPlanId}
                onChange={(e) => setNewPlanId(e.target.value)}
                className="input-field"
              >
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({formatRs(p.priceMonthly)}/mo)
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 sm:col-span-2">
              <span className="block text-xs font-medium text-muted">Street address</span>
              <input
                type="text"
                required
                placeholder="Street address"
                value={newAddress}
                onChange={(e) => setNewAddress(e.target.value)}
                className="input-field"
              />
            </label>
            <label className="space-y-1">
              <span className="block text-xs font-medium text-muted">Phone</span>
              <input
                type="tel"
                placeholder="Phone"
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
                className="input-field"
              />
            </label>
            <label className="space-y-1">
              <span className="block text-xs font-medium text-muted">Opening hours</span>
              <input
                type="text"
                required
                placeholder="Opening hours"
                value={newHours}
                onChange={(e) => setNewHours(e.target.value)}
                className="input-field"
              />
            </label>
          </div>

          <div className="pt-3 border-t border-dashed border-hairline space-y-3">
            <div className="text-xs font-semibold text-ink">Owner Account</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <label className="space-y-1">
                <span className="block text-xs font-medium text-muted">Owner name</span>
                <input
                  type="text"
                  required
                  placeholder="Owner name"
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  className="input-field"
                />
              </label>
              <label className="space-y-1">
                <span className="block text-xs font-medium text-muted">Owner email</span>
                <input
                  type="email"
                  required
                  placeholder="Owner email"
                  value={ownerEmail}
                  onChange={(e) => setOwnerEmail(e.target.value)}
                  className="input-field"
                />
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="block text-xs font-medium text-muted">Initial password</span>
                <input
                  type="password"
                  required
                  minLength={6}
                  placeholder="Initial password"
                  value={ownerPass}
                  onChange={(e) => setOwnerPass(e.target.value)}
                  className="input-field"
                />
              </label>
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button type="submit" disabled={busy} className="btn-primary w-full sm:w-auto">
              {busy ? 'Creating...' : 'Create restaurant & owner'}
            </button>
          </div>
        </form>
      </BottomSheetModal>

      {/* Read-only Impersonation Drawer */}
      <BottomSheetModal
        open={Boolean(impersonatingRest)}
        onClose={() => setImpersonatingRest(null)}
        ariaLabel="Read-only inspection"
        maxWidthClass="sm:max-w-2xl"
      >
        {impersonatingRest && (
          <div
            className="p-4 sm:p-6 space-y-4 overflow-y-auto flex-1"
            style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
          >
            <div className="flex items-center justify-between border-b border-dashed border-hairline pb-3">
              <div>
                <div className="text-xs font-semibold text-carrot">
                  READ-ONLY IMPERSONATION (LOGGED)
                </div>
                <h3 className="font-display text-lg font-semibold text-ink">
                  {impersonatingRest.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setImpersonatingRest(null)}
                aria-label="Close"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center btn-press"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div className="border border-hairline bg-cream rounded-[6px] p-3">
                <div className="text-xs text-muted">Menu items</div>
                <div className="font-display text-xl font-semibold tabular-nums mt-1">
                  {impMenu.length}
                </div>
              </div>
              <div className="border border-hairline bg-cream rounded-[6px] p-3">
                <div className="text-xs text-muted">Orders recorded</div>
                <div className="font-display text-xl font-semibold tabular-nums mt-1">
                  {impOrders.length}
                </div>
              </div>
            </div>
            <div className="text-xs space-y-2">
              <div className="font-semibold text-ink">Latest Orders (Read-Only)</div>
              {impOrders.slice(0, 6).map((o) => (
                <div
                  key={o.id}
                  className="flex justify-between py-2 border-b border-dotted border-hairline tabular-nums"
                >
                  <span>
                    #{o.orderNumber} · {o.tableLabel} ({o.status})
                  </span>
                  <span className="text-end">{formatRs(o.total)}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </BottomSheetModal>

      {/* Edit Plan Modal */}
      <BottomSheetModal
        open={Boolean(editingPlan)}
        onClose={closePlanModalSafe}
        ariaLabel="Edit plan"
        maxWidthClass="sm:max-w-md"
      >
        {editingPlan && (
          <form
            onSubmit={handleSavePlan}
            className="p-4 sm:p-6 space-y-4 overflow-y-auto flex-1"
            style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
          >
            <div className="flex items-center justify-between border-b border-dashed border-hairline pb-3">
              <h3 className="font-display text-lg font-semibold text-ink">
                Edit {editingPlan.name} Plan
              </h3>
              <button
                type="button"
                onClick={closePlanModalSafe}
                aria-label="Close"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center btn-press"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <label className="block text-xs space-y-1">
              <span className="block text-xs font-medium text-muted">Monthly price (Rs)</span>
              <input
                type="number"
                inputMode="numeric"
                value={editingPlan.priceMonthly}
                onChange={(e) => {
                  setEditingPlan({ ...editingPlan, priceMonthly: Number(e.target.value) });
                  setPlanDirty(true);
                }}
                className="input-field tabular-nums"
              />
            </label>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="block text-xs font-medium text-muted">Max tables</span>
                <input
                  type="number"
                  inputMode="numeric"
                  value={editingPlan.maxTables}
                  onChange={(e) => {
                    setEditingPlan({ ...editingPlan, maxTables: Number(e.target.value) });
                    setPlanDirty(true);
                  }}
                  className="input-field tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="block text-xs font-medium text-muted">Max staff</span>
                <input
                  type="number"
                  inputMode="numeric"
                  value={editingPlan.maxStaff}
                  onChange={(e) => {
                    setEditingPlan({ ...editingPlan, maxStaff: Number(e.target.value) });
                    setPlanDirty(true);
                  }}
                  className="input-field tabular-nums"
                />
              </label>
            </div>
            <div className="space-y-1 pt-1">
              <ToggleSwitch
                checked={editingPlan.hasKitchenDisplay}
                onChange={(next) => {
                  setEditingPlan({ ...editingPlan, hasKitchenDisplay: next });
                  setPlanDirty(true);
                }}
                label="Include Kitchen Display (KDS)"
              />
              <ToggleSwitch
                checked={editingPlan.hasWaiterDashboard}
                onChange={(next) => {
                  setEditingPlan({ ...editingPlan, hasWaiterDashboard: next });
                  setPlanDirty(true);
                }}
                label="Include Waiter Station"
              />
            </div>
            <div className="flex justify-end pt-2">
              <button type="submit" className="btn-primary w-full sm:w-auto">
                Save plan
              </button>
            </div>
          </form>
        )}
      </BottomSheetModal>

      {/* Printable Subscription Invoice Modal */}
      <BottomSheetModal
        open={Boolean(invoiceSub)}
        onClose={() => setInvoiceSub(null)}
        ariaLabel="SaaS Invoice"
        maxWidthClass="sm:max-w-md"
        isPrintSheet
      >
        {invoiceSub && (
          <div
            className="p-4 sm:p-6 space-y-4 print-sheet"
            style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
          >
            <div className="flex items-center justify-between border-b border-dashed border-hairline pb-3">
              <div>
                <h3 className="font-display text-lg font-semibold text-ink">
                  {PLATFORM_NAME} SaaS Invoice
                </h3>
                <p className="text-xs text-muted tabular-nums">Period: {invoiceSub.period}</p>
              </div>
              <button
                type="button"
                onClick={() => setInvoiceSub(null)}
                aria-label="Close"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center no-print btn-press"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-muted">Branch</span>
                <span className="font-medium text-end">{invoiceSub.restaurantName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Plan</span>
                <span className="text-end">{invoiceSub.planName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Due date</span>
                <span className="tabular-nums text-end">{invoiceSub.dueDate}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Status</span>
                <span className="uppercase font-semibold text-end">{invoiceSub.status}</span>
              </div>
              <div className="pt-3 receipt-dashed flex justify-between font-display font-semibold">
                <span>Total Amount</span>
                <span className="text-carrot tabular-nums text-end">
                  {formatRs(invoiceSub.amount)}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="btn-primary w-full no-print"
            >
              <Printer className="w-4 h-4 shrink-0" />
              Print / Save PDF
            </button>
          </div>
        )}
      </BottomSheetModal>
    </StaffShell>
  );
};
