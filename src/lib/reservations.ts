import type { Reservation } from '../types/models';

export function hasExactTableReservationConflict(
  reservations: Pick<Reservation, 'tableId' | 'dateTimeIso' | 'status'>[],
  tableId: string | undefined,
  dateTimeIso: string
): boolean {
  if (!tableId) return false;
  return reservations.some(
    (reservation) =>
      reservation.tableId === tableId &&
      reservation.dateTimeIso === dateTimeIso &&
      reservation.status !== 'cancelled'
  );
}
