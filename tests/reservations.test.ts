import { describe, expect, it } from 'bun:test';
import { hasExactTableReservationConflict } from '../src/lib/reservations';

describe('Reservation table conflicts', () => {
  const reservations = [
    { tableId: 'table-1', dateTimeIso: '2026-12-22T18:00', status: 'confirmed' as const },
    { tableId: 'table-1', dateTimeIso: '2026-12-22T19:00', status: 'cancelled' as const },
  ];

  it('blocks an existing non-cancelled reservation for the same table and time', () => {
    expect(
      hasExactTableReservationConflict(reservations, 'table-1', '2026-12-22T18:00')
    ).toBe(true);
  });

  it('allows cancelled reservations, other times, and unassigned tables', () => {
    expect(
      hasExactTableReservationConflict(reservations, 'table-1', '2026-12-22T19:00')
    ).toBe(false);
    expect(
      hasExactTableReservationConflict(reservations, 'table-2', '2026-12-22T18:00')
    ).toBe(false);
    expect(
      hasExactTableReservationConflict(reservations, undefined, '2026-12-22T18:00')
    ).toBe(false);
  });
});
