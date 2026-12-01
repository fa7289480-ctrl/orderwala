import React, { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  Building2,
  CheckCircle2,
  CreditCard,
  Pause,
  Pencil,
  Play,
  Plus,
  Search,
  Sliders,
  Trash2,
  X,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { StaffShell, type BreadcrumbItem } from '../components/layout/StaffShell';
import {
  BottomSheetModal,
  CountUpNumber,
  EASE_OUT,
  ToggleSwitch,
} from '../components/shared/MotionPrimitives';
import { ContentSkeleton } from '../components/shared/PageSkeleton';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatRs } from '../lib/pricing';
import {
  createRestaurantWithOwner,
  deleteRestaurant,
  markSubscriptionPaid,
  renewRestaurantSubscription,
  savePlan,
  subscribeAllRestaurants,
  subscribePlans,
  subscribeSubscriptions,
  toggleRestaurantStatus,
  updateRestaurantPlan,
} from '../services/firestoreService';
import type {
  BillingCycle,
  Plan,
  Restaurant,
  SubscriptionPayment,
} from '../types/models';

type SuperSection = 'restaurants' | 'plans' | 'payments' | 'restaurant-detail';

const emptyPlanDraft = (): Plan => ({
  id: '',
  name: '',
  priceMonthly: 4999,
  priceYearly: 49990,
  gracePeriodDays: 7,
  features: [],
  maxTables: 12,
  maxStaff: 5,
  maxOrdersPerMonth: 1000,
  hasKitchenDisplay: true,
  hasWaiterDashboard: true,
  hasReports: true,
  hasInventory: false,
  hasDelivery: false,
  hasReservations: false,
  hasLoyalty: false,
  showAds: true,
});

