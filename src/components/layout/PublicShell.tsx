import React, { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { EASE_OUT } from '../shared/MotionPrimitives';
import { Link, useLocation } from 'react-router-dom';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { STORAGE_KEYS } from '../../lib/mock';
import { PUBLIC_ROUTES } from '../../lib/routes';
import type { Language } from '../../types/models';
import { CREDIT_TEXT } from '../credit-line';
import { BrandLogo } from '../shared/BrandLogo';

export function usePublicLanguage(): [Language, () => void] {
  const [lang, setLang] = useState<Language>(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.lang) === 'ur' ? 'ur' : 'en';
    } catch {
      return 'en';
    }
  });

  const toggleLang = () => {
    setLang((prev) => {
      const next: Language = prev === 'en' ? 'ur' : 'en';
      try {
        localStorage.setItem(STORAGE_KEYS.lang, next);
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  return [lang, toggleLang];
}

interface PublicShellProps {
  lang: Language;
  onToggleLang: () => void;
  children: React.ReactNode;
}

export const PublicShell: React.FC<PublicShellProps> = ({
  lang,
  onToggleLang,
  children,
}) => {
  const { dark, toggleDark } = useTheme();
  const { pathname } = useLocation();
  const isUr = lang === 'ur';
  const reduced = useReducedMotion();

  const navItems = [
    { to: PUBLIC_ROUTES.home, label: isUr ? 'ہوم' : 'Home' },
    { to: PUBLIC_ROUTES.privacy, label: isUr ? 'پرائیویسی' : 'Privacy' },
    { to: PUBLIC_ROUTES.terms, label: isUr ? 'شرائط' : 'Terms' },
    { to: PUBLIC_ROUTES.contact, label: isUr ? 'رابطہ' : 'Contact' },
  ];

  return (
    <div dir={isUr ? 'rtl' : 'ltr'} className="min-h-dvh bg-cream text-ink flex flex-col">
      <header
        className="border-b border-hairline bg-card"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        <div className="container-staff py-3 flex items-center justify-between gap-2 sm:gap-4 md:gap-8">
          <Link to={PUBLIC_ROUTES.home} className="min-w-0 shrink whitespace-nowrap focus-visible:outline-2 focus-visible:outline-forest rounded-[6px]">
            <BrandLogo compact />
          </Link>

          <nav aria-label={isUr ? 'بنیادی نیویگیشن' : 'Primary navigation'} className="hidden md:flex items-center gap-6 text-sm font-medium">
            {navItems.map((item) => {
              const active = pathname === item.to;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`whitespace-nowrap shrink-0 transition-colors underline-offset-4 hover:-translate-y-px duration-150 ${
                    active
                      ? 'text-forest dark:text-kiwi underline font-semibold'
                      : 'text-muted hover:text-ink hover:underline'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleLang}
              aria-label={isUr ? 'Switch language to English' : 'زبان اردو میں تبدیل کریں'}
              className="btn-ghost px-2 sm:px-3 text-xs font-semibold whitespace-nowrap shrink-0"
            >
              {isUr ? 'EN' : 'اردو'}
            </button>
            <button
              type="button"
              onClick={toggleDark}
              aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="btn-secondary min-w-[40px] sm:min-w-[44px] px-0 shrink-0"
            >
              {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <Link
              to={PUBLIC_ROUTES.login}
              className="btn-primary px-2.5 sm:px-4 text-xs sm:text-sm whitespace-nowrap shrink-0"
            >
              {isUr ? 'اسٹاف لاگ ان' : 'Staff login'}
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        <motion.div
          initial={reduced ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reduced ? 0 : 0.2, ease: EASE_OUT }}
          className="min-h-full"
        >
          {children}
        </motion.div>
      </main>

      <footer className="border-t border-hairline bg-card mt-auto no-print">
        <div className="container-staff py-8 space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="font-display font-semibold text-base text-ink">OrderWala</div>
              <p className="text-xs text-muted">
                {isUr
                  ? 'پاکستانی ریسٹورنٹس کے لیے کیو آر ٹیبل آرڈرنگ، کچن ڈسپلے اور آپریشنز پلیٹ فارم'
                  : 'QR table ordering, live kitchen display, and restaurant operations for Pakistan'}
              </p>
            </div>

            <nav aria-label={isUr ? 'فوٹر لنکس' : 'Footer links'} className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
              {navItems.map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  className="text-muted hover:text-ink hover:underline underline-offset-4 whitespace-nowrap shrink-0"
                >
                  {item.label}
                </Link>
              ))}
              <Link
                to={PUBLIC_ROUTES.login}
                className="text-forest dark:text-kiwi font-medium hover:underline underline-offset-4 whitespace-nowrap shrink-0"
              >
                {isUr ? 'اسٹاف لاگ ان' : 'Staff login'}
              </Link>
            </nav>
          </div>

          <div className="pt-4 border-t border-dashed border-hairline flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-muted">
            <span>© {new Date().getFullYear()} OrderWala. All rights reserved.</span>
            <span>{CREDIT_TEXT}</span>
          </div>
        </div>
      </footer>
    </div>
  );
};
