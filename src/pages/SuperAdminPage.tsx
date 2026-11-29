import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  Check,
  Eye,
  Megaphone,
  Pause,
  Play,
  Plus,
  Printer,
  RotateCcw,
  Sliders,
  Trash2,
  X,
} from 'lucide-react';
import { CreditLine } from '../components/credit-line';
import { StaffShell, type BreadcrumbItem } from '../components/layout/StaffShell';
import { BrandLogo } from '../components/shared/BrandLogo';
import { ImageUploadField } from '../components/shared/ImageUploadField';
import { SafeImage } from '../components/shared/SafeImage';
import {
  BottomSheetModal,
  CountUpNumber,
  EASE_OUT,
  ToggleSwitch,
} from '../components/shared/MotionPrimitives';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useUnsavedChanges } from '../context/UnsavedChangesContext';
import {
  FEATURE_META,
  isFreePlan,
  resolveRestaurantFeatures,
} from '../lib/features';
import { PLATFORM_NAME } from '../lib/mock';
import { formatRs } from '../lib/pricing';
import {
  autoPauseOverdueRestaurants,
  createRestaurantWithOwner,
  deleteBrandAd,
  deleteRestaurant,
  markSubscriptionPaid,
  renewRestaurantSubscription,
  saveBrandAd,
  savePlan,
  subscribeAllRestaurants,
  subscribeAllUsers,
  subscribeAuditLogs,
  subscribeBrandAds,
  subscribeMenuItems,
  subscribePlans,
  subscribeRestaurantOrders,
  subscribeSubscriptions,
  timestampToMillis,
  toggleRestaurantStatus,
  updateRestaurantFeatureOverrides,
  updateRestaurantPlan,
  updateRestaurantSettings,
  writeAuditLog,
} from '../services/firestoreService';
const FREE_PLAN_TEMPLATE: Plan = {
  id: 'plan_free',
  name: 'Free (Ad-Supported)',
  priceMonthly: 0,
  priceYearly: 0,
  gracePeriodDays: 30,
  features: ['Rs 0/month — Supported by sponsor brand ads', 'Digital QR Menu (English + Urdu) & live order tracking', 'Up to 5 dining tables & 2 staff accounts', '300 orders per month'],
  maxTables: 5,
  maxStaff: 2,
  maxOrdersPerMonth: 300,
  hasKitchenDisplay: false,
  hasWaiterDashboard: false,
  hasReports: false,
  hasInventory: false,
  hasDelivery: false,
  hasReservations: false,
  hasLoyalty: false,
  showAds: true,
};
import type {
  AuditLog,
  BillingCycle,
  BrandAd,
  BrandAdPlacement,
  MenuItem,
  Order,
  Plan,
  PlanFeatureFlags,
  PlanFeatureKey,
  Restaurant,
  SubscriptionPayment,
  UserProfile,
} from '../types/models';

type SuperSection = 'restaurants' | 'restaurant-detail' | 'plans' | 'payments';

