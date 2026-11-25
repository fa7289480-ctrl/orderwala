import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { LogOut, Moon, Sun } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { DEMO_RESTAURANT_SLUG } from '../../services/seedService';
import { PLATFORM_NAME, restaurant as mockRestaurant } from '../../lib/mock';
import { BrandLogo } from './BrandLogo';
import { OfflineBanner } from './OfflineBanner';
import { PWAInstallButton } from './PWAInstallButton';

interface StaffTopBarProps {
  restaurantName?: string;
  logoUrl?: string;
}

export const StaffTopBar: React.FC<StaffTopBarProps> = ({ restaurantName, logoUrl }) => {
  const { profile, signOut } = useAuth();
  const { dark, toggleDark } = useTheme();
  const location = useLocation();

  const links: { to: string; label: string; roles: string[] }[] = [
    { to: '/kitchen', label: 'Kitchen', roles: ['kitchen', 'owner', 'super_admin'] },
    { to: '/waiter', label: 'Waiter', roles: ['waiter', 'cashier', 'owner', 'super_admin'] },
    { to: '/admin', label: 'Admin', roles: ['owner', 'super_admin'] },
    { to: '/super-admin', label: 'Super Admin', roles: ['super_admin'] },
    { to: `/m/${DEMO_RESTAURANT_SLUG}/T01`, label: 'QR Menu', roles: ['kitchen', 'waiter', 'cashier', 'owner', 'super_admin'] },
  ];

  const visibleLinks = links.filter((l) => (profile ? l.roles.includes(profile.role) : false));

  return (
    <>
      <OfflineBanner />
      <header className="bg-card border-b border-hairline no-print">
        <div className="container-staff py-3 flex flex-wrap items-center justify-between gap-4">
          <div className="shrink-0">
            <BrandLogo
              title={profile?.role === 'super_admin' ? PLATFORM_NAME : restaurantName || mockRestaurant.name}
              tagline={
                profile
                  ? `${profile.name} · ${profile.role.replace('_', ' ')}`
                  : mockRestaurant.tagline
              }
              logoUrl={profile?.role === 'super_admin' ? undefined : logoUrl}
            />
          </div>

          <nav
            aria-label="Primary staff navigation"
            className="flex items-center gap-4 overflow-x-auto"
          >
            {visibleLinks.map((link) => {
              const active = location.pathname === link.to;
              return (
                <Link
                  key={link.to}
                  to={link.to}
                  className={`py-2 text-sm font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors focus-visible:outline-2 focus-visible:outline-forest ${
                    active
                      ? 'border-forest dark:border-sunshine text-ink'
                      : 'border-transparent text-muted hover:text-ink'
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              onClick={toggleDark}
              aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="btn-secondary min-w-[44px] px-3 focus-visible:outline-2 focus-visible:outline-forest"
            >
              {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => void signOut()}
              className="btn-secondary text-xs hover:border-tomato hover:text-tomato whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-forest"
            >
              <LogOut className="w-4 h-4" />
              Sign out
            </button>
          </div>
        </div>
      </header>
    </>
  );
};
