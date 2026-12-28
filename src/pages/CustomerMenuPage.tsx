import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AlertCircle,
  Clock,
  Globe,
  MapPin,
  Minus,
  Moon,
  Plus,
  RefreshCw,
  Search,
  ShoppingBag,
  Star,
  Sun,
  X,
} from 'lucide-react';
import { BrandLogo } from '../components/shared/BrandLogo';
import { BottomSheetModal, EASE_OUT } from '../components/shared/MotionPrimitives';
import { OfflineBanner } from '../components/shared/OfflineBanner';
import { NetworkAdSlot } from '../components/shared/NetworkAdSlot';
import { SafeImage } from '../components/shared/SafeImage';
import { SponsoredAdBanner } from '../components/shared/SponsoredAdBanner';
import { CreditLine } from '../components/credit-line';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { resolveRestaurantFeatures } from '../lib/features';
import { t } from '../lib/i18n';
import {
  readCustomerMenuCache,
  readCustomerMenuCacheSync,
  writeCustomerMenuCache,
} from '../lib/menuCache';
import { STORAGE_KEYS } from '../lib/mock';
import { MAX_ORDER_LINE_ITEMS } from '../lib/orderLimits';
import { calculateOrderTotals, formatRs } from '../lib/pricing';
import { normalizeTableCode } from '../lib/qrUrl';
import {
  placeOrder,
  resolveTableForOrder,
  subscribeActiveBrandAds,
  subscribeCategories,
  subscribeCustomerOrders,
  subscribeMenuItems,
  subscribePlanById,
  subscribeRestaurantBySlug,
  subscribeTableByLabel,
} from '../services/firestoreService';
import type {
  BrandAd,
  CartEntry,
  Category,
  DiningTable,
  Language,
  MenuItem,
  Order,
  Plan,
  Restaurant,
} from '../types/models';

const LANG_KEY = STORAGE_KEYS.lang;

