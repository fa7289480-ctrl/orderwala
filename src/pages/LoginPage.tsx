import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowRight, KeyRound, Lock, Mail, Moon, ShieldCheck, Sun } from 'lucide-react';
import { BrandLogo } from '../components/shared/BrandLogo';
import { EASE_OUT } from '../components/shared/MotionPrimitives';
import { OfflineBanner } from '../components/shared/OfflineBanner';
import { PWAInstallButton } from '../components/shared/PWAInstallButton';
import { CreditLine } from '../components/credit-line';
import { DEMO_STAFF_ACCOUNTS, useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { firebaseConfig } from '../lib/firebase';
import { PUBLIC_ROUTES, roleHomePath } from '../lib/routes';
import { DEMO_RESTAURANT_SLUG } from '../services/seedService';

export const LoginPage: React.FC = () => {
  const {
    profile,
    loading,
    providerWarning,
    connectionError,
    unassignedUid,
    retryProfileLoad,
    signInWithEmail,
    signInWithGoogle,
    sendResetEmail,
    provisionDemoStaff,
  } = useAuth();
  const { dark, toggleDark } = useTheme();
  const navigate = useNavigate();
  const reduced = useReducedMotion();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [resetMode, setResetMode] = useState(false);
  const showDemoTools = import.meta.env.VITE_SHOW_DEMO_TOOLS === 'true';

  useEffect(() => {
    if (!loading && profile && profile.active) {
      navigate(roleHomePath(profile.role), { replace: true });
    }
  }, [loading, profile, navigate]);

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setBusy(true);
    try {
      if (resetMode) {
        await sendResetEmail(email);
        setInfo('Password reset link sent. Please check your email inbox.');
        setResetMode(false);
      } else {
        const userProf = await signInWithEmail(email, password);
        if (!userProf) {
          setError('No staff profile found for this account. Ask your restaurant owner to invite you.');
        } else if (!userProf.active) {
          setError('This staff account is deactivated. Contact your restaurant owner.');
        } else {
          navigate(roleHomePath(userProf.role), { replace: true });
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setInfo(null);
    setBusy(true);
    try {
      const userProf = await signInWithGoogle();
      if (!userProf) {
        setError('Signed in with Google, but no staff profile is assigned to this email.');
      } else if (!userProf.active) {
        setError('This account is deactivated.');
      } else {
        navigate(roleHomePath(userProf.role), { replace: true });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleProvisionDemo = async () => {
    setError(null);
    setInfo(null);
    setBusy(true);
    try {
      const msg = await provisionDemoStaff();
      setInfo(msg);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to provision demo accounts.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-dvh bg-cream text-ink flex flex-col">
      <OfflineBanner />
      <header
        className="border-b border-hairline bg-card"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        <div className="container-staff py-3 flex items-center justify-between gap-3">
          <Link to={PUBLIC_ROUTES.home} className="shrink-0">
            <BrandLogo />
          </Link>
          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton />
            <Link
              to={PUBLIC_ROUTES.home}
              className="btn-ghost text-sm whitespace-nowrap hidden sm:inline-flex"
            >
              Home
            </Link>
            {showDemoTools && (
              <Link
                to={`/m/${DEMO_RESTAURANT_SLUG}/T01`}
                className="btn-ghost text-sm whitespace-nowrap"
              >
                Customer QR Menu
              </Link>
            )}
            <button
              type="button"
              onClick={toggleDark}
              aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="btn-secondary min-w-[44px] px-0"
            >
              {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 container-staff py-8 md:py-12 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
        <motion.section
          initial={reduced ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reduced ? 0 : 0.22, ease: EASE_OUT }}
          className={`${
            showDemoTools ? 'lg:col-span-7' : 'lg:col-span-12 max-w-[480px] mx-auto w-full'
          } bg-card border border-hairline rounded-[6px] p-6 md:p-8 space-y-6`}
        >
          <div className="space-y-2 text-center sm:text-start">
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-ink">
              {resetMode ? 'Reset staff password' : 'Staff & Owner Sign In'}
            </h1>
            <p className="text-sm text-muted">
              Sign in to access your restaurant’s Kitchen, Waiter, Owner, or Platform Admin console.
            </p>
          </div>

          {connectionError && (
            <div role="alert" className="border border-carrot bg-carrot/10 rounded-[6px] p-4 text-xs space-y-2">
              <p className="font-semibold text-ink">Database Connection Interrupted</p>
              <p className="text-muted leading-relaxed">{connectionError}</p>
              <button
                type="button"
                disabled={loading || busy}
                onClick={() => void retryProfileLoad()}
                className="btn-primary text-xs"
              >
                Retry connection
              </button>
            </div>
          )}

          {providerWarning && (
            <div className="border border-tomato bg-tomato/10 rounded-[6px] p-4 text-xs space-y-2">
              <p className="font-semibold text-tomato">Firebase Auth Provider Setup Needed</p>
              <p className="text-ink leading-relaxed">{providerWarning}</p>
              <a
                href={`https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/providers`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-medium text-forest dark:text-kiwi underline underline-offset-4"
              >
                Open Firebase Authentication Providers
                <ArrowRight className="w-4 h-4 shrink-0" />
              </a>
            </div>
          )}

          {error && (
            <div role="alert" className="border border-tomato bg-tomato/10 rounded-[6px] p-3 text-sm text-ink space-y-1">
              <p>{error}</p>
              {unassignedUid && (
                <p className="text-xs text-muted">
                  Account UID <code className="font-mono text-ink">{unassignedUid}</code> requires a Firestore document at{' '}
                  <code className="font-mono text-ink">users/{unassignedUid}</code> provisioned by an Owner or Platform Admin.
                </p>
              )}
              {showDemoTools && (
                <p className="text-xs text-muted">Current domain: {window.location.hostname}</p>
              )}
            </div>
          )}

          {info && (
            <div role="status" className="border border-forest bg-kiwi/25 rounded-[6px] p-3 text-sm text-ink">
              {info}
            </div>
          )}

          <form onSubmit={handleEmailSubmit} className="space-y-4">
            <div className="space-y-1">
              <label htmlFor="login-email" className="block text-xs font-medium text-muted">
                Work email
              </label>
              <div className="flex items-center w-full min-h-[44px] bg-cream border border-hairline rounded-[6px] focus-within:border-forest dark:focus-within:border-kiwi focus-within:outline-2 focus-within:outline-forest dark:focus-within:outline-sunshine overflow-hidden transition-colors">
                <span className="ps-3 pe-2 flex items-center justify-center text-muted shrink-0 pointer-events-none">
                  <Mail className="w-4 h-4" />
                </span>
                <input
                  id="login-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@restaurant.pk"
                  className="flex-1 min-w-0 min-h-[42px] bg-transparent pe-3 py-2 text-sm text-ink focus:outline-none"
                />
              </div>
            </div>

            {!resetMode && (
              <div className="space-y-1">
                <label htmlFor="login-password" className="block text-xs font-medium text-muted">
                  Password
                </label>
                <div className="flex items-center w-full min-h-[44px] bg-cream border border-hairline rounded-[6px] focus-within:border-forest dark:focus-within:border-kiwi focus-within:outline-2 focus-within:outline-forest dark:focus-within:outline-sunshine overflow-hidden transition-colors">
                  <span className="ps-3 pe-2 flex items-center justify-center text-muted shrink-0 pointer-events-none">
                    <Lock className="w-4 h-4" />
                  </span>
                  <input
                    id="login-password"
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="flex-1 min-w-0 min-h-[42px] bg-transparent pe-3 py-2 text-sm text-ink focus:outline-none"
                  />
                </div>
              </div>
            )}

            <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  setResetMode((v) => !v);
                  setError(null);
                  setInfo(null);
                }}
                className="btn-ghost text-xs text-muted hover:text-ink underline underline-offset-4 w-full sm:w-auto"
              >
                {resetMode ? 'Back to password sign in' : 'Forgot password?'}
              </button>

              <button
                type="submit"
                disabled={busy}
                className="btn-primary w-full sm:w-auto sm:ms-auto px-6"
              >
                {busy ? 'Please wait...' : resetMode ? 'Send reset email' : 'Sign in'}
              </button>
            </div>
          </form>

          <div className="pt-4 border-t border-dashed border-hairline space-y-3">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleGoogleSignIn()}
              className="btn-secondary w-full"
            >
              <ShieldCheck className="w-4 h-4 text-forest dark:text-kiwi shrink-0" />
              Continue with Google (Platform Super Admin)
            </button>
            <p className="text-xs text-muted">
              Platform Super Admin access requires an authorized super admin account provisioned by your organization.
            </p>
          </div>
        </motion.section>

        {showDemoTools && (
          <motion.aside
            initial={reduced ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reduced ? 0 : 0.22, delay: reduced ? 0 : 0.05, ease: EASE_OUT }}
            className="lg:col-span-5 bg-card border border-hairline rounded-[6px] p-6 space-y-4"
          >
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-forest dark:text-kiwi shrink-0" />
              <h2 className="font-display text-lg font-semibold text-ink">Dev & Demo Login Helper</h2>
            </div>

            <p className="text-xs text-muted leading-relaxed">
              Customers scan a table QR code directly with no login. Use these staff accounts to test realtime Kitchen, Waiter, and Owner workflows for Gulberg, Lahore.
            </p>

            <div className="space-y-2">
              {DEMO_STAFF_ACCOUNTS.map((acct) => (
                <div
                  key={acct.email}
                  className="border border-hairline bg-cream rounded-[6px] p-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-ink">{acct.label}</div>
                    <div className="text-xs text-muted truncate">{acct.email}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setResetMode(false);
                      setEmail(acct.email);
                    }}
                    className="btn-secondary text-xs shrink-0 hover:border-carrot"
                  >
                    Fill
                  </button>
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-dashed border-hairline space-y-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleProvisionDemo()}
                className="btn-secondary w-full border-forest text-forest dark:border-kiwi dark:text-kiwi hover:bg-forest hover:text-white text-xs"
              >
                Seed Demo Restaurants & Create Staff Accounts
              </button>
              <p className="text-xs text-muted leading-relaxed">
                Note: Ensure <strong>Email/Password</strong> and <strong>Anonymous</strong> sign-in methods are enabled in Firebase Console before seeding staff or scanning QR menus.
              </p>
            </div>
          </motion.aside>
        )}
      </main>
      <div className="mt-auto border-t border-hairline bg-card/50">
        <div className="container-staff py-3 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-muted">
          <div className="flex items-center gap-4">
            <Link to={PUBLIC_ROUTES.home} className="hover:text-ink hover:underline underline-offset-4">
              Home
            </Link>
            <Link to={PUBLIC_ROUTES.privacy} className="hover:text-ink hover:underline underline-offset-4">
              Privacy
            </Link>
            <Link to={PUBLIC_ROUTES.terms} className="hover:text-ink hover:underline underline-offset-4">
              Terms
            </Link>
            <Link to={PUBLIC_ROUTES.contact} className="hover:text-ink hover:underline underline-offset-4">
              Contact
            </Link>
          </div>
          <CreditLine className="w-auto py-0 px-0" />
        </div>
      </div>
    </div>
  );
};