interface BrandAdDraft {
  id?: string;
  brandName: string;
  title: string;
  tagline: string;
  ctaLabel: string;
  targetUrl: string;
  imageUrl: string;
  placement: BrandAdPlacement;
  monthlyRateRs: number;
  active: boolean;
}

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
  const [brandAds, setBrandAds] = useState<BrandAd[]>([]);

  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Add Restaurant modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [newSlug, setNewSlug] = useState('');
  const [newLogoUrl, setNewLogoUrl] = useState('');
  const [newCity, setNewCity] = useState('Lahore');
  const [newAddress, setNewAddress] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newHours, setNewHours] = useState('12:00 PM – 12:30 AM');
  const [newPlanId, setNewPlanId] = useState('plan_pro');
  const [newBillingCycle, setNewBillingCycle] = useState<BillingCycle>('monthly');
  const [ownerName, setOwnerName] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [ownerPass, setOwnerPass] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [detailLogoDraft, setDetailLogoDraft] = useState('');
  const [savingDetailLogo, setSavingDetailLogo] = useState(false);

  // Per-restaurant feature overrides editor
  const [featureDraft, setFeatureDraft] = useState<Partial<PlanFeatureFlags>>({});
  const [savingFeatures, setSavingFeatures] = useState(false);

  // Branch detail & Impersonation preview
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [impersonatingRest, setImpersonatingRest] = useState<Restaurant | null>(null);
  const [impOrders, setImpOrders] = useState<Order[]>([]);
  const [impMenu, setImpMenu] = useState<MenuItem[]>([]);

  // Renew subscription modal
  const [renewTargetRest, setRenewTargetRest] = useState<Restaurant | null>(null);
  const [renewPlanId, setRenewPlanId] = useState('plan_pro');
  const [renewCycle, setRenewCycle] = useState<BillingCycle>('monthly');
  const [renewMethod, setRenewMethod] = useState('bank_transfer');
  const [renewRefNote, setRenewRefNote] = useState('');

  // Plans & Brand Ads state
  const [plansTab, setPlansTab] = useState<'plans' | 'ads'>('plans');
  const [editingPlan, setEditingPlan] = useState<Plan | null>(null);
  const [isNewPlan, setIsNewPlan] = useState(false);
  const [planFeaturesText, setPlanFeaturesText] = useState('');
  const [planDirty, setPlanDirty] = useState(false);
  const [editingAd, setEditingAd] = useState<BrandAdDraft | null>(null);
  const [adDirty, setAdDirty] = useState(false);
  const [deletingAdId, setDeletingAdId] = useState<string | null>(null);

  // Invoice print modal
  const [invoiceSub, setInvoiceSub] = useState<SubscriptionPayment | null>(null);

  useEffect(() => {
    const u1 = subscribeAllRestaurants(setRestaurants);
    const u2 = subscribePlans(setPlans);
    const u3 = subscribeSubscriptions(setSubscriptions);
    const u4 = subscribeAllUsers(setUsers);
    const u5 = subscribeAuditLogs(setAuditLogs);
    const u6 = subscribeBrandAds(setBrandAds);
    return () => {
      u1();
      u2();
      u3();
      u4();
      u5();
      u6();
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
    setDirtyKey('super-edit-ad', Boolean(editingAd) && adDirty);
  }, [editingAd, adDirty, setDirtyKey]);

  useEffect(() => {
    return () => {
      setDirtyKey('super-add-rest', false);
      setDirtyKey('super-edit-plan', false);
      setDirtyKey('super-edit-ad', false);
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

  const sortedPlans = useMemo(
    () => [...plans].sort((a, b) => a.priceMonthly - b.priceMonthly),
    [plans]
  );

  const hasFreePlanTier = useMemo(
    () => plans.some((p) => p.id === 'plan_free' || isFreePlan(p)),
    [plans]
  );

  const ownerByUid = useMemo(() => {
    const m = new Map<string, UserProfile>();
    for (const u of users) m.set(u.uid, u);
    return m;
  }, [users]);

  const detailRest = useMemo(
    () => (restaurantId ? restaurants.find((r) => r.id === restaurantId) || null : null),
    [restaurants, restaurantId]
  );

  useEffect(() => {
    setDetailLogoDraft(detailRest?.logoUrl || '');
    setFeatureDraft(detailRest?.featureOverrides ? { ...detailRest.featureOverrides } : {});
  }, [detailRest?.id, detailRest?.logoUrl, detailRest?.featureOverrides]);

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

  const adStats = useMemo(() => {
    const activeAds = brandAds.filter((a) => a.active);
    const monthlyAdRevenue = activeAds.reduce((sum, a) => sum + (a.monthlyRateRs || 0), 0);
    const totalImpressions = brandAds.reduce((sum, a) => sum + (a.impressions || 0), 0);
    const totalClicks = brandAds.reduce((sum, a) => sum + (a.clicks || 0), 0);
    const ctr =
      totalImpressions > 0 ? ((totalClicks / totalImpressions) * 100).toFixed(1) : '0.0';
    const adEnabledBranches = restaurants.filter(
      (r) => r.status === 'active' && resolveRestaurantFeatures(planMap.get(r.planId), r).showAds
    ).length;
    return {
      activeCount: activeAds.length,
      monthlyAdRevenue,
      totalImpressions,
      totalClicks,
      ctr,
      adEnabledBranches,
    };
  }, [brandAds, restaurants, planMap]);

  const handleAddRestaurant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await createRestaurantWithOwner({
        name: newName,
        slug: newSlug || newName,
        logoUrl: newLogoUrl,
        city: newCity,
        address: newAddress,
        phone: newPhone,
        openingHours: newHours,
        planId: newPlanId,
        billingCycle: newBillingCycle,
        ownerName,
        ownerEmail,
        ownerPassword: ownerPass,
        actor: profile,
      });
      setShowAddModal(false);
      setNewName('');
      setNewSlug('');
      setNewLogoUrl('');
      setNewAddress('');
      setOwnerName('');
      setOwnerEmail('');
      setOwnerPass('');
      setDirtyKey('super-add-rest', false);
      flash('Restaurant and owner account created.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to create restaurant.';
      setErrorMsg(msg);
      showToast(msg, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleRenewSubscription = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || !renewTargetRest || !profile) return;
    const plan = planMap.get(renewPlanId) || plans[0];
    if (!plan) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await renewRestaurantSubscription({
        restaurant: renewTargetRest,
        plan,
        billingCycle: renewCycle,
        paymentMethod: renewMethod,
        referenceNote: renewRefNote,
        actor: profile,
      });
      setRenewTargetRest(null);
      setRenewRefNote('');
      flash(`Subscription renewed for ${renewTargetRest.name}.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to renew subscription.';
      setErrorMsg(msg);
      showToast(msg, 'error');
    } finally {
      setBusy(false);
    }
  };

  const closeAddModalSafe = () => {
    confirmLeave(() => {
      setShowAddModal(false);
      setErrorMsg(null);
      setNewName('');
      setNewSlug('');
      setNewLogoUrl('');
      setNewAddress('');
      setOwnerName('');
      setOwnerEmail('');
      setOwnerPass('');
    });
  };

  const handleSaveDetailLogo = async () => {
    if (!detailRest || savingDetailLogo) return;
    setSavingDetailLogo(true);
    setErrorMsg(null);
    try {
      await updateRestaurantSettings(detailRest.id, { logoUrl: detailLogoDraft });
      flash('Restaurant logo updated.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update restaurant logo.');
    } finally {
      setSavingDetailLogo(false);
    }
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

  const openPlanEditor = (plan: Plan, createNew: boolean) => {
    setErrorMsg(null);
    setIsNewPlan(createNew);
    setEditingPlan({
      ...plan,
      hasInventory: plan.hasInventory ?? plan.hasReports,
      hasDelivery: plan.hasDelivery ?? plan.hasReports,
      hasReservations: plan.hasReservations ?? plan.hasReports,
      hasLoyalty: plan.hasLoyalty ?? (plan.priceMonthly > 0 && plan.hasReports),
      showAds: plan.showAds ?? plan.priceMonthly === 0,
    });
    setPlanFeaturesText((plan.features || []).join('\n'));
    setPlanDirty(false);
  };

  const handleProvisionFreePlan = async () => {
    if (busy) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await savePlan(FREE_PLAN_TEMPLATE);
      flash('Free (Ad-Supported) plan created.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to create Free plan.';
      setErrorMsg(msg);
      showToast(msg, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || !editingPlan) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const parsedFeatures = planFeaturesText
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line.length > 0);
      await savePlan({
        ...editingPlan,
        features: parsedFeatures.length > 0 ? parsedFeatures : editingPlan.features,
      });
      setPlanDirty(false);
      setDirtyKey('super-edit-plan', false);
      setEditingPlan(null);
      setIsNewPlan(false);
      flash(isNewPlan ? 'New subscription plan created.' : 'Plan updated.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save plan.';
      setErrorMsg(msg);
      showToast(msg, 'error');
    } finally {
      setBusy(false);
    }
  };

  const closePlanModalSafe = () => {
    confirmLeave(() => {
      setPlanDirty(false);
      setErrorMsg(null);
      setEditingPlan(null);
      setIsNewPlan(false);
    });
  };

  const handleSaveFeatureOverrides = async () => {
    if (!detailRest || savingFeatures) return;
    setSavingFeatures(true);
    setErrorMsg(null);
    try {
      await updateRestaurantFeatureOverrides(detailRest, featureDraft, profile);
      flash(`Updated feature controls for ${detailRest.name}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update feature controls.');
    } finally {
      setSavingFeatures(false);
    }
  };

  const handleResetFeatureOverrides = async () => {
    if (!detailRest || savingFeatures) return;
    setSavingFeatures(true);
    setErrorMsg(null);
    try {
      await updateRestaurantFeatureOverrides(detailRest, {}, profile);
      setFeatureDraft({});
      flash(`Reset ${detailRest.name} to plan defaults.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to reset feature overrides.');
    } finally {
      setSavingFeatures(false);
    }
  };

  const openAdModal = (ad?: BrandAd) => {
    setErrorMsg(null);
    setEditingAd(
      ad
        ? {
            id: ad.id,
            brandName: ad.brandName,
            title: ad.title,
            tagline: ad.tagline,
            ctaLabel: ad.ctaLabel,
            targetUrl: ad.targetUrl,
            imageUrl: ad.imageUrl || '',
            placement: ad.placement,
            monthlyRateRs: ad.monthlyRateRs,
            active: ad.active,
          }
        : {
            brandName: '',
            title: '',
            tagline: '',
            ctaLabel: 'Learn More',
            targetUrl: 'https://',
            imageUrl: '',
            placement: 'both',
            monthlyRateRs: 5000,
            active: true,
          }
    );
    setAdDirty(false);
  };

  const handleSaveBrandAd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || !editingAd) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await saveBrandAd(editingAd, profile);
      setAdDirty(false);
      setDirtyKey('super-edit-ad', false);
      setEditingAd(null);
      flash(editingAd.id ? 'Brand ad updated.' : 'Brand ad published.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save brand ad.';
      setErrorMsg(msg);
      showToast(msg, 'error');
    } finally {
      setBusy(false);
    }
  };

  const closeAdModalSafe = () => {
    confirmLeave(() => {
      setAdDirty(false);
      setErrorMsg(null);
      setEditingAd(null);
    });
  };

  const handleToggleBrandAdActive = async (ad: BrandAd) => {
    setErrorMsg(null);
    try {
      await saveBrandAd(
        {
          id: ad.id,
          brandName: ad.brandName,
          title: ad.title,
          tagline: ad.tagline,
          ctaLabel: ad.ctaLabel,
          targetUrl: ad.targetUrl,
          imageUrl: ad.imageUrl || '',
          placement: ad.placement,
          monthlyRateRs: ad.monthlyRateRs,
          active: !ad.active,
        },
        profile
      );
      flash(`${ad.brandName} ad ${!ad.active ? 'activated' : 'paused'}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update ad status.');
    }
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
          pageTitle: plansTab === 'ads' ? 'Brand Ads & Monetization' : 'Subscription Plans',
          pageSubtitle:
            plansTab === 'ads'
              ? 'Run sponsor brand ads on Free-plan customer menus and track ad earnings'
              : 'Configure Free & paid SaaS tiers, limits, and module toggles',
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
  }, [section, detailRest, plansTab]);

  const headerActions =
    section === 'restaurants' ? (
      <button
        type="button"
        onClick={() => {
          setErrorMsg(null);
          setShowAddModal(true);
        }}
        className="btn-primary text-xs"
      >
        <Plus className="w-4 h-4 shrink-0" />
        Add restaurant
      </button>
    ) : section === 'plans' ? (
      plansTab === 'ads' ? (
        <button
          type="button"
          onClick={() => openAdModal()}
          className="btn-primary text-xs"
        >
          <Plus className="w-4 h-4 shrink-0" />
          New brand ad
        </button>
      ) : (
        <button
          type="button"
          onClick={() =>
            openPlanEditor(
              {
                id: `plan_custom_${Date.now().toString(36).slice(-4)}`,
                name: 'Custom Plan',
                priceMonthly: 0,
                priceYearly: 0,
                gracePeriodDays: 7,
                features: ['Digital QR Menu (English + Urdu)', 'Live order status tracker'],
                maxTables: 8,
                maxStaff: 3,
                maxOrdersPerMonth: 500,
                hasKitchenDisplay: false,
                hasWaiterDashboard: false,
                hasReports: false,
                hasInventory: false,
                hasDelivery: false,
                hasReservations: false,
                hasLoyalty: false,
                showAds: true,
              },
              true
            )
          }
          className="btn-primary text-xs"
        >
          <Plus className="w-4 h-4 shrink-0" />
          Create plan
        </button>
      )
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
            <section className="grid grid-cols-2 lg:grid-cols-5 gap-4 items-stretch no-print">
              <div className="h-full bg-card border border-hairline rounded-[6px] p-4 flex flex-col justify-between">
                <div className="text-xs text-muted">Restaurants</div>
                <div className="font-display text-2xl font-semibold text-ink tabular-nums mt-1">
                  <CountUpNumber value={restaurants.length} />
                </div>
              </div>
              <div className="h-full bg-card border border-hairline rounded-[6px] p-4 flex flex-col justify-between">
                <div className="text-xs text-muted">Subscription MRR</div>
                <div className="font-display text-2xl font-semibold text-carrot tabular-nums mt-1">
                  <CountUpNumber value={monthlySubRevenue} formatter={formatRs} />
                </div>
              </div>
              <div className="h-full bg-card border border-hairline rounded-[6px] p-4 flex flex-col justify-between">
                <div className="text-xs text-muted">Brand Ad MRR</div>
                <div className="font-display text-2xl font-semibold text-forest dark:text-kiwi tabular-nums mt-1">
                  <CountUpNumber value={adStats.monthlyAdRevenue} formatter={formatRs} />
                </div>
                <div className="text-[11px] text-muted tabular-nums mt-1">
                  {adStats.activeCount} active ads · {adStats.adEnabledBranches} Free/ad branches
                </div>
              </div>
              <div className="h-full bg-card border border-hairline rounded-[6px] p-4 flex flex-col justify-between">
                <div className="text-xs text-muted">Collected invoices</div>
                <div className="font-display text-2xl font-semibold text-ink tabular-nums mt-1">
                  <CountUpNumber value={paidInvoicesTotal} formatter={formatRs} />
                </div>
              </div>
              <div className="h-full bg-card border border-hairline rounded-[6px] p-4 flex flex-col justify-between col-span-2 lg:col-span-1">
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
                  const resolved = resolveRestaurantFeatures(p, rest);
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
                        <BrandLogo
                          title={rest.name}
                          tagline={`${rest.city} · /m/${rest.slug}/T01`}
                          logoUrl={rest.logoUrl}
                        />
                        <span
                          className={`px-2 py-0.5 rounded-[4px] text-xs font-semibold shrink-0 capitalize ${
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
                            {p?.name || rest.planId} · {formatRs(p?.priceMonthly ?? 0)}
                          </div>
                          {resolved.showAds && (
                            <div className="text-[11px] font-medium text-carrot">
                              Sponsor ads on
                            </div>
                          )}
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
                      const resolved = resolveRestaurantFeatures(p, rest);
                      return (
                        <motion.tr
                          key={rest.id}
                          exit={reduced ? undefined : { opacity: 0 }}
                          transition={{ duration: reduced ? 0 : 0.18 }}
                          className="h-14"
                        >
                          <td className="py-3 pe-4">
                            <BrandLogo
                              title={rest.name}
                              tagline={`/m/${rest.slug}/T01`}
                              logoUrl={rest.logoUrl}
                            />
                          </td>
                          <td className="py-3 pe-4">{rest.city}</td>
                          <td className="py-3 pe-4 text-xs text-muted">
                            {owner?.name || 'Platform Seed Owner'}
                          </td>
                          <td className="py-3 pe-4 text-xs font-medium">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                              <span
                                className={
                                  p?.name === 'Pro'
                                    ? 'bg-sunshine text-forest px-2 py-0.5 rounded-[4px] font-semibold'
                                    : isFreePlan(p)
                                    ? 'bg-kiwi text-forest px-2 py-0.5 rounded-[4px] font-semibold'
                                    : 'text-ink font-semibold'
                                }
                              >
                                {p?.name || rest.planId}
                              </span>
                              {resolved.showAds && (
                                <span className="text-[11px] font-semibold text-carrot">
                                  · Sponsor ads
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-muted capitalize mt-0.5">
                              {rest.billingCycle || 'monthly'} · {rest.subscriptionStatus || 'active'}
                            </div>
                          </td>
                          <td className="py-3 pe-4 text-xs">
                            <span
                              className={`font-semibold capitalize ${
                                rest.status === 'active'
                                  ? 'text-forest dark:text-kiwi'
                                  : 'text-tomato'
                              }`}
                            >
                              {rest.status}
                            </span>
                            {rest.subscriptionExpiresAtMs ? (
                              <div className="text-[11px] text-muted tabular-nums mt-0.5">
                                Exp {new Date(rest.subscriptionExpiresAtMs).toLocaleDateString()}
                              </div>
                            ) : null}
                          </td>
                          <td className="py-3 pe-4 text-right tabular-nums">
                            {formatRs(
                              rest.billingCycle === 'yearly'
                                ? p?.priceYearly ?? (p?.priceMonthly ?? 0) * 10
                                : p?.priceMonthly ?? 0
                            )}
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
                    <BrandLogo
                      title={detailRest.name}
                      tagline={`/m/${detailRest.slug}/T01 · ${detailRest.openingHours}`}
                      logoUrl={detailRest.logoUrl}
                    />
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

                  <div className="space-y-2 border-t border-dashed border-hairline pt-3">
                    <ImageUploadField
                      label="Restaurant logo (optional)"
                      preset="logo"
                      value={detailLogoDraft}
                      hint="Displayed on the branch QR menu, staff portals, and printable QR sheets."
                      onChange={setDetailLogoDraft}
                    />
                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={savingDetailLogo || detailLogoDraft === (detailRest.logoUrl || '')}
                        onClick={() => void handleSaveDetailLogo()}
                        className="btn-secondary text-xs"
                      >
                        {savingDetailLogo ? 'Saving logo...' : 'Save logo'}
                      </button>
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

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-cream border border-hairline rounded-[6px] p-3">
                    <div>
                      <span className="text-muted">Billing Cycle:</span>{' '}
                      <strong className="capitalize">{detailRest.billingCycle || 'monthly'}</strong> ·{' '}
                      <span className="capitalize">{detailRest.subscriptionStatus || 'active'}</span>
                    </div>
                    <div className="sm:text-end tabular-nums">
                      <span className="text-muted">Expires:</span>{' '}
                      <strong>
                        {detailRest.subscriptionExpiresAtMs
                          ? new Date(detailRest.subscriptionExpiresAtMs).toLocaleDateString()
                          : 'Legacy / Unset'}
                      </strong>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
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
                      onClick={() => {
                        setErrorMsg(null);
                        setRenewTargetRest(detailRest);
                        setRenewPlanId(detailRest.planId);
                        setRenewCycle(detailRest.billingCycle || 'monthly');
                        setRenewMethod('bank_transfer');
                        setRenewRefNote('');
                      }}
                      className="btn-secondary text-xs font-semibold"
                    >
                      Renew / Record Payment
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleStartImpersonate(detailRest)}
                      className="btn-secondary text-xs"
                    >
                      <Eye className="w-4 h-4 shrink-0" />
                      Log inspection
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

                {/* Per-Restaurant Feature Controls (Enable / Disable) */}
                <section className="bg-card border border-hairline rounded-[6px] p-4 md:p-6 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-dashed border-hairline pb-3">
                    <div>
                      <h3 className="font-display text-base font-semibold text-ink flex items-center gap-2">
                        <Sliders className="w-4 h-4 text-forest dark:text-kiwi" />
                        Branch Feature Controls (Enable / Disable)
                      </h3>
                      <p className="text-xs text-muted mt-0.5">
                        Override your current plan defaults for {detailRest.name} — enable extra modules or toggle sponsor brand ads per branch.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={savingFeatures}
                      onClick={() => void handleResetFeatureOverrides()}
                      className="btn-ghost text-xs text-muted hover:text-ink"
                    >
                      <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                      Reset to plan defaults
                    </button>
                  </div>

                  {(() => {
                    const currentPlan = planMap.get(detailRest.planId);
                    const planDefaults = resolveRestaurantFeatures(currentPlan, null);
                    const previewEffective = resolveRestaurantFeatures(currentPlan, {
                      featureOverrides: featureDraft,
                    });
                    return (
                      <div className="divide-y divide-hairline">
                        {FEATURE_META.map((feat) => {
                          const overrideVal = featureDraft[feat.key];
                          const effectiveOn = previewEffective[feat.key];
                          const defaultOn = planDefaults[feat.key];
                          return (
                            <div
                              key={feat.key}
                              className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                            >
                              <div className="min-w-0 space-y-0.5">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-sm font-medium text-ink">
                                    {feat.label}
                                  </span>
                                  <span
                                    className={`text-xs font-semibold ${
                                      effectiveOn
                                        ? 'text-forest dark:text-kiwi'
                                        : 'text-muted'
                                    }`}
                                  >
                                    · {effectiveOn ? 'Enabled' : 'Disabled'}
                                  </span>
                                  <span className="text-[11px] text-muted">
                                    (Plan default: {defaultOn ? 'On' : 'Off'})
                                  </span>
                                </div>
                                <p className="text-xs text-muted">{feat.description}</p>
                              </div>

                              <div className="inline-flex rounded-[6px] border border-hairline bg-cream p-0.5 shrink-0 self-start sm:self-center">
                                {(
                                  [
                                    ['default', 'Plan Default'],
                                    ['on', 'Enable'],
                                    ['off', 'Disable'],
                                  ] as const
                                ).map(([mode, modeLabel]) => {
                                  const active =
                                    mode === 'default'
                                      ? overrideVal === undefined
                                      : mode === 'on'
                                      ? overrideVal === true
                                      : overrideVal === false;
                                  return (
                                    <button
                                      key={mode}
                                      type="button"
                                      onClick={() => {
                                        setFeatureDraft((prev) => {
                                          const next = { ...prev };
                                          if (mode === 'default') {
                                            delete next[feat.key];
                                          } else {
                                            next[feat.key] = mode === 'on';
                                          }
                                          return next;
                                        });
                                      }}
                                      className={`min-h-[34px] px-2.5 rounded-[4px] text-[11px] font-semibold transition-colors ${
                                        active
                                          ? mode === 'off'
                                            ? 'bg-tomato text-white'
                                            : 'bg-forest text-white'
                                          : 'text-muted hover:text-ink'
                                      }`}
                                    >
                                      {modeLabel}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}

                  <div className="flex justify-end pt-2 border-t border-dashed border-hairline">
                    <button
                      type="button"
                      disabled={savingFeatures}
                      onClick={() => void handleSaveFeatureOverrides()}
                      className="btn-primary w-full sm:w-auto text-xs"
                    >
                      <Check className="w-4 h-4 shrink-0" />
                      {savingFeatures ? 'Saving feature controls...' : 'Save feature controls'}
                    </button>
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

        {/* 2. PLANS & BRAND ADS MONETIZATION */}
        {section === 'plans' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline pb-3">
              <div className="inline-flex rounded-[6px] border border-hairline bg-card p-1 gap-1">
                <button
                  type="button"
                  onClick={() => setPlansTab('plans')}
                  className={`min-h-[40px] px-4 rounded-[4px] text-xs font-semibold transition-colors ${
                    plansTab === 'plans'
                      ? 'bg-forest text-white'
                      : 'text-ink hover:bg-cream'
                  }`}
                >
                  Subscription Plans ({sortedPlans.length})
                </button>
                <button
                  type="button"
                  onClick={() => setPlansTab('ads')}
                  className={`min-h-[40px] px-4 rounded-[4px] text-xs font-semibold inline-flex items-center gap-2 transition-colors ${
                    plansTab === 'ads'
                      ? 'bg-forest text-white'
                      : 'text-ink hover:bg-cream'
                  }`}
                >
                  <Megaphone className="w-3.5 h-3.5 shrink-0" />
                  Brand Ads & Earnings ({brandAds.length})
                </button>
              </div>

              {plansTab === 'plans' && !hasFreePlanTier && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleProvisionFreePlan()}
                  className="btn-secondary text-xs border-forest text-forest dark:border-kiwi dark:text-kiwi"
                >
                  <Plus className="w-4 h-4 shrink-0" />
                  Add Free Ad-Supported Plan (Rs 0)
                </button>
              )}
            </div>

            {plansTab === 'plans' ? (
              <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-stretch">
                {sortedPlans.map((p, idx) => {
                  const resolved = resolveRestaurantFeatures(p, null);
                  const activeFeatures = FEATURE_META.filter((f) => resolved[f.key]);
                  return (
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
                        <div className="flex items-start justify-between gap-2">
                          <div className="space-y-1">
                            <h2 className="font-display text-xl font-semibold text-ink">{p.name}</h2>
                            <p className="text-xs font-medium text-muted">
                              {isFreePlan(p) && (
                                <span className="text-forest dark:text-kiwi font-semibold">
                                  Free tier ·{' '}
                                </span>
                              )}
                              {resolved.showAds ? (
                                <span className="text-carrot font-semibold">
                                  Sponsor ads enabled
                                </span>
                              ) : (
                                <span>Ad-free experience</span>
                              )}
                            </p>
                          </div>
                          <div className="text-end shrink-0">
                            <span className="font-display text-2xl font-semibold text-carrot tabular-nums block">
                              {p.priceMonthly === 0 ? 'Free' : `${formatRs(p.priceMonthly)}/mo`}
                            </span>
                            <span className="text-xs text-muted tabular-nums">
                              {formatRs(p.priceYearly ?? p.priceMonthly * 10)}/yr · {p.gracePeriodDays ?? 7}d grace
                            </span>
                          </div>
                        </div>

                        <div className="text-xs text-muted tabular-nums">
                          Limits: {p.maxTables} tables · {p.maxStaff} staff ·{' '}
                          {p.maxOrdersPerMonth.toLocaleString()} orders/mo
                        </div>

                        <div className="pt-2 border-t border-dashed border-hairline space-y-2">
                          <div className="text-[11px] font-semibold text-muted">
                            Enabled modules
                          </div>
                          {activeFeatures.length === 0 ? (
                            <span className="text-xs text-muted">Core QR Menu & Orders only</span>
                          ) : (
                            <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                              {activeFeatures.map((f) => (
                                <div
                                  key={f.key}
                                  className={`flex items-center gap-1.5 min-w-0 ${
                                    f.key === 'showAds' ? 'text-carrot font-medium' : 'text-ink'
                                  }`}
                                >
                                  <Check
                                    className={`w-3.5 h-3.5 shrink-0 ${
                                      f.key === 'showAds'
                                        ? 'text-carrot'
                                        : 'text-forest dark:text-kiwi'
                                    }`}
                                    aria-hidden="true"
                                  />
                                  <span className="truncate">{f.label}</span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        <ul className="space-y-1.5 text-xs text-muted pt-3 border-t border-dashed border-hairline">
                          {p.features.map((f, i) => (
                            <li key={i}>· {f}</li>
                          ))}
                        </ul>
                      </div>
                      <button
                        type="button"
                        onClick={() => openPlanEditor(p, false)}
                        className="btn-secondary w-full text-xs"
                      >
                        Edit plan, limits & features
                      </button>
                    </motion.div>
                  );
                })}
              </section>
            ) : (
              <div className="space-y-6">
                <section className="grid grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
                  <div className="bg-card border border-hairline rounded-[6px] p-4 flex flex-col justify-between">
                    <div className="text-xs text-muted">Active Brand Ads</div>
                    <div className="font-display text-2xl font-semibold text-ink tabular-nums mt-1">
                      <CountUpNumber value={adStats.activeCount} /> / {brandAds.length}
                    </div>
                  </div>
                  <div className="bg-card border border-hairline rounded-[6px] p-4 flex flex-col justify-between">
                    <div className="text-xs text-muted">Monthly Ad Earnings</div>
                    <div className="font-display text-2xl font-semibold text-carrot tabular-nums mt-1">
                      <CountUpNumber value={adStats.monthlyAdRevenue} formatter={formatRs} />
                    </div>
                  </div>
                  <div className="bg-card border border-hairline rounded-[6px] p-4 flex flex-col justify-between">
                    <div className="text-xs text-muted">Total Impressions</div>
                    <div className="font-display text-2xl font-semibold text-ink tabular-nums mt-1">
                      <CountUpNumber value={adStats.totalImpressions} />
                    </div>
                  </div>
                  <div className="bg-card border border-hairline rounded-[6px] p-4 flex flex-col justify-between">
                    <div className="text-xs text-muted">Total Clicks (CTR)</div>
                    <div className="font-display text-2xl font-semibold text-forest dark:text-kiwi tabular-nums mt-1">
                      <CountUpNumber value={adStats.totalClicks} />{' '}
                      <span className="text-xs text-muted font-sans">({adStats.ctr}%)</span>
                    </div>
                  </div>
                </section>

                <div className="bg-sunshine/20 dark:bg-carrot/15 border border-carrot rounded-[6px] p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-ink">
                  <span>
                    Active sponsor brand ads automatically appear on{' '}
                    <strong>{adStats.adEnabledBranches}</strong> Free-plan / ad-enabled branch
                    customer menus and live order status pages.
                  </span>
                  <button
                    type="button"
                    onClick={() => openAdModal()}
                    className="btn-primary text-xs shrink-0"
                  >
                    <Plus className="w-4 h-4 shrink-0" />
                    Add Sponsor Brand Ad
                  </button>
                </div>

                {brandAds.length === 0 ? (
                  <div className="bg-card border border-hairline rounded-[6px] p-8 text-center space-y-3">
                    <Megaphone className="w-8 h-8 text-muted mx-auto" />
                    <p className="text-sm text-muted">
                      No third-party brand sponsorships configured yet. Add your first advertiser to monetize Free-plan restaurants.
                    </p>
                    <button
                      type="button"
                      onClick={() => openAdModal()}
                      className="btn-primary text-xs"
                    >
                      Create first brand ad
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {brandAds.map((ad) => {
                      const ctr =
                        ad.impressions > 0
                          ? ((ad.clicks / ad.impressions) * 100).toFixed(1)
                          : '0.0';
                      return (
                        <article
                          key={ad.id}
                          className="bg-card border border-hairline rounded-[6px] p-4 space-y-3 flex flex-col justify-between"
                        >
                          <div className="space-y-3">
                            <div className="flex items-start gap-3">
                              <SafeImage
                                src={ad.imageUrl}
                                alt={ad.brandName}
                                fallbackIcon={<Megaphone className="w-5 h-5 text-muted" />}
                                className="w-16 h-16 rounded-[6px] object-cover border border-hairline shrink-0 bg-cream"
                              />
                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="text-xs font-semibold text-carrot truncate">
                                    {ad.brandName}
                                  </span>
                                  <span
                                    className={`px-2 py-0.5 rounded-[4px] text-[11px] font-semibold ${
                                      ad.active
                                        ? 'bg-kiwi text-forest'
                                        : 'bg-cream border border-hairline text-muted'
                                    }`}
                                  >
                                    {ad.active ? 'Live' : 'Paused'}
                                  </span>
                                </div>
                                <h3 className="font-display text-base font-semibold text-ink truncate">
                                  {ad.title}
                                </h3>
                                <p className="text-xs text-muted line-clamp-2">{ad.tagline}</p>
                              </div>
                            </div>

                            <div className="grid grid-cols-4 gap-2 text-xs bg-cream border border-hairline rounded-[6px] p-2.5 tabular-nums">
                              <div>
                                <div className="text-[10px] text-muted">Rate/mo</div>
                                <div className="font-semibold text-carrot">
                                  {formatRs(ad.monthlyRateRs)}
                                </div>
                              </div>
                              <div>
                                <div className="text-[10px] text-muted">Views</div>
                                <div className="font-semibold text-ink">{ad.impressions}</div>
                              </div>
                              <div>
                                <div className="text-[10px] text-muted">Clicks</div>
                                <div className="font-semibold text-ink">{ad.clicks}</div>
                              </div>
                              <div>
                                <div className="text-[10px] text-muted">CTR</div>
                                <div className="font-semibold text-ink">{ctr}%</div>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted">
                              <span>
                                Placement:{' '}
                                <strong className="text-ink">
                                  {ad.placement === 'both'
                                    ? 'Menu + Order Status'
                                    : ad.placement === 'menu_banner'
                                    ? 'QR Menu Banner'
                                    : 'Order Status Page'}
                                </strong>
                              </span>
                              <span className="truncate max-w-[200px]">
                                CTA: {ad.ctaLabel} → {ad.targetUrl}
                              </span>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-dashed border-hairline">
                            <button
                              type="button"
                              onClick={() => void handleToggleBrandAdActive(ad)}
                              className="btn-secondary text-xs"
                            >
                              {ad.active ? (
                                <>
                                  <Pause className="w-3.5 h-3.5 shrink-0" />
                                  Pause ad
                                </>
                              ) : (
                                <>
                                  <Play className="w-3.5 h-3.5 shrink-0" />
                                  Activate ad
                                </>
                              )}
                            </button>

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => openAdModal(ad)}
                                className="btn-secondary text-xs"
                              >
                                Edit
                              </button>
                              {deletingAdId === ad.id ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void deleteBrandAd(ad.id).then(() => {
                                      setDeletingAdId(null);
                                      flash('Brand ad removed.');
                                    })
                                  }
                                  className="min-h-[44px] px-3 bg-tomato text-white rounded-[6px] text-xs font-semibold btn-press"
                                >
                                  Confirm
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setDeletingAdId(ad.id)}
                                  aria-label={`Delete ${ad.brandName} ad`}
                                  className="min-h-[44px] min-w-[44px] border border-hairline rounded-[6px] text-muted hover:text-tomato inline-flex items-center justify-center btn-press"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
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
                            void markSubscriptionPaid(sub, profile).then(() => flash('Payment recorded.'))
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
                              void markSubscriptionPaid(sub, profile).then(() => flash('Payment recorded.'))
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

          {errorMsg && (
            <div role="alert" className="bg-tomato/10 border border-tomato rounded-[6px] p-3 text-xs font-medium text-ink">
              {errorMsg}
            </div>
          )}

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
              <span className="block text-xs font-medium text-muted">Billing Cycle</span>
              <select
                value={newBillingCycle}
                onChange={(e) => setNewBillingCycle(e.target.value as BillingCycle)}
                className="input-field"
              >
                <option value="monthly">Monthly billing</option>
                <option value="yearly">Yearly billing (2 months free)</option>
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
            <div className="sm:col-span-2">
              <ImageUploadField
                label="Restaurant logo (optional)"
                preset="logo"
                value={newLogoUrl}
                hint="Upload a branch logo or paste an image URL."
                onChange={setNewLogoUrl}
              />
            </div>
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
                  Read-only inspection (logged)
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

      {/* Create / Edit Plan Modal */}
      <BottomSheetModal
        open={Boolean(editingPlan)}
        onClose={closePlanModalSafe}
        ariaLabel={isNewPlan ? 'Create plan' : 'Edit plan'}
        maxWidthClass="sm:max-w-lg"
      >
        {editingPlan && (
          <form
            onSubmit={handleSavePlan}
            className="p-4 sm:p-6 space-y-4 overflow-y-auto flex-1"
            style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
          >
            <div className="flex items-center justify-between border-b border-dashed border-hairline pb-3">
              <h3 className="font-display text-lg font-semibold text-ink">
                {isNewPlan ? 'Create Subscription Plan' : `Edit ${editingPlan.name} Plan`}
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

            {errorMsg && (
              <div role="alert" className="bg-tomato/10 border border-tomato rounded-[6px] p-3 text-xs font-medium text-ink">
                {errorMsg}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="block space-y-1">
                <span className="block text-xs font-medium text-muted">Plan name</span>
                <input
                  type="text"
                  required
                  value={editingPlan.name}
                  onChange={(e) => {
                    setEditingPlan({ ...editingPlan, name: e.target.value });
                    setPlanDirty(true);
                  }}
                  className="input-field"
                />
              </label>
              {isNewPlan && (
                <label className="block space-y-1">
                  <span className="block text-xs font-medium text-muted">Plan ID (slug)</span>
                  <input
                    type="text"
                    required
                    value={editingPlan.id}
                    onChange={(e) => {
                      setEditingPlan({ ...editingPlan, id: e.target.value });
                      setPlanDirty(true);
                    }}
                    className="input-field"
                  />
                </label>
              )}
              <label className="block space-y-1">
                <span className="block text-xs font-medium text-muted">Monthly price (Rs)</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={editingPlan.priceMonthly}
                  onChange={(e) => {
                    const price = Math.max(0, Number(e.target.value));
                    setEditingPlan({
                      ...editingPlan,
                      priceMonthly: price,
                      showAds: price === 0 ? true : editingPlan.showAds,
                    });
                    setPlanDirty(true);
                  }}
                  className="input-field tabular-nums"
                />
              </label>
              <label className="block space-y-1">
                <span className="block text-xs font-medium text-muted">Yearly price (Rs)</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={editingPlan.priceYearly ?? editingPlan.priceMonthly * 10}
                  onChange={(e) => {
                    setEditingPlan({ ...editingPlan, priceYearly: Math.max(0, Number(e.target.value)) });
                    setPlanDirty(true);
                  }}
                  className="input-field tabular-nums"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <label className="space-y-1">
                <span className="block text-xs font-medium text-muted">Max tables</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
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
                  min={1}
                  value={editingPlan.maxStaff}
                  onChange={(e) => {
                    setEditingPlan({ ...editingPlan, maxStaff: Number(e.target.value) });
                    setPlanDirty(true);
                  }}
                  className="input-field tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="block text-xs font-medium text-muted">Orders / mo</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  value={editingPlan.maxOrdersPerMonth}
                  onChange={(e) => {
                    setEditingPlan({ ...editingPlan, maxOrdersPerMonth: Number(e.target.value) });
                    setPlanDirty(true);
                  }}
                  className="input-field tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="block text-xs font-medium text-muted">Grace days</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={90}
                  value={editingPlan.gracePeriodDays ?? 7}
                  onChange={(e) => {
                    setEditingPlan({ ...editingPlan, gracePeriodDays: Number(e.target.value) });
                    setPlanDirty(true);
                  }}
                  className="input-field tabular-nums"
                />
              </label>
            </div>

            <label className="block space-y-1 text-xs">
              <span className="block font-medium text-muted">Plan highlights (one per line)</span>
              <textarea
                rows={3}
                value={planFeaturesText}
                onChange={(e) => {
                  setPlanFeaturesText(e.target.value);
                  setPlanDirty(true);
                }}
                className="w-full px-3 py-2 bg-card border border-hairline rounded-[6px] text-xs text-ink"
              />
            </label>

            <div className="space-y-1 pt-2 border-t border-dashed border-hairline">
              <div className="text-xs font-semibold text-ink mb-1">
                Plan Feature Controls (Enable / Disable Modules)
              </div>
              {FEATURE_META.map((f) => (
                <ToggleSwitch
                  key={f.key}
                  checked={Boolean(editingPlan[f.key as PlanFeatureKey])}
                  onChange={(next) => {
                    setEditingPlan({ ...editingPlan, [f.key]: next });
                    setPlanDirty(true);
                  }}
                  label={f.label}
                />
              ))}
            </div>

            <div className="flex justify-end pt-2">
              <button type="submit" disabled={busy} className="btn-primary w-full sm:w-auto">
                {busy ? 'Saving...' : isNewPlan ? 'Create plan' : 'Save plan'}
              </button>
            </div>
          </form>
        )}
      </BottomSheetModal>

      {/* Create / Edit Brand Ad Modal */}
      <BottomSheetModal
        open={Boolean(editingAd)}
        onClose={closeAdModalSafe}
        ariaLabel={editingAd?.id ? 'Edit Brand Ad' : 'Create Brand Ad'}
        maxWidthClass="sm:max-w-lg"
      >
        {editingAd && (
          <form
            onSubmit={handleSaveBrandAd}
            className="p-4 sm:p-6 space-y-4 overflow-y-auto flex-1"
            style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
          >
            <div className="flex items-center justify-between border-b border-dashed border-hairline pb-3">
              <h3 className="font-display text-lg font-semibold text-ink">
                {editingAd.id ? `Edit Ad · ${editingAd.brandName}` : 'New Sponsor Brand Ad'}
              </h3>
              <button
                type="button"
                onClick={closeAdModalSafe}
                aria-label="Close"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center btn-press"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {errorMsg && (
              <div role="alert" className="bg-tomato/10 border border-tomato rounded-[6px] p-3 text-xs font-medium text-ink">
                {errorMsg}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="block font-medium text-muted">Sponsor Brand Name</span>
                <input
                  type="text"
                  required
                  placeholder="e.g. Pakola / Meezan Bank"
                  value={editingAd.brandName}
                  onChange={(e) => {
                    setEditingAd({ ...editingAd, brandName: e.target.value });
                    setAdDirty(true);
                  }}
                  className="input-field"
                />
              </label>
              <label className="space-y-1">
                <span className="block font-medium text-muted">Monthly Ad Rate (Rs)</span>
                <input
                  type="number"
                  inputMode="numeric"
                  required
                  min={0}
                  value={editingAd.monthlyRateRs}
                  onChange={(e) => {
                    setEditingAd({ ...editingAd, monthlyRateRs: Math.max(0, Number(e.target.value)) });
                    setAdDirty(true);
                  }}
                  className="input-field tabular-nums"
                />
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="block font-medium text-muted">Headline / Offer Title</span>
                <input
                  type="text"
                  required
                  placeholder="e.g. Cool Down with Chilled Ice Cream Soda"
                  value={editingAd.title}
                  onChange={(e) => {
                    setEditingAd({ ...editingAd, title: e.target.value });
                    setAdDirty(true);
                  }}
                  className="input-field"
                />
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="block font-medium text-muted">Short Tagline</span>
                <input
                  type="text"
                  required
                  placeholder="e.g. Ask your waiter for a chilled bottle with your Biryani."
                  value={editingAd.tagline}
                  onChange={(e) => {
                    setEditingAd({ ...editingAd, tagline: e.target.value });
                    setAdDirty(true);
                  }}
                  className="input-field"
                />
              </label>
              <label className="space-y-1">
                <span className="block font-medium text-muted">Button CTA Label</span>
                <input
                  type="text"
                  required
                  placeholder="e.g. Explore Offer"
                  value={editingAd.ctaLabel}
                  onChange={(e) => {
                    setEditingAd({ ...editingAd, ctaLabel: e.target.value });
                    setAdDirty(true);
                  }}
                  className="input-field"
                />
              </label>
              <label className="space-y-1">
                <span className="block font-medium text-muted">Placement</span>
                <select
                  value={editingAd.placement}
                  onChange={(e) => {
                    setEditingAd({ ...editingAd, placement: e.target.value as BrandAdPlacement });
                    setAdDirty(true);
                  }}
                  className="input-field"
                >
                  <option value="both">Menu Banner + Order Status</option>
                  <option value="menu_banner">QR Menu Banner Only</option>
                  <option value="order_status">Order Status Page Only</option>
                </select>
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="block font-medium text-muted">Destination URL (https://...)</span>
                <input
                  type="url"
                  required
                  placeholder="https://example.com/promo"
                  value={editingAd.targetUrl}
                  onChange={(e) => {
                    setEditingAd({ ...editingAd, targetUrl: e.target.value });
                    setAdDirty(true);
                  }}
                  className="input-field"
                />
              </label>
              <div className="sm:col-span-2">
                <ImageUploadField
                  label="Sponsor Brand Image / Banner (optional)"
                  preset="dish"
                  value={editingAd.imageUrl}
                  hint="Upload a brand graphic or paste a secure image URL."
                  onChange={(nextUrl) => {
                    setEditingAd({ ...editingAd, imageUrl: nextUrl });
                    setAdDirty(true);
                  }}
                />
              </div>
            </div>

            <ToggleSwitch
              checked={editingAd.active}
              onChange={(next) => {
                setEditingAd({ ...editingAd, active: next });
                setAdDirty(true);
              }}
              label="Active (Show immediately on Free-plan branches)"
            />

            <div className="flex justify-end pt-2">
              <button type="submit" disabled={busy} className="btn-primary w-full sm:w-auto">
                {busy ? 'Saving...' : editingAd.id ? 'Update brand ad' : 'Publish brand ad'}
              </button>
            </div>
          </form>
        )}
      </BottomSheetModal>

      {/* Renew Subscription / Record Payment Modal */}
      <BottomSheetModal
        open={Boolean(renewTargetRest)}
        onClose={() => setRenewTargetRest(null)}
        ariaLabel="Renew Subscription"
        maxWidthClass="sm:max-w-md"
      >
        {renewTargetRest && (
          <form onSubmit={handleRenewSubscription} className="p-4 sm:p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-dashed border-hairline pb-3">
              <h3 className="font-display text-lg font-semibold text-ink">
                Renew · {renewTargetRest.name}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setRenewTargetRest(null);
                }}
                aria-label="Close"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center btn-press"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {errorMsg && (
              <div role="alert" className="bg-tomato/10 border border-tomato rounded-[6px] p-3 text-xs font-medium text-ink">
                {errorMsg}
              </div>
            )}
            <label className="block text-xs space-y-1">
              <span className="font-medium text-muted">Plan</span>
              <select
                value={renewPlanId}
                onChange={(e) => setRenewPlanId(e.target.value)}
                className="input-field"
              >
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({formatRs(p.priceMonthly)}/mo · {formatRs(p.priceYearly ?? p.priceMonthly * 10)}/yr)
                  </option>
                ))}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="font-medium text-muted">Cycle</span>
                <select
                  value={renewCycle}
                  onChange={(e) => setRenewCycle(e.target.value as BillingCycle)}
                  className="input-field"
                >
                  <option value="monthly">Monthly (+30d)</option>
                  <option value="yearly">Yearly (+365d)</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-medium text-muted">Payment Method</span>
                <select
                  value={renewMethod}
                  onChange={(e) => setRenewMethod(e.target.value)}
                  className="input-field"
                >
                  <option value="bank_transfer">Bank Transfer</option>
                  <option value="jazzcash">JazzCash</option>
                  <option value="easypaisa">EasyPaisa</option>
                  <option value="cash">Cash</option>
                </select>
              </label>
            </div>
            <label className="block text-xs space-y-1">
              <span className="font-medium text-muted">Transaction Reference / Note</span>
              <input
                type="text"
                maxLength={160}
                value={renewRefNote}
                onChange={(e) => setRenewRefNote(e.target.value)}
                placeholder="e.g. IBFT Ref #84920"
                className="input-field"
              />
            </label>
            <button type="submit" disabled={busy} className="btn-primary w-full">
              {busy ? 'Recording...' : 'Record Payment & Extend Subscription'}
            </button>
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
                <span className="capitalize font-semibold text-end">{invoiceSub.status}</span>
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
