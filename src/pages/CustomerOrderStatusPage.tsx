import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowLeft, BellRing, Check, Moon, Plus, ReceiptText, Star, Sun } from 'lucide-react';
import { BrandLogo } from '../components/shared/BrandLogo';
import { PlayWhileYouWaitSection } from '../components/games/PlayWhileYouWaitSection';
import { EASE_OUT } from '../components/shared/MotionPrimitives';
import { NetworkAdSlot } from '../components/shared/NetworkAdSlot';
import { OfflineBanner } from '../components/shared/OfflineBanner';
import { ReceiptCard } from '../components/shared/ReceiptCard';
import { SponsoredAdBanner } from '../components/shared/SponsoredAdBanner';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { resolveRestaurantFeatures } from '../lib/features';
import { t } from '../lib/i18n';
import { STORAGE_KEYS } from '../lib/mock';
import { formatRs } from '../lib/pricing';
import { normalizeTableCode } from '../lib/qrUrl';
import {
  createServiceRequest,
  submitOrderRating,
  subscribeActiveBrandAds,
  subscribeCustomerOrders,
  subscribeOrderById,
  subscribePlanById,
  subscribeRestaurantBySlug,
  timestampToMillis,
} from '../services/firestoreService';
import type { BrandAd, Language, Order, Plan, Restaurant } from '../types/models';

const LANG_KEY = STORAGE_KEYS.lang;

