import { describe, expect, it } from 'bun:test';
import { getRoleNavItems } from '../src/components/layout/StaffShell';
import { roleHomePath } from '../src/lib/routes';

describe('RBAC Role Home & Navigation Isolation', () => {
  it('routes every role to its designated home path', () => {
    expect(roleHomePath('owner')).toBe('/admin/dashboard');
    expect(roleHomePath('kitchen')).toBe('/kitchen');
    expect(roleHomePath('waiter')).toBe('/waiter/tables');
    expect(roleHomePath('cashier')).toBe('/pos');
    expect(roleHomePath('super_admin')).toBe('/super-admin/restaurants');
  });

  it('restricts navigation items strictly per role without cross-role leakage', () => {
    const kitchenNav = getRoleNavItems('kitchen').map((n) => n.to);
    expect(kitchenNav).toEqual(['/kitchen']);

    const waiterNav = getRoleNavItems('waiter').map((n) => n.to);
    expect(waiterNav).toEqual(['/waiter/tables', '/waiter/orders']);
    expect(waiterNav).not.toContain('/admin/dashboard');
    expect(waiterNav).not.toContain('/super-admin/restaurants');

    const cashierNav = getRoleNavItems('cashier').map((n) => n.to);
    expect(cashierNav).toEqual(['/pos', '/pos/orders']);
    expect(cashierNav).not.toContain('/admin/staff');

    const ownerNav = getRoleNavItems('owner').map((n) => n.to);
    expect(ownerNav).toContain('/admin/dashboard');
    expect(ownerNav).toContain('/admin/inventory');
    expect(ownerNav).toContain('/admin/delivery');
    expect(ownerNav).toContain('/admin/reservations');
    expect(ownerNav).toContain('/admin/expenses');
    expect(ownerNav).toContain('/admin/shifts');
    expect(ownerNav).toContain('/admin/loyalty');
    expect(ownerNav).not.toContain('/super-admin/restaurants');

    const superNav = getRoleNavItems('super_admin').map((n) => n.to);
    expect(superNav).toEqual([
      '/super-admin/restaurants',
      '/super-admin/plans',
      '/super-admin/payments',
    ]);
  });
});
