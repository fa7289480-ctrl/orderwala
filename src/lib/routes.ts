import type { UserRole } from '../types/models';

export const PUBLIC_ROUTES = {
  home: '/',
  privacy: '/privacy',
  terms: '/terms',
  contact: '/contact',
  login: '/login',
} as const;

export function roleHomePath(role: UserRole): string {
  switch (role) {
    case 'owner':
      return '/admin/dashboard';
    case 'kitchen':
      return '/kitchen';
    case 'waiter':
      return '/waiter/tables';
    case 'cashier':
      return '/pos';
    case 'super_admin':
      return '/super-admin/restaurants';
  }
}