function getOrCreateSessionId(slug: string, tableLabel: string): string {
  const key = STORAGE_KEYS.session(slug, tableLabel);
  const existing = localStorage.getItem(key);
  if (existing) return existing;
  const fresh = `sess_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  localStorage.setItem(key, fresh);
  return fresh;
}

export const CustomerMenuPage: React.FC = () => {
  const { restaurantSlug: rawSlug = '', tableLabel: rawTableLabel = 'T01' } = useParams();
  const restaurantSlug = useMemo(() => {
    try {
      return decodeURIComponent(rawSlug).trim().toLowerCase();
    } catch {
      return rawSlug.trim().toLowerCase();
    }
  }, [rawSlug]);
  const normalizedTableLabel = useMemo(
    () => normalizeTableCode(rawTableLabel) || 'T01',
    [rawTableLabel]
  );
  const navigate = useNavigate();
  const { dark, toggleDark } = useTheme();
  const { ensureAnonymousCustomer, firebaseUser, providerWarning } = useAuth();
  const isOnline = useOnlineStatus();
  const reduced = useReducedMotion();

  const initialCached = useMemo(
    () => (restaurantSlug ? readCustomerMenuCacheSync(restaurantSlug) : null),
    [restaurantSlug]
  );

  const [restaurant, setRestaurant] = useState<Restaurant | null | undefined>(() =>
    initialCached ? initialCached.restaurant : undefined
  );
  const [categories, setCategories] = useState<Category[]>(() =>
    initialCached ? initialCached.categories : []
  );
  const [menuItems, setMenuItems] = useState<MenuItem[]>(() =>
    initialCached ? initialCached.menuItems : []
  );
  const [tableDoc, setTableDoc] = useState<DiningTable | null>(() =>
    initialCached ? (initialCached.table ?? null) : null
  );
  const [plan, setPlan] = useState<Plan | null>(null);
  const [brandAds, setBrandAds] = useState<BrandAd[]>([]);
  const [sessionOrders, setSessionOrders] = useState<Order[]>([]);
  const [usingCachedMenu, setUsingCachedMenu] = useState<boolean>(
    () => !isOnline && Boolean(initialCached)
  );
  const [menuLoadError, setMenuLoadError] = useState<string | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);
  const liveLoadedRef = React.useRef(false);

  const [lang, setLang] = useState<Language>(() => {
    const saved = localStorage.getItem(LANG_KEY);
    return saved === 'ur' ? 'ur' : 'en';
  });
  const [search, setSearch] = useState('');
  const [activeCatId, setActiveCatId] = useState<string>('all');
  const [cartOpen, setCartOpen] = useState(false);
  const [optionItem, setOptionItem] = useState<MenuItem | null>(null);
  const [selectedVariant, setSelectedVariant] = useState<string>('');
  const [selectedAddons, setSelectedAddons] = useState<string[]>([]);
  const [itemNote, setItemNote] = useState('');
  const [kitchenNote, setKitchenNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const orderSubmissionKeyRef = React.useRef<{
    fingerprint: string;
    key: string;
  } | null>(null);

  const sessionId = useMemo(
    () => getOrCreateSessionId(restaurantSlug, normalizedTableLabel),
    [restaurantSlug, normalizedTableLabel]
  );

  const cartStorageKey = STORAGE_KEYS.cart(restaurantSlug, normalizedTableLabel);
  const [cart, setCart] = useState<CartEntry[]>(() => {
    try {
      const raw = localStorage.getItem(cartStorageKey);
      return raw ? (JSON.parse(raw) as CartEntry[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    localStorage.setItem(cartStorageKey, JSON.stringify(cart));
  }, [cart, cartStorageKey]);

  useEffect(() => {
    localStorage.setItem(LANG_KEY, lang);
  }, [lang]);

  useEffect(() => {
    void ensureAnonymousCustomer();
  }, [ensureAnonymousCustomer]);

  // Hydrate cached customer menu from Service Worker Cache Storage when offline or on slow/intermittent signal
  useEffect(() => {
    if (!restaurantSlug) return;
    let cancelled = false;

    const hydrateFromCache = async () => {
      const cached = await readCustomerMenuCache(restaurantSlug);
      if (cancelled || !cached || liveLoadedRef.current) return;
      setRestaurant((prev) => prev ?? cached.restaurant);
      setCategories((prev) => (prev.length > 0 ? prev : cached.categories));
      setMenuItems((prev) => (prev.length > 0 ? prev : cached.menuItems));
      setTableDoc((prev) => prev ?? (cached.table ?? null));
      setUsingCachedMenu(true);
      setMenuLoadError(null);
    };

    if (!isOnline) {
      void hydrateFromCache();
      const offlineMissTimer = window.setTimeout(() => {
        if (!cancelled && !liveLoadedRef.current && !initialCached) {
          setMenuLoadError('You appear to be offline and this menu is not cached on this phone yet.');
        }
      }, 1500);
      return () => {
        cancelled = true;
        window.clearTimeout(offlineMissTimer);
      };
    }

    const slowFallbackTimer = window.setTimeout(() => {
      if (!liveLoadedRef.current) {
        void hydrateFromCache();
      }
    }, 600);

    const loadTimeoutTimer = window.setTimeout(() => {
      if (!cancelled && !liveLoadedRef.current) {
        void readCustomerMenuCache(restaurantSlug).then((cached) => {
          if (cancelled || liveLoadedRef.current) return;
          if (cached) {
            setRestaurant((prev) => prev ?? cached.restaurant);
            setCategories((prev) => (prev.length > 0 ? prev : cached.categories));
            setMenuItems((prev) => (prev.length > 0 ? prev : cached.menuItems));
            setTableDoc((prev) => prev ?? (cached.table ?? null));
            setUsingCachedMenu(true);
          } else {
            setMenuLoadError(
              'Taking too long to connect to the menu server. Please check mobile signal and tap Retry.'
            );
          }
        });
      }
    }, 10000);

    return () => {
      cancelled = true;
      window.clearTimeout(slowFallbackTimer);
      window.clearTimeout(loadTimeoutTimer);
    };
  }, [restaurantSlug, isOnline, initialCached, retryNonce]);

  useEffect(() => {
    if (!restaurantSlug) {
      setRestaurant(null);
      return;
    }
    liveLoadedRef.current = false;
    setMenuLoadError(null);
    return subscribeRestaurantBySlug(
      restaurantSlug,
      (rest) => {
        if (rest === null && !navigator.onLine && initialCached) {
          return;
        }
        liveLoadedRef.current = true;
        setUsingCachedMenu(false);
        setMenuLoadError(null);
        setRestaurant(rest);
        if (rest && !localStorage.getItem(LANG_KEY)) {
          setLang(rest.defaultLang || 'en');
        }
      },
      (err) => {
        if (initialCached) {
          setRestaurant((prev) => prev ?? initialCached.restaurant);
          setCategories((prev) => (prev.length > 0 ? prev : initialCached.categories));
          setMenuItems((prev) => (prev.length > 0 ? prev : initialCached.menuItems));
          setUsingCachedMenu(true);
          return;
        }
        setMenuLoadError(
          err.message?.toLowerCase().includes('offline')
            ? 'Unable to reach the menu right now. Please check your internet connection.'
            : 'Unable to load this restaurant menu right now. Please tap Retry.'
        );
      }
    );
  }, [restaurantSlug, initialCached, retryNonce]);

  useEffect(() => {
    if (!restaurant?.id || restaurant.status !== 'active') return;
    const handleSubErr = () => {
      // Non-fatal fallback; menu stays readable from cache or live data
    };
    const u1 = subscribeCategories(restaurant.id, setCategories, handleSubErr);
    const u2 = subscribeMenuItems(restaurant.id, setMenuItems, handleSubErr);
    const u3 = subscribeTableByLabel(restaurant.id, normalizedTableLabel, setTableDoc, handleSubErr);
    const u4 = restaurant.planId ? subscribePlanById(restaurant.planId, setPlan) : () => {};
    return () => {
      u1();
      u2();
      u3();
      u4();
    };
  }, [restaurant?.id, restaurant?.status, restaurant?.planId, normalizedTableLabel]);

  const resolvedFeatures = useMemo(
    () => resolveRestaurantFeatures(plan, restaurant),
    [plan, restaurant]
  );

  useEffect(() => {
    if (!resolvedFeatures.showAds) {
      setBrandAds([]);
      return;
    }
    return subscribeActiveBrandAds(setBrandAds);
  }, [resolvedFeatures.showAds]);

  useEffect(() => {
    if (!restaurantSlug || !restaurant || restaurant.status !== 'active') return;
    if (categories.length === 0 && menuItems.length === 0) return;
    void writeCustomerMenuCache(
      restaurantSlug,
      {
        restaurant,
        categories,
        menuItems,
        table: tableDoc,
      },
      window.location.pathname
    );
  }, [restaurantSlug, restaurant, categories, menuItems, tableDoc]);

  useEffect(() => {
    if (!restaurant?.id || restaurant.status !== 'active' || !firebaseUser?.uid) return;
    return subscribeCustomerOrders(
      restaurant.id,
      firebaseUser.uid,
      (orders) => {
        const expectedTable = tableDoc?.label?.toUpperCase() || normalizedTableLabel;
        setSessionOrders(
          orders.filter(
            (o) =>
              o.tableLabel.trim().toUpperCase() === expectedTable && o.status !== 'completed'
          )
        );
      },
      () => {}
    );
  }, [restaurant?.id, restaurant?.status, firebaseUser?.uid, normalizedTableLabel, tableDoc?.label]);

  const visibleCategories = useMemo(
    () => categories.filter((c) => c.visible),
    [categories]
  );

  useEffect(() => {
    if (visibleCategories.length > 0 && activeCatId === 'all') {
      setActiveCatId(visibleCategories[0].id);
    }
  }, [visibleCategories, activeCatId]);

  const activeCategory = useMemo(
    () => visibleCategories.find((c) => c.id === activeCatId),
    [visibleCategories, activeCatId]
  );

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return menuItems.filter((item) => {
      if (q) {
        return (
          item.nameEn.toLowerCase().includes(q) ||
          item.nameUr.toLowerCase().includes(q) ||
          item.descriptionEn.toLowerCase().includes(q)
        );
      }
      if (!activeCategory) return true;
      if (activeCategory.nameEn.toLowerCase() === 'popular') {
        return item.popular;
      }
      return item.categoryId === activeCategory.id;
    });
  }, [menuItems, search, activeCategory]);

  const firstPopularId = useMemo(
    () => filteredItems.find((i) => i.popular && i.available)?.id ?? null,
    [filteredItems]
  );

  const isOrderingPaused =
    restaurant !== undefined &&
    restaurant !== null &&
    (restaurant.status !== 'active' ||
      !restaurant.orderingEnabled ||
      restaurant.subscriptionStatus === 'expired' ||
      restaurant.subscriptionStatus === 'suspended' ||
      Boolean(
        restaurant.graceUntilMs &&
          restaurant.graceUntilMs > 0 &&
          Date.now() > restaurant.graceUntilMs
      ));

  const addDirectItem = (item: MenuItem) => {
    if (!item.available || isOrderingPaused) return;
    if (item.variants.length > 0 || item.addons.length > 0) {
      setOptionItem(item);
      setSelectedVariant(item.variants[0]?.name || '');
      setSelectedAddons([]);
      setItemNote('');
      return;
    }
    const key = item.id;
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.key === key);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], qty: next[idx].qty + 1 };
        return next;
      }
      return [
        ...prev,
        {
          key,
          menuItemId: item.id,
          nameEn: item.nameEn,
          nameUr: item.nameUr,
          unitPrice: item.price,
          qty: 1,
          addons: [],
        },
      ];
    });
  };

  const confirmCustomItem = () => {
    if (!optionItem) return;
    const variantDelta =
      optionItem.variants.find((v) => v.name === selectedVariant)?.priceDelta ?? 0;
    const addonsTotal = selectedAddons.reduce(
      (s, aName) => s + (optionItem.addons.find((a) => a.name === aName)?.price ?? 0),
      0
    );
    const unitPrice = optionItem.price + variantDelta + addonsTotal;
    const key = `${optionItem.id}__${selectedVariant}__${selectedAddons.slice().sort().join(',')}__${itemNote.trim()}`;

    setCart((prev) => {
      const idx = prev.findIndex((c) => c.key === key);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], qty: next[idx].qty + 1 };
        return next;
      }
      return [
        ...prev,
        {
          key,
          menuItemId: optionItem.id,
          nameEn: optionItem.nameEn,
          nameUr: optionItem.nameUr,
          unitPrice,
          qty: 1,
          variant: selectedVariant || undefined,
          addons: selectedAddons,
          note: itemNote.trim() || undefined,
        },
      ];
    });
    setOptionItem(null);
  };

  const updateCartQty = (key: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) => (c.key === key ? { ...c, qty: c.qty + delta } : c))
        .filter((c) => c.qty > 0)
    );
  };

  const simpleQtyForItem = (itemId: string): number =>
    cart.filter((c) => c.menuItemId === itemId).reduce((s, c) => s + c.qty, 0);

  const totals = useMemo(() => {
    return calculateOrderTotals(
      cart.map((c) => ({ price: c.unitPrice, qty: c.qty })),
      restaurant?.taxRate ?? 16,
      restaurant?.serviceChargePercent ?? 0,
      0
    );
  }, [cart, restaurant?.taxRate, restaurant?.serviceChargePercent]);

  const totalCount = useMemo(() => cart.reduce((s, c) => s + c.qty, 0), [cart]);

  const displayTableLabel = tableDoc?.label || normalizedTableLabel;

  const handlePlaceOrder = async () => {
    if (!restaurant || restaurant.status !== 'active' || cart.length === 0 || submitting) return;
    if (cart.length > MAX_ORDER_LINE_ITEMS) {
      setSubmitError(t(lang, 'orderLineLimit'));
      return;
    }
    if (!isOnline) {
      setSubmitError(t(lang, 'offlineOrderBlocked'));
      return;
    }
    setSubmitError(null);
    setSubmitting(true);
    try {
      const user = await ensureAnonymousCustomer();
      if (!user) {
        throw new Error(
          providerWarning ||
            'Unable to start a guest ordering session on this browser. Please open in Chrome or Safari and try again.'
        );
      }
      const resolvedTable =
        tableDoc || (await resolveTableForOrder(restaurant.id, normalizedTableLabel));
      if (!resolvedTable) {
        throw new Error(
          `Table "${normalizedTableLabel}" is not active for ${restaurant.name}. Please scan the current table QR code or ask a waiter.`
        );
      }
      setTableDoc(resolvedTable);
      const orderItems = cart.map((c) => ({
        menuItemId: c.menuItemId,
        nameEn: c.nameEn,
        nameUr: c.nameUr,
        price: c.unitPrice,
        qty: c.qty,
        ...(c.variant ? { variant: c.variant } : {}),
        ...(c.addons.length > 0 ? { addons: c.addons } : {}),
        ...(c.note ? { note: c.note } : {}),
      }));
      const fingerprint = JSON.stringify({
        restaurantId: restaurant.id,
        tableId: resolvedTable.id,
        sessionId,
        items: orderItems,
        kitchenNote,
      });
      if (orderSubmissionKeyRef.current?.fingerprint !== fingerprint) {
        orderSubmissionKeyRef.current = { fingerprint, key: crypto.randomUUID() };
      }
      const idempotencyKey = orderSubmissionKeyRef.current.key;
      const orderId = await placeOrder({
        restaurantId: restaurant.id,
        tableId: resolvedTable.id,
        tableLabel: resolvedTable.label,
        sessionId,
        items: orderItems,
        kitchenNote,
        source: 'qr',
        orderType: 'dine_in',
        idempotencyKey,
      });
      orderSubmissionKeyRef.current = null;
      setCart([]);
      setKitchenNote('');
      setCartOpen(false);
      navigate(
        `/m/${encodeURIComponent(restaurantSlug)}/${encodeURIComponent(resolvedTable.label)}/order/${orderId}`
      );
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Could not place order.');
    } finally {
      setSubmitting(false);
    }
  };

  if (restaurant === undefined) {
    if (menuLoadError) {
      return (
        <div className="min-h-dvh bg-cream text-ink flex items-center justify-center">
          <div className="container-customer py-8">
            <div className="bg-card border border-hairline rounded-[6px] p-6 space-y-4 text-center">
              <div className="flex justify-center">
                <BrandLogo />
              </div>
              <h1 className="font-display text-xl font-semibold text-ink pt-2">
                Menu could not load
              </h1>
              <p className="text-sm text-muted">{menuLoadError}</p>
              <button
                type="button"
                onClick={() => {
                  setMenuLoadError(null);
                  setRetryNonce((n) => n + 1);
                }}
                className="btn-primary w-full sm:w-auto"
              >
                <RefreshCw className="w-4 h-4" />
                Retry loading menu
              </button>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="min-h-dvh bg-cream text-ink container-customer py-6 space-y-6">
        <div className="h-16 border border-hairline rounded-[6px] skeleton-shimmer" />
        <div className="h-11 border border-hairline rounded-[6px] skeleton-shimmer" />
        <div className="grid grid-cols-1 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-24 border border-hairline rounded-[6px] skeleton-shimmer" />
          ))}
        </div>
      </div>
    );
  }

  if (restaurant === null) {
    return (
      <div className="min-h-dvh bg-cream text-ink flex items-center justify-center">
        <div className="container-customer py-8">
          <div className="bg-card border border-hairline rounded-[6px] p-6 space-y-4 text-center">
            <div className="flex justify-center">
              <BrandLogo />
            </div>
            <h1 className="font-display text-xl font-semibold text-ink pt-2">
              Restaurant menu not found
            </h1>
            <p className="text-sm text-muted">
              No restaurant matches “{restaurantSlug}”. Check the QR code or restaurant URL.
            </p>
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="btn-secondary w-full sm:w-auto"
            >
              Go back
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (restaurant.status === 'suspended' || restaurant.status === 'paused') {
    return (
      <div className="min-h-dvh bg-cream text-ink flex flex-col">
        <OfflineBanner message={t(lang, 'offlineNotice')} />
        <main className="flex-1 flex items-center justify-center">
          <div className="container-customer py-8">
            <div className="bg-card border border-hairline rounded-[6px] p-6 sm:p-8 space-y-4 text-center">
              <div className="flex justify-center">
                <BrandLogo
                  title={restaurant.name}
                  tagline={restaurant.city}
                  logoUrl={restaurant.logoUrl}
                />
              </div>
              <div className="pt-2 border-t border-dashed border-hairline space-y-2">
                <h1 className="font-display text-xl font-semibold text-ink">
                  This menu is temporarily unavailable.
                </h1>
                <p className="text-sm text-muted">
                  Online QR ordering for {restaurant.name} is currently suspended. Please speak with a member of staff for assistance.
                </p>
              </div>
            </div>
          </div>
        </main>
        <CreditLine prefix="Powered by OrderWala" className="border-t border-hairline" />
      </div>
    );
  }

  const isRtl = lang === 'ur';

  return (
    <div dir={isRtl ? 'rtl' : 'ltr'} className="min-h-dvh bg-cream text-ink pb-28">
      <OfflineBanner
        message={usingCachedMenu ? t(lang, 'offlineCachedMenu') : t(lang, 'offlineNotice')}
      />

      {/* Header */}
      <header
        className="bg-card border-b border-hairline"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        <div className="container-customer py-4 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <BrandLogo
                title={restaurant.name}
                tagline={t(lang, 'brandTagline')}
                logoUrl={restaurant.logoUrl}
              />
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="min-h-[44px] px-3 py-2 border border-forest bg-forest text-white rounded-[6px] text-xs font-medium tabular-nums whitespace-nowrap inline-flex items-center">
                {t(lang, 'tableLabel')} {displayTableLabel}
              </span>
              <button
                type="button"
                onClick={() => setLang((l) => (l === 'en' ? 'ur' : 'en'))}
                className="btn-secondary px-3 text-xs"
                aria-label="Toggle language"
              >
                <Globe className="w-4 h-4 shrink-0" />
                {lang === 'en' ? 'اردو' : 'EN'}
              </button>
              <button
                type="button"
                onClick={toggleDark}
                aria-label={dark ? 'Light mode' : 'Dark mode'}
                className="btn-secondary min-w-[44px] px-0"
              >
                {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
            <span className="inline-flex items-center gap-1">
              <MapPin className="w-4 h-4 shrink-0" />
              {restaurant.address}, {restaurant.city}
            </span>
            {restaurant.ratingsEnabled &&
              typeof restaurant.ratingAvg === 'number' &&
              Number.isFinite(restaurant.ratingAvg) &&
              typeof restaurant.ratingCount === 'number' &&
              restaurant.ratingCount > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Star className="w-4 h-4 text-forest dark:text-kiwi shrink-0" />
                    {restaurant.ratingAvg.toFixed(1)} ({restaurant.ratingCount})
                  </span>
                </>
              )}
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Clock className="w-4 h-4 shrink-0" />
              {restaurant.openingHours}
            </span>
          </div>
        </div>
      </header>

      {/* Active Order Strip if customer already placed an order */}
      {sessionOrders.length > 0 && (
        <div className="bg-card border-b border-hairline">
          <div className="container-customer py-3 flex items-center justify-between gap-3">
            <div className="text-xs text-ink flex items-center gap-2 min-w-0">
              <Clock className="w-3.5 h-3.5 text-forest dark:text-kiwi shrink-0" aria-hidden="true" />
              <span className="truncate">
                {t(lang, 'tableSessionOrders')}: <strong className="tabular-nums">#{sessionOrders[0].orderNumber}</strong> ·{' '}
                <span className="capitalize">{sessionOrders[0].status}</span>
              </span>
            </div>
            <Link
              to={`/m/${encodeURIComponent(restaurantSlug)}/${encodeURIComponent(displayTableLabel)}/order/${sessionOrders[0].id}`}
              className="text-xs font-semibold text-forest dark:text-kiwi underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              {t(lang, 'openActiveOrder')}
            </Link>
          </div>
        </div>
      )}

      {/* Paused Banner */}
      {isOrderingPaused && (
        <div className="container-customer pt-4">
          <div className="bg-tomato/10 border border-tomato rounded-[6px] p-4 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-tomato shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h2 className="font-display font-semibold text-base text-ink">
                {t(lang, 'pausedTitle')}
              </h2>
              <p className="text-sm text-muted">{t(lang, 'pausedBody')}</p>
            </div>
          </div>
        </div>
      )}

      {providerWarning && (
        <div className="container-customer pt-4">
          <div className="bg-tomato/10 border border-tomato rounded-[6px] p-3 text-xs text-ink">
            {providerWarning}
          </div>
        </div>
      )}

      {/* Page Title Row (consistent title + primary control position) */}
      <div className="container-customer pt-6 space-y-4">
        <div className="flex flex-col gap-3">
          <h1 className="font-display text-2xl font-semibold text-ink">
            {t(lang, 'menuTitle')}
          </h1>
          <motion.div
            initial={reduced ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reduced ? 0 : 0.22, ease: EASE_OUT }}
            className="flex items-center w-full min-h-[44px] bg-card border border-hairline rounded-[6px] focus-within:border-forest dark:focus-within:border-kiwi focus-within:outline-2 focus-within:outline-forest dark:focus-within:outline-sunshine overflow-hidden transition-colors"
          >
            <span className="ps-3 pe-2 flex items-center justify-center text-muted shrink-0 pointer-events-none">
              <Search className="w-4 h-4" />
            </span>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t(lang, 'searchPlaceholder')}
              aria-label={t(lang, 'searchPlaceholder')}
              className="flex-1 min-w-0 min-h-[42px] bg-transparent pe-2 py-2 text-sm text-ink focus:outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label={t(lang, 'clearSearch')}
                className="min-h-[42px] min-w-[44px] inline-flex items-center justify-center text-muted hover:text-ink btn-press shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </motion.div>
        </div>
      </div>

      {/* Sticky Category Underline Tabs */}
      {!search && (
        <div className="sticky top-0 z-20 bg-cream/95 backdrop-blur-sm border-b border-hairline mt-4">
          <nav
            aria-label="Menu categories"
            className="container-customer flex items-center gap-6 overflow-x-auto"
          >
            {visibleCategories.map((cat) => {
              const active = cat.id === activeCatId;
              return (
                <motion.button
                  key={cat.id}
                  type="button"
                  whileTap={reduced ? undefined : { scale: 0.96 }}
                  transition={{ duration: reduced ? 0 : 0.12 }}
                  onClick={() => setActiveCatId(cat.id)}
                  className={`relative min-h-[44px] py-3 text-sm font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-forest ${
                    active ? 'text-ink font-semibold' : 'text-muted hover:text-ink'
                  }`}
                >
                  <span>{lang === 'ur' && cat.nameUr ? cat.nameUr : cat.nameEn}</span>
                  {active && (
                    <motion.span
                      layoutId="customer-cat-underline"
                      transition={
                        reduced
                          ? { duration: 0 }
                          : { type: 'spring', stiffness: 460, damping: 36 }
                      }
                      className="absolute bottom-0 inset-x-0 h-0.5 bg-forest dark:bg-sunshine"
                      aria-hidden="true"
                    />
                  )}
                </motion.button>
              );
            })}
          </nav>
        </div>
      )}

      {/* Printed Menu Cards */}
      <main className="container-customer py-6 space-y-6">
        {resolvedFeatures.showAds && brandAds.length > 0 && (
          <SponsoredAdBanner
            ads={brandAds}
            placement="menu_banner"
            lang={lang}
            hasAuthSession={Boolean(firebaseUser)}
          />
        )}
        {resolvedFeatures.showAds && <NetworkAdSlot />}

        {/* Chef's Specials / Featured Dishes Strip */}
        {!search && activeCatId === 'all' && (() => {
          const featured = menuItems
            .filter((m) => m.available && Boolean(m.imageUrl))
            .slice(0, 4);
          if (featured.length === 0) return null;
          return (
            <section aria-label={lang === 'ur' ? 'خصوصی پکوان' : "Chef's Specials"} className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-semibold text-ink">
                  {lang === 'ur' ? '✨ خصوصی پکوان' : "✨ Chef's Specials"}
                </h2>
                <span className="text-xs text-muted">
                  {lang === 'ur' ? 'تازہ تیار' : 'Freshly prepared'}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {featured.map((item) => {
                  const qty = simpleQtyForItem(item.id);
                  return (
                    <div
                      key={`feat-${item.id}`}
                      className="bg-card border border-hairline rounded-[8px] overflow-hidden flex flex-col justify-between"
                    >
                      <div className="relative">
                        <SafeImage
                          src={item.imageUrl}
                          alt={lang === 'ur' && item.nameUr ? item.nameUr : item.nameEn}
                          className="w-full h-24 sm:h-28"
                          zoomOnHover
                        />
                        {qty > 1 && (
                          <span
                            key={qty}
                            aria-hidden="true"
                            className="food-badge-pop absolute top-1 end-1 min-w-7 min-h-7 px-1.5 rounded-full bg-forest text-white text-[11px] font-semibold tabular-nums inline-flex items-center justify-center shadow-sm"
                          >
                            ×{qty}
                          </span>
                        )}
                      </div>
                      <div className="p-2.5 space-y-1.5 flex-1 flex flex-col justify-between">
                        <div>
                          <div className="text-xs font-semibold text-ink line-clamp-1">
                            {lang === 'ur' && item.nameUr ? item.nameUr : item.nameEn}
                          </div>
                          <div className="text-xs font-semibold text-forest dark:text-sunshine tabular-nums">
                            {formatRs(item.price)}
                          </div>
                        </div>
                        {!isOrderingPaused && (
                          <button
                            type="button"
                            onClick={() => addDirectItem(item)}
                            className="btn-secondary w-full min-h-[44px] text-[11px] font-semibold bg-cream"
                          >
                            {t(lang, 'add')}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })()}

        {filteredItems.length === 0 ? (
          <motion.div
            initial={reduced ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reduced ? 0 : 0.18, ease: EASE_OUT }}
            className="bg-card border border-hairline rounded-[6px] p-8 text-center space-y-3"
          >
            <p className="text-sm text-muted">{t(lang, 'noSearchMatches')}</p>
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="btn-secondary"
              >
                {t(lang, 'clearSearch')}
              </button>
            )}
          </motion.div>
        ) : (
          <motion.div layout className="grid grid-cols-1 gap-4 items-stretch">
            <AnimatePresence mode="popLayout">
              {filteredItems.map((item, idx) => {
                const qty = simpleQtyForItem(item.id);
                const isHighlightedFav = item.id === firstPopularId;
                const simpleCartEntry =
                  item.variants.length === 0 && item.addons.length === 0
                    ? cart.find((c) => c.key === item.id)
                    : undefined;

                return (
                  <motion.article
                    key={item.id}
                    layout="position"
                    whileHover={reduced ? undefined : { y: -3 }}
                    initial={reduced ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reduced ? undefined : { opacity: 0, scale: 0.98 }}
                    transition={{
                      duration: reduced ? 0 : 0.2,
                      delay: reduced ? 0 : Math.min(idx, 9) * 0.03,
                      ease: EASE_OUT,
                    }}
                    className={`card-lift h-full bg-card border border-hairline rounded-[6px] p-4 flex gap-3 justify-between transition-opacity ${
                      !item.available ? 'opacity-50' : ''
                    }`}
                  >
                    {item.imageUrl && (
                      <motion.div
                        whileHover={reduced ? undefined : { scale: 1.045 }}
                        transition={{ duration: reduced ? 0 : 0.2, ease: EASE_OUT }}
                        className="shrink-0 self-start overflow-hidden rounded-[6px]"
                      >
                      <div className="relative w-20 h-20 shrink-0">
                        <SafeImage
                          src={item.imageUrl}
                          alt={lang === 'ur' && item.nameUr ? item.nameUr : item.nameEn}
                          hideOnError
                          className="menu-food-image w-20 h-20 rounded-[6px] object-cover border border-hairline bg-cream"
                        />
                      </motion.div>
                          className="menu-food-image w-20 h-20 rounded-[6px] object-cover border border-hairline shrink-0 bg-cream"
                        />
                        {qty > 1 && (
                          <span
                            key={qty}
                            aria-hidden="true"
                            className="food-badge-pop absolute top-1 end-1 min-w-7 min-h-7 px-1.5 rounded-full bg-forest text-white text-[11px] font-semibold tabular-nums inline-flex items-center justify-center shadow-sm"
                          >
                            ×{qty}
                          </span>
                        )}
                      </div>
                    )}
                    <div className="flex-1 min-w-0 flex flex-col justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-baseline">
                          <h2 className="font-display font-semibold text-base text-ink truncate">
                            {lang === 'ur' && item.nameUr ? item.nameUr : item.nameEn}
                          </h2>
                          <span className="dotted-leader" aria-hidden="true" />
                          <span className="font-semibold text-sm sm:text-base text-ink tabular-nums shrink-0 text-end">
                            {formatRs(item.price)}
                          </span>
                        </div>

                        <p className="text-xs text-muted leading-relaxed line-clamp-2">
                          {lang === 'ur' && item.descriptionUr ? item.descriptionUr : item.descriptionEn}
                        </p>
                      </div>

                      <div className="flex items-center justify-between gap-3 pt-1">
                        <div className="text-xs min-w-0">
                          {item.popular && (
                            <span
                              className={
                                isHighlightedFav
                                  ? 'food-badge-pop bg-sunshine text-forest italic font-medium px-2 py-1 rounded-[4px] inline-block'
                                  : 'food-badge-pop italic text-forest dark:text-kiwi font-medium'
                              }
                            >
                              {t(lang, 'houseFavourite')}
                            </span>
                          )}
                        </div>

                        <AnimatePresence mode="wait" initial={false}>
                          {!item.available || isOrderingPaused ? (
                            <motion.button
                              key="disabled"
                              type="button"
                              disabled
                              className="btn-secondary text-xs cursor-not-allowed shrink-0"
                            >
                              {!item.available ? t(lang, 'unavailable') : t(lang, 'pausedTitle')}
                            </motion.button>
                          ) : simpleCartEntry ? (
                            <motion.div
                              key="stepper"
                              initial={reduced ? false : { opacity: 0, scale: 0.94 }}
                              animate={{ opacity: 1, scale: 1 }}
                              exit={reduced ? undefined : { opacity: 0, scale: 0.94 }}
                              transition={{ duration: reduced ? 0 : 0.14, ease: EASE_OUT }}
                              className="inline-flex items-center border border-forest rounded-[6px] overflow-hidden shrink-0"
                            >
                              <button
                                type="button"
                                onClick={() => updateCartQty(simpleCartEntry.key, -1)}
                                aria-label="Decrease quantity"
                                className="min-h-[44px] min-w-[44px] flex items-center justify-center text-ink hover:bg-cream btn-press"
                              >
                                <Minus className="w-4 h-4" />
                              </button>
                              <motion.span
                                key={simpleCartEntry.qty}
                                initial={reduced ? false : { opacity: 0.5, y: 4, scale: 0.9 }}
                                animate={{ opacity: 1, y: 0, scale: 1 }}
                                transition={{ duration: reduced ? 0 : 0.14 }}
                                className="px-2.5 text-sm font-semibold tabular-nums"
                              >
                                {simpleCartEntry.qty}
                              </motion.span>
                              <button
                                type="button"
                                onClick={() => updateCartQty(simpleCartEntry.key, 1)}
                                aria-label="Increase quantity"
                                className="min-h-[44px] min-w-[44px] flex items-center justify-center text-ink hover:bg-cream btn-press"
                              >
                                <Plus className="w-4 h-4" />
                              </button>
                            </motion.div>
                          ) : (
                            <motion.button
                              key="add"
                              initial={reduced ? false : { opacity: 0, scale: 0.94 }}
                              animate={{ opacity: 1, scale: 1 }}
                              exit={reduced ? undefined : { opacity: 0, scale: 0.94 }}
                              transition={{ duration: reduced ? 0 : 0.14, ease: EASE_OUT }}
                              type="button"
                              onClick={() => addDirectItem(item)}
                              className="btn-secondary bg-cream text-xs font-semibold hover:border-carrot hover:bg-carrot/10 shrink-0"
                            >
                              {qty > 0 ? `${t(lang, 'add')} (${qty})` : t(lang, 'add')}
                            </motion.button>
                          )}
                        </AnimatePresence>
                      </div>
                    </div>
                  </motion.article>
                );
              })}
            </AnimatePresence>
          </motion.div>
        )}

        {/* Restaurant Info & Opening Hours */}
        <section
          aria-label={lang === 'ur' ? 'ریسٹورنٹ کی معلومات' : 'Restaurant Information'}
          className="bg-card border border-hairline rounded-[8px] p-4 sm:p-5 space-y-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-dashed border-hairline pb-2.5">
            <h2 className="font-display text-base font-semibold text-ink">{restaurant.name}</h2>
            {restaurant.openingHours && (
              <span className="inline-flex items-center gap-1.5 text-xs text-forest dark:text-sunshine font-medium">
                <Clock className="w-3.5 h-3.5" />
                {restaurant.openingHours}
              </span>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-muted">
            {(restaurant.address || restaurant.city) && (
              <div>
                <span className="font-medium text-ink">
                  {lang === 'ur' ? 'پتہ: ' : 'Address: '}
                </span>
                {[restaurant.address, restaurant.city].filter(Boolean).join(', ')}
              </div>
            )}
            {restaurant.phone && (
              <div>
                <span className="font-medium text-ink">
                  {lang === 'ur' ? 'فون: ' : 'Phone: '}
                </span>
                <span dir="ltr" className="tabular-nums">{restaurant.phone}</span>
              </div>
            )}
          </div>
        </section>
      </main>

      <div className="container-customer mt-6 border-t border-hairline">
        <CreditLine prefix="Powered by OrderWala" />
      </div>

      {/* Sticky Bottom Cart Bar */}
      <AnimatePresence>
        {totalCount > 0 && !isOrderingPaused && (
          <motion.div
            initial={reduced ? false : { opacity: 0, y: 56 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduced ? undefined : { opacity: 0, y: 56 }}
            transition={{ duration: reduced ? 0 : 0.22, ease: EASE_OUT }}
            className="fixed bottom-0 inset-x-0 z-30 bg-card border-t border-hairline pt-3"
            style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
          >
            <div className="container-customer flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <motion.div
                  key={totalCount}
                  initial={reduced ? false : { scale: 1.15 }}
                  animate={{ scale: 1 }}
                  transition={{ duration: reduced ? 0 : 0.2, ease: EASE_OUT }}
                  className="shrink-0"
                >
                  <ShoppingBag className="w-5 h-5 text-forest dark:text-kiwi" />
                </motion.div>
                <div className="text-sm truncate">
                  <span className="font-semibold tabular-nums">{totalCount}</span>{' '}
                  <span className="text-muted">
                    {totalCount === 1 ? t(lang, 'itemSingle') : t(lang, 'itemsCount')}
                  </span>
                  <span className="mx-2 text-muted" aria-hidden="true">
                    ·
                  </span>
                  <motion.span
                    key={totals.total}
                    initial={reduced ? false : { opacity: 0.7, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: reduced ? 0 : 0.18 }}
                    className="inline-block font-display font-semibold text-base text-carrot tabular-nums"
                  >
                    {formatRs(totals.total)}
                  </motion.span>
                </div>
              </div>
              <motion.button
                type="button"
                whileTap={reduced ? undefined : { scale: 0.96 }}
                onClick={() => setCartOpen(true)}
                className="btn-primary font-semibold whitespace-nowrap shrink-0"
              >
                {t(lang, 'viewOrder')}
              </motion.button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Variant & Add-on Sheet */}
      <BottomSheetModal
        open={Boolean(optionItem)}
        onClose={() => setOptionItem(null)}
        ariaLabel={optionItem ? (lang === 'ur' && optionItem.nameUr ? optionItem.nameUr : optionItem.nameEn) : 'Dish options'}
        maxWidthClass="sm:max-w-[480px]"
      >
        {optionItem && (
          <div dir={isRtl ? 'rtl' : 'ltr'} className="flex flex-col max-h-[88dvh]">
            <div className="px-4 pt-2 pb-3 border-b border-dashed border-hairline flex items-start justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                {optionItem.imageUrl && (
                  <SafeImage
                    src={optionItem.imageUrl}
                    alt={lang === 'ur' && optionItem.nameUr ? optionItem.nameUr : optionItem.nameEn}
                    hideOnError
                    className="w-14 h-14 rounded-[6px] object-cover border border-hairline shrink-0 bg-cream"
                  />
                )}
                <div className="min-w-0">
                  <h3 className="font-display text-lg font-semibold text-ink truncate">
                    {lang === 'ur' && optionItem.nameUr ? optionItem.nameUr : optionItem.nameEn}
                  </h3>
                  <p className="text-xs text-muted tabular-nums">{formatRs(optionItem.price)}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOptionItem(null)}
                aria-label="Close options"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center text-muted hover:text-ink btn-press"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="px-4 py-4 space-y-4 overflow-y-auto flex-1">
              {optionItem.variants.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-ink">{t(lang, 'selectOptions')}</div>
                  <div className="space-y-2">
                    {optionItem.variants.map((v) => (
                      <label
                        key={v.name}
                        className={`min-h-[44px] px-3 py-2 border rounded-[6px] flex items-center justify-between cursor-pointer text-sm ${
                          selectedVariant === v.name
                            ? 'border-forest bg-cream font-medium'
                            : 'border-hairline'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <input
                            type="radio"
                            name="variant"
                            checked={selectedVariant === v.name}
                            onChange={() => setSelectedVariant(v.name)}
                          />
                          {v.name}
                        </span>
                        <span className="tabular-nums text-xs text-muted text-end">
                          {v.priceDelta > 0 ? `+${formatRs(v.priceDelta)}` : 'Included'}
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {optionItem.addons.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-ink">{t(lang, 'addonsLabel')}</div>
                  <div className="space-y-2">
                    {optionItem.addons.map((a) => {
                      const checked = selectedAddons.includes(a.name);
                      return (
                        <label
                          key={a.name}
                          className="min-h-[44px] px-3 py-2 border border-hairline rounded-[6px] flex items-center justify-between cursor-pointer text-sm"
                        >
                          <span className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setSelectedAddons((prev) =>
                                  checked ? prev.filter((x) => x !== a.name) : [...prev, a.name]
                                )
                              }
                            />
                            {a.name}
                          </span>
                          <span className="tabular-nums text-xs text-muted text-end">
                            +{formatRs(a.price)}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="space-y-1">
                <label htmlFor="dish-note" className="block text-xs font-semibold text-ink">
                  {t(lang, 'itemNoteLabel')}
                </label>
                <input
                  id="dish-note"
                  type="text"
                  maxLength={140}
                  value={itemNote}
                  onChange={(e) => setItemNote(e.target.value)}
                  placeholder="e.g. Less oil, no onion"
                  className="input-field"
                />
              </div>
            </div>

            <div
              className="px-4 pt-3 border-t border-hairline bg-card shrink-0"
              style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
            >
              <button type="button" onClick={confirmCustomItem} className="btn-primary w-full font-semibold">
                {t(lang, 'addToOrder')}
              </button>
            </div>
          </div>
        )}
      </BottomSheetModal>

      {/* Bottom Sheet Cart Drawer */}
      <BottomSheetModal
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        ariaLabel={t(lang, 'yourOrder')}
        maxWidthClass="sm:max-w-[480px]"
      >
        <div dir={isRtl ? 'rtl' : 'ltr'} className="flex flex-col max-h-[88dvh]">
          <div className="px-4 pt-2 pb-3 flex items-center justify-between border-b border-dashed border-hairline shrink-0">
            <div>
              <h2 className="font-display text-xl font-semibold text-ink">
                {t(lang, 'yourOrder')}
              </h2>
              <p className="text-xs text-muted">
                {t(lang, 'tableLabel')} {displayTableLabel} · {restaurant.name}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCartOpen(false)}
              aria-label="Close order sheet"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center text-muted hover:text-ink btn-press"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {cart.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <p className="font-medium text-sm text-ink">{t(lang, 'emptyCartTitle')}</p>
              <p className="text-xs text-muted">{t(lang, 'emptyCartBody')}</p>
            </div>
          ) : (
            <>
              <div className="px-4 py-4 space-y-4 overflow-y-auto flex-1">
                <motion.ul layout className="space-y-3">
                  <AnimatePresence initial={false}>
                    {cart.map((entry) => (
                    <motion.li
                      key={entry.key}
                      layout
                      initial={reduced ? false : { opacity: 0, x: isRtl ? -12 : 12 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={reduced ? undefined : { opacity: 0, x: isRtl ? -12 : 12 }}
                      transition={{ duration: reduced ? 0 : 0.16, ease: EASE_OUT }}
                      className="flex items-center justify-between gap-3 text-sm pb-2 border-b border-dotted border-hairline"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="font-medium text-ink truncate">
                          {lang === 'ur' && entry.nameUr ? entry.nameUr : entry.nameEn}
                          {entry.variant ? ` (${entry.variant})` : ''}
                        </div>
                        {entry.addons.length > 0 && (
                          <div className="text-xs text-muted">+ {entry.addons.join(', ')}</div>
                        )}
                        {entry.note && (
                          <div className="text-xs italic text-muted">{entry.note}</div>
                        )}
                        <div className="text-xs text-muted tabular-nums">
                          {formatRs(entry.unitPrice * entry.qty)}
                        </div>
                      </div>

                      <div className="inline-flex items-center border border-hairline rounded-[6px] shrink-0">
                        <button
                          type="button"
                          onClick={() => updateCartQty(entry.key, -1)}
                          aria-label="Remove one"
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center hover:bg-cream btn-press"
                        >
                          <Minus className="w-4 h-4" />
                        </button>
                        <motion.span
                          key={entry.qty}
                          initial={reduced ? false : { opacity: 0.5, y: 4, scale: 0.9 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          transition={{ duration: reduced ? 0 : 0.14 }}
                          className="px-2.5 text-sm font-semibold tabular-nums"
                        >
                          {entry.qty}
                        </motion.span>
                        <button
                          type="button"
                          onClick={() => updateCartQty(entry.key, 1)}
                          aria-label="Add one"
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center hover:bg-cream btn-press"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>
                    </motion.li>
                    ))}
                  </AnimatePresence>
                </motion.ul>

                <div className="space-y-1">
                  <label htmlFor="kitchen-note" className="block text-xs font-medium text-ink">
                    {t(lang, 'kitchenNoteLabel')}
                  </label>
                  <textarea
                    id="kitchen-note"
                    rows={2}
                    maxLength={250}
                    value={kitchenNote}
                    onChange={(e) => setKitchenNote(e.target.value)}
                    placeholder={t(lang, 'kitchenNotePlaceholder')}
                    className="input-field py-2"
                  />
                  <div className="text-xs text-muted text-end tabular-nums">
                    {kitchenNote.length}/250
                  </div>
                </div>

                <div className="pt-3 receipt-dashed space-y-2 text-sm">
                  <div className="flex justify-between text-muted">
                    <span>{t(lang, 'subtotal')}</span>
                    <span className="tabular-nums text-end">{formatRs(totals.subtotal)}</span>
                  </div>
                  <div className="flex justify-between text-muted">
                    <span>
                      {t(lang, 'salesTax')} ({restaurant.taxRate}%)
                    </span>
                    <span className="tabular-nums text-end">{formatRs(totals.tax)}</span>
                  </div>
                  {totals.serviceCharge > 0 && (
                    <div className="flex justify-between text-muted">
                      <span>
                        {t(lang, 'serviceCharge')} ({restaurant.serviceChargePercent}%)
                      </span>
                      <span className="tabular-nums text-end">{formatRs(totals.serviceCharge)}</span>
                    </div>
                  )}
                  <div className="pt-2 receipt-dashed flex items-baseline justify-between font-display font-semibold">
                    <span className="text-base text-ink">{t(lang, 'total')}</span>
                    <span className="text-xl text-carrot tabular-nums text-end">
                      {formatRs(totals.total)}
                    </span>
                  </div>
                </div>

                {submitError && (
                  <div role="alert" className="border border-tomato bg-tomato/10 rounded-[6px] p-3 text-xs text-ink">
                    {submitError}
                  </div>
                )}
              </div>

              <div
                className="px-4 pt-3 border-t border-hairline bg-card space-y-2 shrink-0"
                style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
              >
                <motion.button
                  type="button"
                  whileTap={reduced || submitting ? undefined : { scale: 0.985 }}
                  disabled={submitting}
                  onClick={() => void handlePlaceOrder()}
                  className="btn-primary w-full font-semibold"
                >
                  {submitting ? t(lang, 'placingOrder') : t(lang, 'placeOrder')}
                </motion.button>
                <p className="text-center text-xs text-muted">{t(lang, 'payAtRestaurant')}</p>
              </div>
            </>
          )}
        </div>
      </BottomSheetModal>
    </div>
  );
};
