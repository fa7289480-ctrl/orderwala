import React, { useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Award,
  BarChart3,
  Bike,
  Building2,
  CalendarClock,
  ChefHat,
  ChevronRight,
  ClipboardList,
  Clock,
  CreditCard,
  LayoutDashboard,
  Lock,
  LogOut,
  MailCheck,
  Menu as MenuIcon,
  Moon,
  MoreHorizontal,
  PackageCheck,
  QrCode,
  ReceiptText,
  Settings,
  Sliders,
  Sun,
  Users,
  UtensilsCrossed,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { useUnsavedChanges } from '../../context/UnsavedChangesContext';
import { PLATFORM_NAME } from '../../lib/mock';
import type { UserRole } from '../../types/models';
import { BrandLogo } from '../shared/BrandLogo';
import { BottomSheetModal, RouteTransition } from '../shared/MotionPrimitives';
import { OfflineBanner } from '../shared/OfflineBanner';
import { PWAInstallButton } from '../shared/PWAInstallButton';

export interface NavEntry {
  key: string;
  label: string;
  shortLabel?: string;
  to: string;
  matchPrefixes: string[];
  icon: LucideIcon;
}

export function getRoleNavItems(role: UserRole): NavEntry[] {
  switch (role) {
    case 'owner':
      return [
        {
          key: 'dashboard',
          label: 'Dashboard',
          shortLabel: 'Home',
          to: '/admin/dashboard',
          matchPrefixes: ['/admin/dashboard'],
          icon: LayoutDashboard,
        },
        {
          key: 'orders',
          label: 'Orders',
          to: '/admin/orders',
          matchPrefixes: ['/admin/orders'],
          icon: ClipboardList,
        },
        {
          key: 'menu',
          label: 'Menu',
          to: '/admin/menu',
          matchPrefixes: ['/admin/menu'],
          icon: UtensilsCrossed,
        },
        {
          key: 'tables',
          label: 'Tables & QR',
          shortLabel: 'Tables',
          to: '/admin/tables',
          matchPrefixes: ['/admin/tables'],
          icon: QrCode,
        },
        {
          key: 'staff',
          label: 'Staff',
          to: '/admin/staff',
          matchPrefixes: ['/admin/staff'],
          icon: Users,
        },
        {
          key: 'inventory',
          label: 'Inventory',
          to: '/admin/inventory',
          matchPrefixes: ['/admin/inventory'],
          icon: PackageCheck,
        },
        {
          key: 'delivery',
          label: 'Delivery',
          to: '/admin/delivery',
          matchPrefixes: ['/admin/delivery'],
          icon: Bike,
        },
        {
          key: 'reservations',
          label: 'Reservations',
          to: '/admin/reservations',
          matchPrefixes: ['/admin/reservations'],
          icon: CalendarClock,
        },
        {
          key: 'expenses',
          label: 'Expenses',
          to: '/admin/expenses',
          matchPrefixes: ['/admin/expenses'],
          icon: Wallet,
        },
        {
          key: 'shifts',
          label: 'Shifts & Cash',
          to: '/admin/shifts',
          matchPrefixes: ['/admin/shifts'],
          icon: Clock,
        },
        {
          key: 'loyalty',
          label: 'Loyalty',
          to: '/admin/loyalty',
          matchPrefixes: ['/admin/loyalty'],
          icon: Award,
        },
        {
          key: 'reports',
          label: 'Reports',
          to: '/admin/reports',
          matchPrefixes: ['/admin/reports'],
          icon: BarChart3,
        },
        {
          key: 'settings',
          label: 'Settings',
          to: '/admin/settings',
          matchPrefixes: ['/admin/settings'],
          icon: Settings,
        },
      ];
    case 'kitchen':
      return [
        {
          key: 'kitchen',
          label: 'Kitchen',
          to: '/kitchen',
          matchPrefixes: ['/kitchen'],
          icon: ChefHat,
        },
      ];
    case 'waiter':
      return [
        {
          key: 'tables',
          label: 'Tables',
          to: '/waiter/tables',
          matchPrefixes: ['/waiter/tables'],
          icon: MenuIcon,
        },
        {
          key: 'orders',
          label: 'Orders',
          to: '/waiter/orders',
          matchPrefixes: ['/waiter/orders'],
          icon: ClipboardList,
        },
      ];
    case 'cashier':
      return [
        {
          key: 'pos',
          label: 'POS',
          to: '/pos',
          matchPrefixes: ['/pos/tables'],
          icon: ReceiptText,
        },
        {
          key: 'orders',
          label: 'Orders',
          to: '/pos/orders',
          matchPrefixes: ['/pos/orders'],
          icon: ClipboardList,
        },
      ];
    case 'super_admin':
      return [
        {
          key: 'restaurants',
          label: 'Restaurants',
          to: '/super-admin/restaurants',
          matchPrefixes: ['/super-admin/restaurants'],
          icon: Building2,
        },
        {
          key: 'plans',
          label: 'Plans',
          to: '/super-admin/plans',
          matchPrefixes: ['/super-admin/plans'],
          icon: Sliders,
        },
        {
          key: 'payments',
          label: 'Payments',
          to: '/super-admin/payments',
          matchPrefixes: ['/super-admin/payments'],
          icon: CreditCard,
        },
      ];
  }
}

export interface BreadcrumbItem {
  label: string;
  to?: string;
}

interface StaffShellProps {
  pageTitle: string;
  pageSubtitle?: string;
  restaurantName?: string;
  logoUrl?: string;
  breadcrumbs?: BreadcrumbItem[];
  backTo?: string;
  backLabel?: string;
  headerActions?: React.ReactNode;
  lockedNavKeys?: string[];
  hideChrome?: boolean;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

export const StaffShell: React.FC<StaffShellProps> = ({
  pageTitle,
  pageSubtitle,
  restaurantName,
  logoUrl,
  breadcrumbs,
  backTo,
  backLabel = 'Back',
  headerActions,
  lockedNavKeys,
  hideChrome = false,
  footer,
  children,
}) => {
  const { profile, firebaseUser, resendVerificationEmail, signOut } = useAuth();
  const { dark, toggleDark } = useTheme();
  const { showToast } = useToast();
  const { confirmLeave, clearAllDirty } = useUnsavedChanges();
  const location = useLocation();
  const navigate = useNavigate();
  const [moreOpen, setMoreOpen] = useState(false);
  const [verifyBannerDismissed, setVerifyBannerDismissed] = useState(false);
  const [sendingVerify, setSendingVerify] = useState(false);
  const reduced = useReducedMotion();

  const showVerifyBanner = Boolean(
    firebaseUser &&
      !firebaseUser.isAnonymous &&
      !firebaseUser.emailVerified &&
      !verifyBannerDismissed
  );

  const handleResendVerification = async () => {
    setSendingVerify(true);
    try {
      await resendVerificationEmail();
      showToast('Verification email sent. Please check your inbox.', 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Unable to send verification email right now.',
        'error'
      );
    } finally {
      setSendingVerify(false);
    }
  };

  const navItems = useMemo(
    () => (profile ? getRoleNavItems(profile.role) : []),
    [profile]
  );

  const lockedSet = useMemo(() => new Set(lockedNavKeys || []), [lockedNavKeys]);

  const isNavActive = (item: NavEntry): boolean => {
    if (item.to === '/pos') {
      return location.pathname === '/pos' || location.pathname.startsWith('/pos/tables');
    }
    return (
      location.pathname === item.to ||
      item.matchPrefixes.some((p) => location.pathname.startsWith(p))
    );
  };

  const navigateSafe = (to: string) => {
    setMoreOpen(false);
    if (location.pathname === to) return;
    confirmLeave(() => navigate(to));
  };

  const handleBack = () => {
    setMoreOpen(false);
    confirmLeave(() => {
      if (backTo) navigate(backTo);
      else navigate(-1);
    });
  };

  const handleLogout = () => {
    setMoreOpen(false);
    confirmLeave(() => {
      clearAllDirty();
      void signOut().then(() => {
        navigate('/login', { replace: true });
      });
    });
  };

  const displayRestName =
    profile?.role === 'super_admin'
      ? PLATFORM_NAME
      : restaurantName?.trim() || PLATFORM_NAME;

  // Phone bottom nav: max 5 items; if >5 items, show first 4 + "More"
  const hasMoreMenu = navItems.length > 5;
  const primaryMobileItems = hasMoreMenu ? navItems.slice(0, 4) : navItems;
  const overflowMobileItems = hasMoreMenu ? navItems.slice(4) : [];
  const isOverflowActive = overflowMobileItems.some(isNavActive);

  if (hideChrome) {
    return (
      <div className="min-h-dvh bg-cream text-ink flex flex-col overflow-x-clip">
        <OfflineBanner />
        <main className="flex-1 container-staff py-4 md:py-6">
          <RouteTransition routeKey={location.pathname}>{children}</RouteTransition>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-cream text-ink flex flex-col md:flex-row overflow-x-clip">
      {/* Desktop & Tablet Left Sidebar */}
      <aside className="hidden md:flex md:flex-col md:w-60 lg:w-64 shrink-0 border-r border-hairline bg-card sticky top-0 h-dvh no-print">
        <div className="p-4 border-b border-hairline">
          <BrandLogo
            title={displayRestName}
            tagline={
              profile
                ? `${profile.name?.trim() || 'Platform'} · ${profile.role.replace('_', ' ')}`
                : 'Platform · super admin'
            }
            logoUrl={profile?.role === 'super_admin' ? undefined : logoUrl}
          />
        </div>

        <nav aria-label="Role navigation" className="flex-1 overflow-y-auto p-3 space-y-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isNavActive(item);
            return (
              <motion.button
                key={item.key}
                type="button"
                onClick={() => navigateSafe(item.to)}
                whileHover={reduced ? undefined : { x: 2 }}
                whileTap={reduced ? undefined : { scale: 0.985 }}
                transition={{ duration: reduced ? 0 : 0.16, ease: [0.16, 1, 0.3, 1] }}
                aria-current={active ? 'page' : undefined}
                className={`relative w-full min-h-[44px] px-3 py-2 rounded-[6px] text-sm font-medium flex items-center gap-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-forest dark:focus-visible:outline-sunshine btn-press ${
                  active
                    ? 'text-white'
                    : 'text-ink hover:bg-cream border border-transparent hover:border-hairline'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="sidebar-active-pill"
                    transition={
                      reduced
                        ? { duration: 0 }
                        : { type: 'spring', stiffness: 460, damping: 36 }
                    }
                    className="absolute inset-0 rounded-[6px] bg-forest"
                    aria-hidden="true"
                  />
                )}
                <Icon className="w-4 h-4 shrink-0 relative z-10" />
                <span className="truncate relative z-10 flex-1">{item.label}</span>
                {lockedSet.has(item.key) && (
                  <Lock className="w-3.5 h-3.5 shrink-0 relative z-10 opacity-60" aria-label="Disabled on plan" />
                )}
              </motion.button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-hairline space-y-2">
          <div className="flex items-center gap-2">
            <PWAInstallButton />
            <button
              type="button"
              onClick={toggleDark}
              aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="btn-secondary flex-1 text-xs"
            >
              {dark ? <Sun className="w-4 h-4 shrink-0" /> : <Moon className="w-4 h-4 shrink-0" />}
              <span>{dark ? 'Light' : 'Dark'}</span>
            </button>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="btn-secondary w-full text-sm hover:border-tomato hover:text-tomato"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Log out</span>
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col min-h-dvh">
        <OfflineBanner />

        {/* Mobile Top Bar (<768px) */}
        <header
          className="md:hidden sticky top-0 z-30 bg-card border-b border-hairline px-4 py-2 flex items-center justify-between gap-2 no-print"
          style={{ paddingTop: 'max(0.5rem, env(safe-area-inset-top))' }}
        >
          <div className="flex items-center gap-2 min-w-0 flex-1">
            {backTo ? (
              <button
                type="button"
                onClick={handleBack}
                aria-label={backLabel}
                className="btn-secondary min-w-[44px] px-0 shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            ) : null}
            <div className="min-w-0">
              <div className="font-display font-semibold text-base text-ink leading-tight truncate">
                {pageTitle}
              </div>
              <div className="text-xs text-muted leading-tight truncate">
                {displayRestName}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleDark}
              aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="btn-secondary min-w-[44px] px-0"
            >
              {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={handleLogout}
              aria-label="Log out"
              className="btn-secondary px-3 text-xs hover:border-tomato hover:text-tomato"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </header>

        {/* Page Title Row (consistent position across all staff consoles) */}
        <div className="bg-card/60 border-b border-hairline py-4 no-print">
          <div className="container-staff flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 space-y-1">
              {breadcrumbs && breadcrumbs.length > 0 && (
                <nav
                  aria-label="Breadcrumb"
                  className="flex flex-wrap items-center gap-1 text-xs text-muted"
                >
                  {breadcrumbs.map((bc, idx) => (
                    <React.Fragment key={`${bc.label}-${idx}`}>
                      {idx > 0 && <ChevronRight className="w-4 h-4 shrink-0" />}
                      {bc.to ? (
                        <button
                          type="button"
                          onClick={() => navigateSafe(bc.to!)}
                          className="hover:text-ink underline underline-offset-4 min-h-[32px]"
                        >
                          {bc.label}
                        </button>
                      ) : (
                        <span className="text-ink font-medium">{bc.label}</span>
                      )}
                    </React.Fragment>
                  ))}
                </nav>
              )}
              <div className="flex items-center gap-3">
                {backTo && (
                  <button
                    type="button"
                    onClick={handleBack}
                    className="hidden md:inline-flex btn-secondary px-3 text-xs shrink-0"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    {backLabel}
                  </button>
                )}
                <div className="min-w-0">
                  <h1 className="hidden md:block font-display text-2xl font-semibold text-ink truncate">
                    {pageTitle}
                  </h1>
                  {pageSubtitle && (
                    <p className="text-xs text-muted truncate">{pageSubtitle}</p>
                  )}
                </div>
              </div>
            </div>

            {headerActions && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {headerActions}
              </div>
            )}
          </div>
        </div>

        {/* Page Content */}
        <main className="flex-1 container-staff py-6 pb-24 md:pb-8 min-w-0">
          {showVerifyBanner && (
            <div
              role="status"
              className="mb-4 bg-sunshine/25 dark:bg-carrot/15 border border-carrot rounded-[6px] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-ink no-print"
            >
              <div className="flex items-start gap-2 min-w-0 flex-1">
                <MailCheck className="w-4 h-4 text-carrot shrink-0" />
                <span className="min-w-0 break-words">
                  Your staff email (<strong>{firebaseUser?.email}</strong>) is not verified yet.
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={sendingVerify}
                  onClick={() => void handleResendVerification()}
                  className="btn-secondary px-3 text-xs"
                >
                  {sendingVerify ? 'Sending...' : 'Resend verification email'}
                </button>
                <button
                  type="button"
                  onClick={() => setVerifyBannerDismissed(true)}
                  aria-label="Dismiss email verification reminder"
                  className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center text-muted hover:text-ink"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
          <RouteTransition routeKey={location.pathname}>{children}</RouteTransition>
        </main>

        {footer && (
          <div className="pb-20 md:pb-0 no-print">
            <div className="container-staff">{footer}</div>
          </div>
        )}
      </div>

      {/* Mobile Bottom Navigation Bar (<768px) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-card border-t border-hairline no-print"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div
          className="grid items-stretch"
          style={{
            gridTemplateColumns: `repeat(${primaryMobileItems.length + (hasMoreMenu ? 1 : 0)}, minmax(0, 1fr))`,
          }}
        >
          {primaryMobileItems.map((item) => {
            const Icon = item.icon;
            const active = isNavActive(item);
            return (
              <motion.button
                key={item.key}
                type="button"
                onClick={() => navigateSafe(item.to)}
                whileTap={reduced ? undefined : { scale: 0.94 }}
                transition={{ duration: reduced ? 0 : 0.15 }}
                aria-current={active ? 'page' : undefined}
                className={`relative min-h-[56px] py-2 px-1 flex flex-col items-center justify-center gap-1 text-xs font-medium transition-colors btn-press ${
                  active
                    ? 'text-forest dark:text-sunshine font-semibold'
                    : 'text-muted hover:text-ink'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="mobile-nav-indicator"
                    transition={
                      reduced
                        ? { duration: 0 }
                        : { type: 'spring', stiffness: 460, damping: 36 }
                    }
                    className="absolute top-0 inset-x-2 h-0.5 bg-forest dark:bg-sunshine"
                    aria-hidden="true"
                  />
                )}
                <Icon className="w-5 h-5 shrink-0" />
                <span className="truncate max-w-full px-1">{item.shortLabel || item.label}</span>
              </motion.button>
            );
          })}

          {hasMoreMenu && (
            <motion.button
              type="button"
              onClick={() => setMoreOpen(true)}
              whileTap={reduced ? undefined : { scale: 0.94 }}
              transition={{ duration: reduced ? 0 : 0.15 }}
              aria-haspopup="dialog"
              aria-expanded={moreOpen}
              className={`relative min-h-[56px] py-2 px-1 flex flex-col items-center justify-center gap-1 text-xs font-medium transition-colors btn-press ${
                isOverflowActive || moreOpen
                  ? 'text-forest dark:text-sunshine font-semibold'
                  : 'text-muted hover:text-ink'
              }`}
            >
              {(isOverflowActive || moreOpen) && (
                <motion.span
                  layoutId="mobile-nav-indicator"
                  transition={
                    reduced
                      ? { duration: 0 }
                      : { type: 'spring', stiffness: 460, damping: 36 }
                  }
                  className="absolute top-0 inset-x-2 h-0.5 bg-forest dark:bg-sunshine"
                  aria-hidden="true"
                />
              )}
              <MoreHorizontal className="w-5 h-5 shrink-0" />
              <span>More</span>
            </motion.button>
          )}
        </div>
      </nav>

      {/* Mobile "More" Bottom Sheet */}
      {hasMoreMenu && (
        <BottomSheetModal
          open={moreOpen}
          onClose={() => setMoreOpen(false)}
          ariaLabel="More navigation pages"
          maxWidthClass="sm:max-w-md md:hidden"
        >
          <div
            className="p-4 space-y-4 overflow-y-auto"
            style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
          >
            <div className="flex items-center justify-between border-b border-dashed border-hairline pb-3">
              <h2 className="font-display text-lg font-semibold text-ink">More Sections</h2>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                aria-label="Close menu"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center text-muted hover:text-ink btn-press"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-2">
              {overflowMobileItems.map((item, index) => {
                const Icon = item.icon;
                const active = isNavActive(item);
                return (
                  <motion.button
                    key={item.key}
                    type="button"
                    onClick={() => navigateSafe(item.to)}
                    initial={reduced ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    whileTap={reduced ? undefined : { scale: 0.985 }}
                    transition={{ duration: reduced ? 0 : 0.18, delay: reduced ? 0 : index * 0.035 }}
                    className={
                      active
                        ? 'btn-primary w-full justify-start'
                        : 'btn-secondary w-full justify-start'
                    }
                  >
                    <Icon className="w-5 h-5 shrink-0" />
                    <span className="flex-1 text-left">{item.label}</span>
                    {lockedSet.has(item.key) && (
                      <Lock className="w-4 h-4 shrink-0 opacity-60" aria-label="Disabled on plan" />
                    )}
                  </motion.button>
                );
              })}
            </div>
          </div>
        </BottomSheetModal>
      )}
    </div>
  );
};