export const CustomerOrderStatusPage: React.FC = () => {
  const { restaurantSlug: rawSlug = '', tableLabel: rawTableLabel = 'T01', orderId = '' } = useParams();
  const restaurantSlug = useMemo(() => {
    try {
      return decodeURIComponent(rawSlug).trim().toLowerCase();
    } catch {
      return rawSlug.trim().toLowerCase();
    }
  }, [rawSlug]);
  const tableLabel = useMemo(
    () => normalizeTableCode(rawTableLabel) || 'T01',
    [rawTableLabel]
  );
  const { dark, toggleDark } = useTheme();
  const { ensureAnonymousCustomer, firebaseUser, loading: authLoading } = useAuth();
  const reduced = useReducedMotion();

  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [brandAds, setBrandAds] = useState<BrandAd[]>([]);
  const [order, setOrder] = useState<Order | null | undefined>(undefined);
  const [orderError, setOrderError] = useState<string | null>(null);
  const [sessionOrders, setSessionOrders] = useState<Order[]>([]);
  const [nowMs, setNowMs] = useState(Date.now());
  const [serviceNotice, setServiceNotice] = useState<string | null>(null);
  const [serviceError, setServiceError] = useState<string | null>(null);
  const [rating, setRating] = useState(5);
  const [ratingComment, setRatingComment] = useState('');
  const [ratingBusy, setRatingBusy] = useState(false);
  const [celebrateReady, setCelebrateReady] = useState(false);
  const celebratedRef = useRef(false);

  const [lang, setLang] = useState<Language>(() =>
    localStorage.getItem(LANG_KEY) === 'ur' ? 'ur' : 'en'
  );

  useEffect(() => {
    void ensureAnonymousCustomer();
  }, [ensureAnonymousCustomer]);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!restaurantSlug) return;
    return subscribeRestaurantBySlug(restaurantSlug, setRestaurant, () => {});
  }, [restaurantSlug]);

  useEffect(() => {
    if (!restaurant?.planId) return;
    return subscribePlanById(restaurant.planId, setPlan);
  }, [restaurant?.planId]);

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
    if (!orderId) {
      setOrder(null);
      return;
    }
    if (authLoading) return;
    if (!firebaseUser?.uid) {
      setOrderError(
        'Guest session is unavailable on this browser. Return to the menu in Chrome or Safari to track your order.'
      );
      setOrder(null);
      return;
    }
    setOrderError(null);
    return subscribeOrderById(
      orderId,
      setOrder,
      () => {
        setOrderError(
          'This order belongs to a different phone/browser session or could not be loaded.'
        );
        setOrder(null);
      }
    );
  }, [orderId, firebaseUser?.uid, authLoading]);

  useEffect(() => {
    if (!restaurant?.id || !firebaseUser?.uid) return;
    return subscribeCustomerOrders(
      restaurant.id,
      firebaseUser.uid,
      (list) => {
        setSessionOrders(
          list.filter(
            (o) =>
              o.tableLabel.trim().toUpperCase() === tableLabel && o.status !== 'cancelled'
          )
        );
      },
      () => {}
    );
  }, [restaurant?.id, firebaseUser?.uid, tableLabel]);

  // Trigger a crisp 1-time celebration animation when status hits 'ready'
  useEffect(() => {
    if (order?.status === 'ready' && !celebratedRef.current) {
      celebratedRef.current = true;
      setCelebrateReady(true);
    }
  }, [order?.status]);

  const elapsedFormatted = useMemo(() => {
    if (!order?.createdAt) return '00:00';
    const diffSec = Math.max(0, Math.floor((nowMs - timestampToMillis(order.createdAt)) / 1000));
    const mins = Math.floor(diffSec / 60);
    const secs = diffSec % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }, [order?.createdAt, nowMs]);

  const handleServiceAction = async (type: 'call_waiter' | 'request_bill') => {
    if (!restaurant || !order) return;
    setServiceError(null);
    try {
      await createServiceRequest({
        restaurantId: restaurant.id,
        tableId: order.tableId,
        tableLabel: order.tableLabel,
        sessionId: order.sessionId,
        type,
      });
      setServiceNotice(t(lang, 'requestSent'));
      window.setTimeout(() => setServiceNotice(null), 4000);
    } catch (err) {
      setServiceError(err instanceof Error ? err.message : 'Unable to send service request.');
    }
  };

  const handleRatingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order) return;
    setServiceError(null);
    setRatingBusy(true);
    try {
      await submitOrderRating(order.id, rating, ratingComment);
    } catch (err) {
      setServiceError(err instanceof Error ? err.message : 'Unable to submit rating.');
    } finally {
      setRatingBusy(false);
    }
  };

  if (order === undefined) {
    return (
      <div className="min-h-dvh bg-cream text-ink container-customer py-6 space-y-4">
        <div className="h-12 border border-hairline rounded-[6px] skeleton-shimmer" />
        <div className="h-64 border border-hairline rounded-[6px] skeleton-shimmer" />
      </div>
    );
  }

  if (order === null) {
    return (
      <div className="min-h-dvh bg-cream text-ink flex items-center justify-center">
        <div className="container-customer py-8">
          <div className="bg-card border border-hairline rounded-[6px] p-6 text-center space-y-4">
            <div className="flex justify-center">
              <BrandLogo />
            </div>
            <p className="text-sm text-muted">{orderError || 'Order not found.'}</p>
            <Link
              to={`/m/${encodeURIComponent(restaurantSlug)}/${encodeURIComponent(tableLabel)}`}
              className="btn-primary w-full sm:w-auto"
            >
              Back to menu
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const steps: { key: Order['status']; label: string }[] = [
    { key: 'received', label: t(lang, 'stepReceived') },
    { key: 'preparing', label: t(lang, 'stepPreparing') },
    { key: 'ready', label: t(lang, 'stepReady') },
    { key: 'served', label: t(lang, 'stepServed') },
  ];
  const orderFlow = ['received', 'preparing', 'ready', 'served', 'completed'];
  const currentIdx = Math.max(0, orderFlow.indexOf(order.status));
  const progressFraction =
    order.status === 'completed' ? 1 : Math.min(1, (currentIdx + 1) / steps.length);

  const sessionTotal = sessionOrders.reduce((s, o) => s + o.total, 0);
  const isRtl = lang === 'ur';

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className="min-h-dvh bg-cream text-ink pb-12"
      style={{ paddingBottom: 'max(3rem, env(safe-area-inset-bottom))' }}
    >
      <OfflineBanner message={t(lang, 'offlineNotice')} />

      <header
        className="bg-card border-b border-hairline"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        <div className="container-customer py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Link
              to={`/m/${restaurantSlug}/${tableLabel.toUpperCase()}`}
              aria-label="Back to menu"
              className="btn-secondary min-w-[44px] px-0 shrink-0"
            >
              <ArrowLeft className="w-4 h-4 rtl:rotate-180" />
            </Link>
            <BrandLogo
              compact
              title={restaurant?.name || 'OrderWala'}
              tagline={`${t(lang, 'tableLabel')} ${order.tableLabel}`}
              logoUrl={restaurant?.logoUrl}
            />
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setLang((l) => (l === 'en' ? 'ur' : 'en'))}
              className="btn-secondary px-3 text-xs"
            >
              {lang === 'en' ? 'اردو' : 'EN'}
            </button>
            <button
              type="button"
              onClick={toggleDark}
              aria-label="Toggle dark mode"
              className="btn-secondary min-w-[44px] px-0"
            >
              {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      <main className="container-customer py-6 space-y-6">
        {/* Elapsed Timer + Tracker Card */}
        <motion.section
          initial={reduced ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reduced ? 0 : 0.2, ease: EASE_OUT }}
          className="bg-card border border-hairline rounded-[6px] p-4 sm:p-6 space-y-4"
        >
          <div className="flex items-baseline justify-between border-b border-dashed border-hairline pb-3 gap-2">
            <div className="text-sm font-medium text-ink tabular-nums">
              {t(lang, 'orderNumber')} #{order.orderNumber} · {t(lang, 'tableLabel')} {order.tableLabel}
            </div>
            <div className="text-xs text-muted tabular-nums text-end">
              {t(lang, 'estimatedWait')}: ~{restaurant?.targetPrepTimeMin || 15} {t(lang, 'minutesShort')}
            </div>
          </div>

          <div className="text-center py-2 space-y-1">
            <div className="text-xs text-muted">{t(lang, 'elapsedTime')}</div>
            <div
              dir="ltr"
              className="font-display text-5xl font-semibold text-ink tabular-nums tracking-tight"
            >
              {elapsedFormatted}
            </div>
          </div>

          {order.status === 'cancelled' ? (
            <div className="border border-tomato bg-tomato/10 rounded-[6px] p-4 text-sm text-ink text-center">
              {t(lang, 'cancelledBanner')}
              {order.cancelReason && (
                <div className="text-xs text-muted mt-1">{order.cancelReason}</div>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {/* Smooth GPU Progress Track (mirrors cleanly in RTL via origin-right) */}
              <div className="h-1.5 w-full bg-cream border border-hairline rounded-[4px] overflow-hidden">
                <motion.div
                  initial={reduced ? false : { scaleX: 0 }}
                  animate={{ scaleX: progressFraction }}
                  transition={{ duration: reduced ? 0 : 0.35, ease: EASE_OUT }}
                  className="h-full w-full bg-forest dark:bg-kiwi origin-left rtl:origin-right"
                />
              </div>

              <ol className="grid grid-cols-2 gap-2" aria-label="Order progress">
                {steps.map((step, idx) => {
                  const isCurrent =
                    idx === currentIdx || (order.status === 'completed' && idx === 3);
                  const isDone = idx < currentIdx || order.status === 'completed';
                  const isReadyNow = step.key === 'ready' && isCurrent && celebrateReady;
                  return (
                    <motion.li
                      key={step.key}
                      aria-current={isCurrent ? 'step' : undefined}
                      animate={
                        isReadyNow && !reduced
                          ? { scale: [0.95, 1.04, 1] }
                          : undefined
                      }
                      transition={{ duration: 0.35, ease: EASE_OUT }}
                      className={`min-h-[44px] rounded-[6px] border px-3 py-2 text-xs font-medium flex items-center gap-2 transition-colors duration-200 ${
                        isCurrent
                          ? 'bg-sunshine text-forest border-forest font-semibold pulse-alert-subtle'
                          : isDone
                          ? 'bg-kiwi/25 border-forest text-ink'
                          : 'bg-cream border-hairline text-muted'
                      }`}
                    >
                      {isDone || isReadyNow ? (
                        <Check className="w-4 h-4 shrink-0" />
                      ) : (
                        <span className="text-[11px] font-semibold tabular-nums shrink-0 opacity-75">
                          {idx + 1}.
                        </span>
                      )}
                      <span className="leading-tight">{step.label}</span>
                    </motion.li>
                  );
                })}
              </ol>
            </div>
          )}
        </motion.section>

        {/* Play While You Wait Mini-Games */}
        <PlayWhileYouWaitSection order={order} restaurant={restaurant} />

        {/* Receipt Card */}
        <ReceiptCard
          title={`${t(lang, 'orderNumber')} #${order.orderNumber}`}
          subtitle={`${t(lang, 'tableLabel')} ${order.tableLabel}`}
          items={order.items}
          subtotal={order.subtotal}
          tax={order.tax}
          taxRate={restaurant?.taxRate ?? 16}
          serviceCharge={order.serviceCharge}
          discount={order.discount}
          total={order.total}
          kitchenNote={order.kitchenNote}
          footerText={restaurant?.receiptFooter || t(lang, 'payAtRestaurant')}
          lang={lang}
        />

        {/* Table Session Summary */}
        {sessionOrders.length > 1 && (
          <div className="bg-card border border-hairline rounded-[6px] p-4 flex items-center justify-between text-sm">
            <span className="text-muted">
              {t(lang, 'tableSessionOrders')} ({sessionOrders.length})
            </span>
            <span className="font-semibold text-carrot tabular-nums text-end">
              {formatRs(sessionTotal)}
            </span>
          </div>
        )}

        {serviceError && (
          <div role="alert" className="bg-tomato/10 border border-tomato rounded-[6px] p-3 text-sm text-ink text-center">
            {serviceError}
          </div>
        )}

        {serviceNotice && (
          <div role="status" className="bg-kiwi/25 border border-forest rounded-[6px] p-3 text-sm text-ink text-center">
            {serviceNotice}
          </div>
        )}

        {/* Action Buttons */}
        <div className="grid grid-cols-1 gap-3">
          <Link
            to={`/m/${restaurantSlug}/${tableLabel.toUpperCase()}`}
            className="btn-primary w-full"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>{lang === 'ur' ? t(lang, 'addMoreItems') : 'Back to menu · Order more'}</span>
          </Link>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => void handleServiceAction('call_waiter')}
              className="btn-secondary w-full"
            >
              <BellRing className="w-4 h-4 shrink-0" />
              {t(lang, 'callWaiter')}
            </button>
            <button
              type="button"
              onClick={() => void handleServiceAction('request_bill')}
              className="btn-secondary w-full hover:border-carrot"
            >
              <ReceiptText className="w-4 h-4 shrink-0" />
              {t(lang, 'requestBill')}
            </button>
          </div>
        </div>

        {/* Rating Prompt after Served */}
        {restaurant?.ratingsEnabled && (order.status === 'served' || order.status === 'completed') && (
          <section className="bg-card border border-hairline rounded-[6px] p-4 sm:p-6 space-y-3">
            <h2 className="font-display text-lg font-semibold text-ink">
              {t(lang, 'ratePrompt')}
            </h2>
            {order.rating ? (
              <p className="text-sm text-forest dark:text-kiwi font-medium">
                {t(lang, 'rateThanks')} ({order.rating}/5)
              </p>
            ) : (
              <form onSubmit={handleRatingSubmit} className="space-y-3">
                <div className="flex items-center gap-2">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setRating(n)}
                      aria-label={`Rate ${n} stars`}
                      className={`min-h-[44px] min-w-[44px] border rounded-[6px] inline-flex items-center justify-center btn-press ${
                        n <= rating
                          ? 'border-forest bg-forest text-white'
                          : 'border-hairline bg-cream text-muted'
                      }`}
                    >
                      <Star className="w-4 h-4" />
                    </button>
                  ))}
                </div>
                <textarea
                  rows={2}
                  maxLength={300}
                  value={ratingComment}
                  onChange={(e) => setRatingComment(e.target.value)}
                  placeholder="Optional feedback..."
                  className="input-field py-2"
                />
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={ratingBusy}
                    className="btn-primary w-full sm:w-auto"
                  >
                    {t(lang, 'rateSubmit')}
                  </button>
                </div>
              </form>
            )}
          </section>
        )}
        {/* Free Plan Sponsor Banner & Network Ad Slot */}
        {resolvedFeatures.showAds && brandAds.length > 0 && (
          <SponsoredAdBanner
            ads={brandAds}
            placement="order_status"
            lang={lang}
            hasAuthSession={Boolean(firebaseUser)}
          />
        )}
        {resolvedFeatures.showAds && <NetworkAdSlot />}
      </main>
    </div>
  );
};