export const SuperAdminPage: React.FC = () => {
  const { profile } = useAuth();
  const { showToast } = useToast();
  const location = useLocation();
  const navigate = useNavigate();
  const { restaurantId } = useParams<{ restaurantId?: string }>();
  const reduced = useReducedMotion();

  const section: SuperSection = useMemo(() => {
    const p = location.pathname;
    if (p.startsWith('/super-admin/restaurants/') && restaurantId) return 'restaurant-detail';
    if (p.startsWith('/super-admin/restaurants')) return 'restaurants';
    if (p.startsWith('/super-admin/plans')) return 'plans';
    if (p.startsWith('/super-admin/payments')) return 'payments';
    return 'restaurants';
  }, [location.pathname, restaurantId]);

  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [subs, setSubs] = useState<SubscriptionPayment[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'paused' | 'suspended'>('all');

  const [showCreateRest, setShowCreateRest] = useState(false);
  const [createBusy, setCreateBusy] = useState(false);
  const [restForm, setRestForm] = useState({
    name: '',
    slug: '',
    city: '',
    address: '',
    phone: '',
    openingHours: '11:00 – 23:00',
    planId: '',
    ownerName: '',
    ownerEmail: '',
    ownerPassword: '',
    billingCycle: 'monthly' as BillingCycle,
  });

  const [editingPlan, setEditingPlan] = useState<Plan | null>(null);
  const [planDraft, setPlanDraft] = useState<Plan>(emptyPlanDraft());
  const [planBusy, setPlanBusy] = useState(false);
  const [showNewPlan, setShowNewPlan] = useState(false);

  const [payingSub, setPayingSub] = useState<SubscriptionPayment | null>(null);
  const [payNote, setPayNote] = useState('');
  const [payBusy, setPayBusy] = useState(false);

  useEffect(() => {
    setShowCreateRest(false);
    setEditingPlan(null);
    setShowNewPlan(false);
    setPayingSub(null);
    setPayNote('');
    setPlanDraft(emptyPlanDraft());
  }, [location.pathname]);

  useEffect(() => {
    const unsubs = [
      subscribeAllRestaurants((list) => {
        setRestaurants(list);
        setLoading(false);
      }),
      subscribePlans(setPlans),
      subscribeSubscriptions(setSubs),
    ];
    return () => unsubs.forEach((u) => u());
  }, []);

  useEffect(() => {
    if (plans.length > 0 && !restForm.planId) {
      setRestForm((f) => ({ ...f, planId: plans[0].id }));
    }
  }, [plans, restForm.planId]);

  const filteredRestaurants = useMemo(() => {
    let list = restaurants;
    if (statusFilter !== 'all') {
      list = list.filter((r) => r.status === statusFilter);
    }
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(
        (r) =>
          r.name.toLowerCase().includes(q) ||
          r.slug.toLowerCase().includes(q) ||
          r.city.toLowerCase().includes(q)
      );
    }
    return list;
  }, [restaurants, search, statusFilter]);

  const selectedRestaurant = useMemo(
    () => restaurants.find((r) => r.id === restaurantId) || null,
    [restaurants, restaurantId]
  );

  const planMap = useMemo(() => {
    const m = new Map<string, Plan>();
    plans.forEach((p) => m.set(p.id, p));
    return m;
  }, [plans]);

  const pageTitle =
    section === 'plans'
      ? 'Plans'
      : section === 'payments'
        ? 'Payments'
        : section === 'restaurant-detail' && selectedRestaurant
          ? selectedRestaurant.name
          : 'Restaurants';

  const breadcrumbs: BreadcrumbItem[] = useMemo(() => {
    if (section === 'restaurant-detail' && selectedRestaurant) {
      return [
        { label: 'Restaurants', to: '/super-admin/restaurants' },
        { label: selectedRestaurant.name },
      ];
    }
    return [];
  }, [section, selectedRestaurant]);

  const handleCreateRestaurant = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateBusy(true);
    try {
      await createRestaurantWithOwner({
        ...restForm,
        actor: profile,
      });
      showToast('Restaurant created successfully', 'success');
      setShowCreateRest(false);
      setRestForm({
        name: '',
        slug: '',
        city: '',
        address: '',
        phone: '',
        openingHours: '11:00 – 23:00',
        planId: plans[0]?.id || '',
        ownerName: '',
        ownerEmail: '',
        ownerPassword: '',
        billingCycle: 'monthly',
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create restaurant', 'error');
    } finally {
      setCreateBusy(false);
    }
  };

  const handleToggleStatus = async (
    rest: Restaurant,
    next: 'active' | 'paused' | 'suspended'
  ) => {
    try {
      await toggleRestaurantStatus(rest, next, profile);
      showToast(`Restaurant ${next}`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Status update failed', 'error');
    }
  };

  const handleDeleteRestaurant = async (rest: Restaurant) => {
    if (!window.confirm(`Permanently delete "${rest.name}"? This cannot be undone.`)) return;
    try {
      await deleteRestaurant(rest.id);
      showToast('Restaurant deleted', 'success');
      if (restaurantId === rest.id) navigate('/super-admin/restaurants');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Delete failed', 'error');
    }
  };

  const openPlanEditor = (plan?: Plan) => {
    if (plan) {
      setEditingPlan(plan);
      setPlanDraft({ ...plan });
      setShowNewPlan(false);
    } else {
      setEditingPlan(null);
      setPlanDraft(emptyPlanDraft());
      setShowNewPlan(true);
    }
  };

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!planDraft.name.trim()) {
      showToast('Plan name is required', 'error');
      return;
    }
    setPlanBusy(true);
    try {
      await savePlan({
        ...planDraft,
        id: planDraft.id || `plan_${Date.now().toString(36)}`,
        features: [
          planDraft.hasKitchenDisplay && 'Kitchen Display',
          planDraft.hasWaiterDashboard && 'Waiter Dashboard',
          planDraft.hasReports && 'Reports',
          planDraft.hasInventory && 'Inventory',
          planDraft.hasDelivery && 'Delivery',
          planDraft.hasReservations && 'Reservations',
          planDraft.hasLoyalty && 'Loyalty',
          planDraft.showAds && 'Ads',
        ].filter(Boolean) as string[],
      });
      showToast(editingPlan ? 'Plan updated' : 'Plan created', 'success');
      setEditingPlan(null);
      setShowNewPlan(false);
      setPlanDraft(emptyPlanDraft());
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Save plan failed', 'error');
    } finally {
      setPlanBusy(false);
    }
  };

  const handleMarkPaid = async () => {
    if (!payingSub) return;
    setPayBusy(true);
    try {
      await markSubscriptionPaid(payingSub, profile);
      showToast('Payment marked as paid', 'success');
      setPayingSub(null);
      setPayNote('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Mark paid failed', 'error');
    } finally {
      setPayBusy(false);
    }
  };

  const handleRenew = async (rest: Restaurant) => {
    const plan = planMap.get(rest.planId);
    if (!plan) {
      showToast('Plan not found', 'error');
      return;
    }
    try {
      if (!profile) {
        showToast('Not authenticated', 'error');
        return;
      }
      await renewRestaurantSubscription({
        restaurant: rest,
        plan,
        billingCycle: rest.billingCycle || 'monthly',
        paymentMethod: 'manual',
        referenceNote: payNote.trim() || 'Manual renewal',
        actor: profile,
      });
      showToast('Subscription renewed', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Renew failed', 'error');
    }
  };

  const handleChangePlan = async (rest: Restaurant, planId: string) => {
    try {
      await updateRestaurantPlan(rest.id, planId);
      showToast('Plan updated', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Plan change failed', 'error');
    }
  };

  const kpiCards = [
    { label: 'Restaurants', value: restaurants.length, icon: Building2 },
    { label: 'Active', value: restaurants.filter((r) => r.status === 'active').length, icon: CheckCircle2 },
    { label: 'Plans', value: plans.length, icon: Sliders },
    { label: 'Due / Overdue', value: subs.filter((s) => s.status === 'due' || s.status === 'overdue').length, icon: CreditCard },
  ];

  return (
    <StaffShell
      pageTitle={pageTitle}
      pageSubtitle={
        section === 'restaurants'
          ? 'Platform multi-tenant console'
          : section === 'plans'
            ? 'Subscription tiers & limits'
            : section === 'payments'
              ? 'Billing & payment verification'
              : undefined
      }
      breadcrumbs={breadcrumbs}
      backTo={section === 'restaurant-detail' ? '/super-admin/restaurants' : undefined}
      backLabel={section === 'restaurant-detail' ? 'All restaurants' : undefined}
      headerActions={
        section === 'restaurants' ? (
          <button
            type="button"
            onClick={() => setShowCreateRest(true)}
            className="inline-flex items-center gap-2 min-h-[40px] px-3 py-2 rounded-[6px] bg-forest text-white text-sm font-medium hover:bg-forest/90 active:scale-[0.98] transition-transform"
          >
            <Plus className="w-4 h-4" aria-hidden />
            <span className="hidden sm:inline">New restaurant</span>
          </button>
        ) : section === 'plans' ? (
          <button
            type="button"
            onClick={() => openPlanEditor()}
            className="inline-flex items-center gap-2 min-h-[40px] px-3 py-2 rounded-[6px] bg-forest text-white text-sm font-medium hover:bg-forest/90 active:scale-[0.98] transition-transform"
          >
            <Plus className="w-4 h-4" aria-hidden />
            <span className="hidden sm:inline">New plan</span>
          </button>
        ) : null
      }
    >
      <div className="container-staff py-4 sm:py-6 space-y-6">
        {(section === 'restaurants' || section === 'payments') && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {kpiCards.map((kpi, i) => (
              <motion.div
                key={kpi.label}
                initial={reduced ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={reduced ? { duration: 0 } : { duration: 0.28, delay: i * 0.04, ease: EASE_OUT }}
                className="bg-card border border-hairline rounded-[6px] p-4"
              >
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-xs font-medium text-muted uppercase tracking-wide">{kpi.label}</span>
                  <kpi.icon className="w-4 h-4 text-muted" aria-hidden />
                </div>
                <div className="text-2xl font-display font-semibold text-ink tabular-nums">
                  <CountUpNumber value={kpi.value} />
                </div>
              </motion.div>
            ))}
          </div>
        )}

        {loading ? (
          <ContentSkeleton />
        ) : (
          <AnimatePresence mode="wait">
            {section === 'restaurants' && (
              <motion.div
                key="restaurants"
                initial={reduced ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduced ? undefined : { opacity: 0, y: -6 }}
                transition={{ duration: reduced ? 0 : 0.22, ease: EASE_OUT }}
                className="space-y-4"
              >
                <div className="flex flex-col sm:flex-row gap-3">
                  <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted pointer-events-none" />
                    <input
                      type="search"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search name, slug, city…"
                      className="w-full min-h-[44px] pl-10 pr-3 rounded-[6px] border border-hairline bg-card text-ink text-sm focus:outline-none focus:ring-2 focus:ring-forest/40"
                    />
                  </div>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
                    className="min-h-[44px] px-3 rounded-[6px] border border-hairline bg-card text-ink text-sm"
                  >
                    <option value="all">All statuses</option>
                    <option value="active">Active</option>
                    <option value="paused">Paused</option>
                    <option value="suspended">Suspended</option>
                  </select>
                </div>

                {filteredRestaurants.length === 0 ? (
                  <div className="bg-card border border-hairline rounded-[6px] p-8 text-center">
                    <Building2 className="w-10 h-10 text-muted mx-auto mb-3" />
                    <p className="text-muted text-sm">No restaurants match your filters.</p>
                  </div>
                ) : (
                  <div className="grid gap-3 sm:gap-4">
                    {filteredRestaurants.map((rest, idx) => {
                      const plan = planMap.get(rest.planId);
                      return (
                        <motion.article
                          key={rest.id}
                          initial={reduced ? false : { opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={reduced ? { duration: 0 } : { duration: 0.24, delay: Math.min(idx * 0.03, 0.2), ease: EASE_OUT }}
                          className="bg-card border border-hairline rounded-[6px] p-4 sm:p-5 hover:border-forest/30 transition-colors"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                            <div className="min-w-0 flex-1">
                              <button
                                type="button"
                                onClick={() => navigate(`/super-admin/restaurants/${rest.id}`)}
                                className="text-left group"
                              >
                                <h3 className="font-display text-lg font-semibold text-ink group-hover:text-forest transition-colors truncate">
                                  {rest.name}
                                </h3>
                                <p className="text-sm text-muted mt-0.5">
                                  /{rest.slug} · {rest.city}
                                </p>
                              </button>
                              <div className="flex flex-wrap gap-2 mt-2">
                                <StatusBadge status={rest.status} />
                                <span className="inline-flex items-center px-2 py-0.5 rounded text-xs bg-cream border border-hairline text-muted">
                                  {plan?.name || rest.planId}
                                </span>
                                {rest.subscriptionStatus && (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded text-xs bg-cream border border-hairline text-muted">
                                    {rest.subscriptionStatus}
                                  </span>
                                )}
                              </div>
                            </div>
                            <div className="flex flex-wrap gap-2 shrink-0">
                              {rest.status === 'active' ? (
                                <IconBtn label="Pause" onClick={() => handleToggleStatus(rest, 'paused')}>
                                  <Pause className="w-4 h-4" />
                                </IconBtn>
                              ) : (
                                <IconBtn label="Resume" onClick={() => handleToggleStatus(rest, 'active')}>
                                  <Play className="w-4 h-4" />
                                </IconBtn>
                              )}
                              <IconBtn label="Delete" danger onClick={() => handleDeleteRestaurant(rest)}>
                                <Trash2 className="w-4 h-4" />
                              </IconBtn>
                            </div>
                          </div>
                        </motion.article>
                      );
                    })}
                  </div>
                )}
              </motion.div>
            )}

            {section === 'restaurant-detail' && selectedRestaurant && (
              <motion.div
                key="detail"
                initial={reduced ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduced ? undefined : { opacity: 0 }}
                transition={{ duration: reduced ? 0 : 0.22, ease: EASE_OUT }}
                className="space-y-4"
              >
                <div className="bg-card border border-hairline rounded-[6px] p-4 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={selectedRestaurant.status} />
                    <span className="text-sm text-muted">
                      Plan:{' '}
                      <strong className="text-ink">
                        {planMap.get(selectedRestaurant.planId)?.name || selectedRestaurant.planId}
                      </strong>
                    </span>
                  </div>
                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                    <DetailRow label="Slug" value={selectedRestaurant.slug} />
                    <DetailRow label="City" value={selectedRestaurant.city} />
                    <DetailRow label="Address" value={selectedRestaurant.address} />
                    <DetailRow label="Phone" value={selectedRestaurant.phone || '—'} />
                    <DetailRow label="Opening hours" value={selectedRestaurant.openingHours} />
                    <DetailRow
                      label="Tax / Service"
                      value={`${selectedRestaurant.taxRate}% / ${selectedRestaurant.serviceChargePercent}%`}
                    />
                  </dl>
                  <div className="flex flex-wrap gap-2 pt-2 border-t border-hairline">
                    <label className="text-sm text-muted flex items-center gap-2">
                      Change plan
                      <select
                        value={selectedRestaurant.planId}
                        onChange={(e) => handleChangePlan(selectedRestaurant, e.target.value)}
                        className="min-h-[40px] px-2 rounded-[6px] border border-hairline bg-cream text-ink text-sm"
                      >
                        {plans.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({formatRs(p.priceMonthly)}/mo)
                          </option>
                        ))}
                      </select>
                    </label>
                    <button
                      type="button"
                      onClick={() => handleRenew(selectedRestaurant)}
                      className="min-h-[40px] px-3 rounded-[6px] bg-forest text-white text-sm font-medium"
                    >
                      Renew subscription
                    </button>
                  </div>
                </div>
              </motion.div>
            )}

            {section === 'plans' && (
              <motion.div
                key="plans"
                initial={reduced ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduced ? undefined : { opacity: 0 }}
                transition={{ duration: reduced ? 0 : 0.22, ease: EASE_OUT }}
                className="space-y-4"
              >
                {plans.length === 0 ? (
                  <div className="bg-card border border-hairline rounded-[6px] p-8 text-center">
                    <Sliders className="w-10 h-10 text-muted mx-auto mb-3" />
                    <p className="text-muted text-sm mb-4">No plans yet. Create your first tier.</p>
                    <button
                      type="button"
                      onClick={() => openPlanEditor()}
                      className="inline-flex items-center gap-2 min-h-[40px] px-4 rounded-[6px] bg-forest text-white text-sm"
                    >
                      <Plus className="w-4 h-4" /> Create plan
                    </button>
                  </div>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {plans.map((plan, idx) => (
                      <motion.article
                        key={plan.id}
                        initial={reduced ? false : { opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={reduced ? { duration: 0 } : { duration: 0.24, delay: idx * 0.04, ease: EASE_OUT }}
                        className="bg-card border border-hairline rounded-[6px] p-5 flex flex-col"
                      >
                        <div className="flex items-start justify-between gap-2 mb-3">
                          <div>
                            <h3 className="font-display text-lg font-semibold text-ink">{plan.name}</h3>
                            <p className="text-carrot font-semibold tabular-nums mt-1">
                              {formatRs(plan.priceMonthly)}
                              <span className="text-muted font-normal text-sm">/mo</span>
                            </p>
                          </div>
                          <IconBtn label="Edit plan" onClick={() => openPlanEditor(plan)}>
                            <Pencil className="w-4 h-4" />
                          </IconBtn>
                        </div>
                        <ul className="text-sm text-muted space-y-1 flex-1">
                          <li>Max tables: {plan.maxTables}</li>
                          <li>Max staff: {plan.maxStaff}</li>
                          <li>Orders/mo: {plan.maxOrdersPerMonth}</li>
                          <li>Grace: {plan.gracePeriodDays ?? 7} days</li>
                        </ul>
                        <div className="flex flex-wrap gap-1.5 mt-3 pt-3 border-t border-hairline">
                          {plan.hasKitchenDisplay && <FeatureChip label="Kitchen" />}
                          {plan.hasWaiterDashboard && <FeatureChip label="Waiter" />}
                          {plan.hasReports && <FeatureChip label="Reports" />}
                          {plan.hasInventory && <FeatureChip label="Inventory" />}
                          {plan.hasDelivery && <FeatureChip label="Delivery" />}
                          {plan.hasReservations && <FeatureChip label="Reservations" />}
                          {plan.hasLoyalty && <FeatureChip label="Loyalty" />}
                          {plan.showAds && <FeatureChip label="Ads" />}
                        </div>
                      </motion.article>
                    ))}
                  </div>
                )}
              </motion.div>
            )}

            {section === 'payments' && (
              <motion.div
                key="payments"
                initial={reduced ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduced ? undefined : { opacity: 0 }}
                transition={{ duration: reduced ? 0 : 0.22, ease: EASE_OUT }}
                className="space-y-4"
              >
                {subs.length === 0 ? (
                  <div className="bg-card border border-hairline rounded-[6px] p-8 text-center">
                    <CreditCard className="w-10 h-10 text-muted mx-auto mb-3" />
                    <p className="text-muted text-sm">No subscription payments recorded yet.</p>
                  </div>
                ) : (
                  <div className="overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0">
                    <table className="w-full min-w-[640px] text-sm text-left border-collapse">
                      <thead>
                        <tr className="border-b border-hairline text-muted">
                          <th className="py-2 pr-3 font-medium">Restaurant</th>
                          <th className="py-2 pr-3 font-medium">Plan</th>
                          <th className="py-2 pr-3 font-medium">Amount</th>
                          <th className="py-2 pr-3 font-medium">Period</th>
                          <th className="py-2 pr-3 font-medium">Status</th>
                          <th className="py-2 font-medium">Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {subs.map((sub) => (
                          <tr key={sub.id} className="border-b border-hairline/60 hover:bg-card/80">
                            <td className="py-3 pr-3 text-ink font-medium">{sub.restaurantName}</td>
                            <td className="py-3 pr-3 text-muted">{sub.planName}</td>
                            <td className="py-3 pr-3 tabular-nums text-ink">{formatRs(sub.amount)}</td>
                            <td className="py-3 pr-3 text-muted">{sub.period}</td>
                            <td className="py-3 pr-3">
                              <PaymentStatusBadge status={sub.status} />
                            </td>
                            <td className="py-3">
                              {sub.status !== 'paid' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPayingSub(sub);
                                    setPayNote('');
                                  }}
                                  className="text-forest text-sm font-medium hover:underline min-h-[36px]"
                                >
                                  Mark paid
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        )}
      </div>

      <BottomSheetModal
        open={showCreateRest}
        onClose={() => !createBusy && setShowCreateRest(false)}
        ariaLabel="Create restaurant"
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleCreateRestaurant} className="p-4 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-xl font-semibold text-ink">New restaurant</h2>
            <button type="button" onClick={() => setShowCreateRest(false)} className="p-2 rounded-[6px] text-muted hover:bg-cream" aria-label="Close">
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Branch name" value={restForm.name} onChange={(v) => setRestForm((f) => ({ ...f, name: v }))} required />
            <Field label="Slug" value={restForm.slug} onChange={(v) => setRestForm((f) => ({ ...f, slug: v.toLowerCase().replace(/[^a-z0-9-]/g, '-') }))} required />
            <Field label="City" value={restForm.city} onChange={(v) => setRestForm((f) => ({ ...f, city: v }))} required />
            <Field label="Phone" value={restForm.phone} onChange={(v) => setRestForm((f) => ({ ...f, phone: v }))} />
            <div className="sm:col-span-2">
              <Field label="Address" value={restForm.address} onChange={(v) => setRestForm((f) => ({ ...f, address: v }))} required />
            </div>
            <Field label="Opening hours" value={restForm.openingHours} onChange={(v) => setRestForm((f) => ({ ...f, openingHours: v }))} />
            <div>
              <label className="block text-xs font-medium text-muted mb-1">Plan</label>
              <select value={restForm.planId} onChange={(e) => setRestForm((f) => ({ ...f, planId: e.target.value }))} className="w-full min-h-[44px] px-3 rounded-[6px] border border-hairline bg-cream text-ink text-sm" required>
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>
            <Field label="Owner name" value={restForm.ownerName} onChange={(v) => setRestForm((f) => ({ ...f, ownerName: v }))} required />
            <Field label="Owner email" type="email" value={restForm.ownerEmail} onChange={(v) => setRestForm((f) => ({ ...f, ownerEmail: v }))} required />
            <Field label="Initial password" type="password" value={restForm.ownerPassword} onChange={(v) => setRestForm((f) => ({ ...f, ownerPassword: v }))} required />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowCreateRest(false)} className="min-h-[44px] px-4 rounded-[6px] border border-hairline text-sm text-ink" disabled={createBusy}>Cancel</button>
            <button type="submit" disabled={createBusy} className="min-h-[44px] px-4 rounded-[6px] bg-forest text-white text-sm font-medium disabled:opacity-60">
              {createBusy ? 'Creating…' : 'Create restaurant'}
            </button>
          </div>
        </form>
      </BottomSheetModal>

      <BottomSheetModal open={Boolean(payingSub)} onClose={() => !payBusy && setPayingSub(null)} ariaLabel="Mark payment paid" maxWidthClass="max-w-md">
        {payingSub && (
          <div className="p-4 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-semibold text-ink">Mark as paid</h2>
              <button type="button" onClick={() => setPayingSub(null)} className="p-2 rounded-[6px] text-muted hover:bg-cream" aria-label="Close">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-muted">
              {payingSub.restaurantName} · {payingSub.planName} · {formatRs(payingSub.amount)} ({payingSub.period})
            </p>
            <Field label="Reference note (optional)" value={payNote} onChange={setPayNote} />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setPayingSub(null)} className="min-h-[44px] px-4 rounded-[6px] border border-hairline text-sm" disabled={payBusy}>Cancel</button>
              <button type="button" onClick={handleMarkPaid} disabled={payBusy} className="min-h-[44px] px-4 rounded-[6px] bg-forest text-white text-sm font-medium disabled:opacity-60">
                {payBusy ? 'Saving…' : 'Confirm paid'}
              </button>
            </div>
          </div>
        )}
      </BottomSheetModal>

      <BottomSheetModal
        open={editingPlan !== null || showNewPlan}
        onClose={() => { setEditingPlan(null); setShowNewPlan(false); setPlanDraft(emptyPlanDraft()); }}
        ariaLabel="Plan editor"
        maxWidthClass="max-w-lg"
      >
        {(editingPlan !== null || showNewPlan) && (
          <PlanEditorForm
            draft={planDraft}
            setDraft={setPlanDraft}
            busy={planBusy}
            isEdit={Boolean(editingPlan)}
            onSubmit={handleSavePlan}
            onCancel={() => { setEditingPlan(null); setShowNewPlan(false); setPlanDraft(emptyPlanDraft()); }}
          />
        )}
      </BottomSheetModal>
    </StaffShell>
  );
};

const StatusBadge: React.FC<{ status: string }> = ({ status }) => {
  const styles =
    status === 'active'
      ? 'bg-kiwi/20 text-[#19532B] border-kiwi/40'
      : status === 'paused'
        ? 'bg-sunshine/20 text-ink border-sunshine/40'
        : 'bg-tomato/15 text-tomato border-tomato/30';
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border ${styles}`}>
      {status}
    </span>
  );
};

const PaymentStatusBadge: React.FC<{ status: string }> = ({ status }) => {
  const styles =
    status === 'paid'
      ? 'bg-kiwi/20 text-[#19532B]'
      : status === 'overdue'
        ? 'bg-tomato/15 text-tomato'
        : 'bg-sunshine/20 text-ink';
  return (
    <span className={`inline-flex px-2 py-0.5 rounded text-xs font-medium ${styles}`}>
      {status}
    </span>
  );
};

const FeatureChip: React.FC<{ label: string }> = ({ label }) => (
  <span className="inline-flex px-1.5 py-0.5 rounded text-[11px] bg-cream border border-hairline text-muted">
    {label}
  </span>
);

const DetailRow: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div>
    <dt className="text-xs text-muted">{label}</dt>
    <dd className="text-ink mt-0.5">{value}</dd>
  </div>
);

const IconBtn: React.FC<{
  label: string;
  onClick: () => void;
  danger?: boolean;
  children: React.ReactNode;
}> = ({ label, onClick, danger, children }) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={label}
    title={label}
    className={`inline-flex items-center justify-center w-9 h-9 min-h-[36px] rounded-[6px] border transition-colors ${
      danger
        ? 'border-tomato/30 text-tomato hover:bg-tomato/10'
        : 'border-hairline text-muted hover:bg-cream hover:text-ink'
    }`}
  >
    {children}
  </button>
);

const Field: React.FC<{
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  required?: boolean;
}> = ({ label, value, onChange, type = 'text', required }) => (
  <div>
    <label className="block text-xs font-medium text-muted mb-1">{label}</label>
    <input
      type={type}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      required={required}
      className="w-full min-h-[44px] px-3 rounded-[6px] border border-hairline bg-cream text-ink text-sm focus:outline-none focus:ring-2 focus:ring-forest/40"
    />
  </div>
);

const PlanEditorForm: React.FC<{
  draft: Plan;
  setDraft: React.Dispatch<React.SetStateAction<Plan>>;
  busy: boolean;
  isEdit: boolean;
  onSubmit: (e: React.FormEvent) => void;
  onCancel: () => void;
}> = ({ draft, setDraft, busy, isEdit, onSubmit, onCancel }) => (
  <form onSubmit={onSubmit} className="p-4 sm:p-6 space-y-4">
    <div className="flex items-center justify-between">
      <h2 className="font-display text-xl font-semibold text-ink">{isEdit ? 'Edit plan' : 'New plan'}</h2>
      <button type="button" onClick={onCancel} className="p-2 rounded-[6px] text-muted hover:bg-cream" aria-label="Close">
        <X className="w-5 h-5" />
      </button>
    </div>
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <Field label="Name" value={draft.name} onChange={(v) => setDraft((d) => ({ ...d, name: v }))} required />
      <Field label="Monthly price (Rs)" type="number" value={String(draft.priceMonthly)} onChange={(v) => setDraft((d) => ({ ...d, priceMonthly: Number(v) || 0 }))} />
      <Field label="Yearly price (Rs)" type="number" value={String(draft.priceYearly ?? 0)} onChange={(v) => setDraft((d) => ({ ...d, priceYearly: Number(v) || 0 }))} />
      <Field label="Grace days" type="number" value={String(draft.gracePeriodDays ?? 7)} onChange={(v) => setDraft((d) => ({ ...d, gracePeriodDays: Number(v) || 7 }))} />
      <Field label="Max tables" type="number" value={String(draft.maxTables)} onChange={(v) => setDraft((d) => ({ ...d, maxTables: Number(v) || 0 }))} />
      <Field label="Max staff" type="number" value={String(draft.maxStaff)} onChange={(v) => setDraft((d) => ({ ...d, maxStaff: Number(v) || 0 }))} />
      <Field label="Max orders / month" type="number" value={String(draft.maxOrdersPerMonth)} onChange={(v) => setDraft((d) => ({ ...d, maxOrdersPerMonth: Number(v) || 0 }))} />
    </div>
    <div className="space-y-1 border-t border-hairline pt-3">
      <p className="text-xs font-medium text-muted mb-2">Features</p>
      {(
        [
          ['hasKitchenDisplay', 'Kitchen Display'],
          ['hasWaiterDashboard', 'Waiter Dashboard'],
          ['hasReports', 'Reports'],
          ['hasInventory', 'Inventory'],
          ['hasDelivery', 'Delivery'],
          ['hasReservations', 'Reservations'],
          ['hasLoyalty', 'Loyalty'],
          ['showAds', 'Show Ads'],
        ] as const
      ).map(([key, label]) => (
        <ToggleSwitch
          key={key}
          id={`plan-${key}`}
          label={label}
          checked={Boolean(draft[key])}
          onChange={(next) => setDraft((d) => ({ ...d, [key]: next }))}
        />
      ))}
    </div>
    <div className="flex justify-end gap-2 pt-2">
      <button type="button" onClick={onCancel} className="min-h-[44px] px-4 rounded-[6px] border border-hairline text-sm" disabled={busy}>Cancel</button>
      <button type="submit" disabled={busy} className="min-h-[44px] px-4 rounded-[6px] bg-forest text-white text-sm font-medium disabled:opacity-60">
        {busy ? 'Saving…' : isEdit ? 'Save changes' : 'Create plan'}
      </button>
    </div>
  </form>
);

export default SuperAdminPage;
