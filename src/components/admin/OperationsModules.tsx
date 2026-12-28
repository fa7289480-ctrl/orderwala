import React, { useEffect, useMemo, useState } from 'react';
import { Award, Bike, CalendarClock, Clock, MessageCircle, Plus, Trash2, Wallet } from 'lucide-react';
import { formatRs } from '../../lib/pricing';
import { hasExactTableReservationConflict } from '../../lib/reservations';
import { todayDateKey } from '../../services/firestoreService';
import {
  assignOrderRider,
  clockShiftAttendance,
  deleteDeliveryRider,
  deleteExpense,
  deleteReservation,
  deleteShift,
  saveDeliveryRider,
  saveExpense,
  saveReservation,
  saveShift,
  updateRiderStatus,
  upsertLoyaltyAccount,
} from '../../services/operationsService';
import { CountUpNumber } from '../shared/MotionPrimitives';
import type {
  CashDrawerSession,
  DeliveryRider,
  DiningTable,
  EmployeeShift,
  Expense,
  ExpenseCategory,
  LoyaltyAccount,
  Order,
  Reservation,
  ReservationStatus,
  Restaurant,
  RiderStatus,
  UserProfile,
} from '../../types/models';

export type OperationsSection = 'delivery' | 'reservations' | 'expenses' | 'shifts' | 'loyalty';

interface OperationsModulesProps {
  section: OperationsSection;
  restaurant: Restaurant;
  actor: UserProfile;
  tables: DiningTable[];
  orders: Order[];
  staff: UserProfile[];
  riders: DeliveryRider[];
  reservations: Reservation[];
  expenses: Expense[];
  shifts: EmployeeShift[];
  cashDrawers: CashDrawerSession[];
  loyaltyAccounts: LoyaltyAccount[];
  onFlash: (msg: string) => void;
  onError: (msg: string) => void;
}

export const OperationsModules: React.FC<OperationsModulesProps> = ({
  section,
  restaurant,
  actor,
  tables,
  orders,
  staff,
  riders,
  reservations,
  expenses,
  shifts,
  cashDrawers,
  loyaltyAccounts,
  onFlash,
  onError,
}) => {
  const [busy, setBusy] = useState(false);

  // Delivery rider form
  const [riderName, setRiderName] = useState('');
  const [riderPhone, setRiderPhone] = useState('');
  const [riderVehicle, setRiderVehicle] = useState('Motorcycle');

  // Reservation form
  const [resGuest, setResGuest] = useState('');
  const [resPhone, setResPhone] = useState('');
  const [resPartySize, setResPartySize] = useState('4');
  const [resDateTime, setResDateTime] = useState(`${todayDateKey()}T20:00`);
  const [resTableId, setResTableId] = useState('');
  const [resNotes, setResNotes] = useState('');

  // Expense form
  const [expCategory, setExpCategory] = useState<ExpenseCategory>('Utilities');
  const [expTitle, setExpTitle] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expDateKey, setExpDateKey] = useState(todayDateKey());
  const [expNotes, setExpNotes] = useState('');

  // Shift form
  const [shiftStaffUid, setShiftStaffUid] = useState(staff[0]?.uid || '');
  const [shiftDateKey, setShiftDateKey] = useState(todayDateKey());
  const [shiftStart, setShiftStart] = useState('12:00');
  const [shiftEnd, setShiftEnd] = useState('22:00');

  // Loyalty form
  const [loyName, setLoyName] = useState('');
  const [loyPhone, setLoyPhone] = useState('');
  const [loyPoints, setLoyPoints] = useState('50');

  useEffect(() => {
    if (staff.length > 0 && !staff.some((s) => s.uid === shiftStaffUid)) {
      setShiftStaffUid(staff[0].uid);
    }
  }, [staff, shiftStaffUid]);

  const deliveryAndTakeawayOrders = useMemo(
    () =>
      orders.filter(
        (o) =>
          (o.orderType === 'delivery' || o.orderType === 'takeaway') &&
          o.status !== 'completed' &&
          o.status !== 'cancelled'
      ),
    [orders]
  );

  const totalExpenses = useMemo(
    () => expenses.reduce((sum, e) => sum + e.amount, 0),
    [expenses]
  );

  const handleAddRider = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!riderName.trim() || busy) return;
    setBusy(true);
    try {
      await saveDeliveryRider({
        restaurantId: restaurant.id,
        name: riderName,
        phone: riderPhone,
        vehicle: riderVehicle,
        status: 'available',
      });
      setRiderName('');
      setRiderPhone('');
      onFlash('Delivery rider added.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to save rider.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddReservation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resGuest.trim() || busy) return;
    const reservationTime = Date.parse(resDateTime);
    if (!Number.isFinite(reservationTime) || reservationTime <= Date.now()) {
      onError('Choose a future date and time for the reservation.');
      return;
    }
    const partySize = Number(resPartySize);
    const table = tables.find((candidate) => candidate.id === resTableId);
    if (!Number.isInteger(partySize) || partySize < 1 || partySize > 50) {
      onError('Party size must be between 1 and 50.');
      return;
    }
    if (table && partySize > table.seats) {
      onError(`${table.label} seats up to ${table.seats} guests.`);
      return;
    }
    if (hasExactTableReservationConflict(reservations, table?.id, resDateTime)) {
      onError(`${table?.label} already has a reservation at that exact time.`);
      return;
    }
    setBusy(true);
    try {
      await saveReservation({
        restaurantId: restaurant.id,
        guestName: resGuest,
        guestPhone: resPhone,
        partySize,
        dateTimeIso: resDateTime,
        tableId: table?.id,
        tableLabel: table?.label,
        status: 'confirmed',
        notes: resNotes,
      });
      setResGuest('');
      setResPhone('');
      setResNotes('');
      onFlash('Table reservation saved.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to save reservation.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(expAmount);
    if (!expTitle.trim() || !Number.isFinite(amt) || amt <= 0 || busy) return;
    setBusy(true);
    try {
      await saveExpense({
        restaurantId: restaurant.id,
        category: expCategory,
        title: expTitle,
        amount: amt,
        dateKey: expDateKey,
        notes: expNotes,
        createdBy: actor.name,
      });
      setExpTitle('');
      setExpAmount('');
      setExpNotes('');
      onFlash('Expense recorded.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to record expense.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddShift = async (e: React.FormEvent) => {
    e.preventDefault();
    const member = staff.find((s) => s.uid === (shiftStaffUid || staff[0]?.uid));
    if (!member || busy) return;
    setBusy(true);
    try {
      await saveShift({
        restaurantId: restaurant.id,
        staffUid: member.uid,
        staffName: member.name,
        role: member.role,
        dateKey: shiftDateKey,
        startTime: shiftStart,
        endTime: shiftEnd,
        status: 'scheduled',
      });
      onFlash(`Shift scheduled for ${member.name}.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to save shift.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveLoyalty = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loyName.trim() || !loyPhone.trim() || busy) return;
    setBusy(true);
    try {
      await upsertLoyaltyAccount({
        restaurantId: restaurant.id,
        customerName: loyName,
        phone: loyPhone,
        pointsDelta: Number(loyPoints) || 0,
      });
      setLoyName('');
      setLoyPhone('');
      onFlash('Loyalty member updated.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to update loyalty member.');
    } finally {
      setBusy(false);
    }
  };

  const buildWhatsappHref = (phone: string, text: string) => {
    const digits = phone.replace(/[^0-9]/g, '');
    const normalized = digits.startsWith('0') ? `92${digits.slice(1)}` : digits;
    return `https://wa.me/${normalized}?text=${encodeURIComponent(text)}`;
  };

  // 1. DELIVERY & TAKEAWAY DISPATCH
  if (section === 'delivery') {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleAddRider}
            className="lg:col-span-5 bg-card border border-hairline rounded-[6px] p-4 md:p-6 space-y-3"
          >
            <h2 className="font-display text-lg font-semibold text-ink flex items-center gap-2">
              <Bike className="w-5 h-5 text-forest dark:text-kiwi" />
              Add Delivery Rider
            </h2>
            <label className="block space-y-1">
              <span className="block text-xs font-medium text-muted">Rider name</span>
              <input
                type="text"
                required
                value={riderName}
                onChange={(e) => setRiderName(e.target.value)}
                placeholder="e.g. Usman Ali"
                className="input-field"
              />
            </label>
            <label className="block space-y-1">
              <span className="block text-xs font-medium text-muted">Phone</span>
              <input
                type="tel"
                required
                value={riderPhone}
                onChange={(e) => setRiderPhone(e.target.value)}
                placeholder="0300-1234567"
                className="input-field"
              />
            </label>
            <label className="block space-y-1">
              <span className="block text-xs font-medium text-muted">Vehicle</span>
              <input
                type="text"
                required
                value={riderVehicle}
                onChange={(e) => setRiderVehicle(e.target.value)}
                className="input-field"
              />
            </label>
            <button type="submit" disabled={busy} className="btn-primary w-full sm:w-auto text-xs">
              <Plus className="w-4 h-4" />
              Add rider
            </button>
          </form>

          <section className="lg:col-span-7 bg-card border border-hairline rounded-[6px] p-4 md:p-6 space-y-3">
            <h2 className="font-display text-lg font-semibold text-ink">
              Fleet ({riders.length})
            </h2>
            {riders.length === 0 ? (
              <p className="text-xs text-muted">No delivery riders registered yet.</p>
            ) : (
              <div className="divide-y divide-hairline">
                {riders.map((r) => (
                  <div key={r.id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <div className="font-semibold text-ink">{r.name}</div>
                      <div className="text-muted">
                        {r.vehicle} · {r.phone}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        aria-label={`Status for ${r.name}`}
                        value={r.status}
                        onChange={(e) =>
                          void updateRiderStatus(r.id, e.target.value as RiderStatus).catch((err) =>
                            onError(err instanceof Error ? err.message : 'Unable to update rider status.')
                          )
                        }
                        className="input-field w-auto text-xs"
                      >
                        <option value="available">Available</option>
                        <option value="busy">Busy</option>
                        <option value="offline">Offline</option>
                      </select>
                      <button
                        type="button"
                        onClick={() =>
                          void deleteDeliveryRider(r.id)
                            .then(() => onFlash(`Removed rider ${r.name}.`))
                            .catch((err) => onError(err instanceof Error ? err.message : 'Unable to remove rider.'))
                        }
                        aria-label={`Remove ${r.name}`}
                        className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-muted hover:text-tomato"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        <section className="bg-card border border-hairline rounded-[6px] p-4 md:p-6 space-y-4">
          <h2 className="font-display text-lg font-semibold text-ink">
            Active Takeaway & Delivery Orders ({deliveryAndTakeawayOrders.length})
          </h2>
          {deliveryAndTakeawayOrders.length === 0 ? (
            <p className="text-xs text-muted">
              No active takeaway or delivery orders right now. Create them from Waiter/POS "Take order".
            </p>
          ) : (
            <div className="space-y-3">
              {deliveryAndTakeawayOrders.map((ord) => (
                <div
                  key={ord.id}
                  className="border border-hairline bg-cream rounded-[6px] p-4 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="font-semibold text-ink tabular-nums">
                      #{ord.orderNumber} · <span className="capitalize">{ord.orderType || 'takeaway'}</span> · {ord.customerName || 'Walk-in'}
                    </div>
                    <div className="text-muted">
                      {ord.customerPhone || 'No phone'} {ord.deliveryAddress ? `· ${ord.deliveryAddress}` : ''}
                    </div>
                    <div className="text-muted">
                      Status: <strong className="capitalize">{ord.status}</strong> · {formatRs(ord.total)}
                      {ord.riderName ? ` · Rider: ${ord.riderName}` : ''}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {ord.orderType === 'delivery' && riders.length > 0 && (
                      <select
                        aria-label={`Assign rider to order ${ord.orderNumber}`}
                        value={ord.riderId || ''}
                        onChange={(e) => {
                          const rider = riders.find((rd) => rd.id === e.target.value);
                          if (!rider) return;
                          void assignOrderRider({
                            orderId: ord.id,
                            riderId: rider.id,
                          })
                            .then(() => onFlash(`Assigned ${rider.name} to #${ord.orderNumber}.`))
                            .catch((err) => onError(err instanceof Error ? err.message : 'Unable to assign rider.'));
                        }}
                        className="input-field w-auto text-xs bg-card"
                      >
                        <option value="">Assign rider...</option>
                        {riders.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name} ({r.status})
                          </option>
                        ))}
                      </select>
                    )}
                    {ord.customerPhone && (
                      <a
                        href={buildWhatsappHref(
                          ord.customerPhone,
                          `Salam ${ord.customerName || ''}! Your ${restaurant.name} order #${ord.orderNumber} (${formatRs(ord.total)}) is currently ${ord.status}.`
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-secondary text-xs"
                      >
                        <MessageCircle className="w-4 h-4 text-forest dark:text-kiwi" />
                        WhatsApp Guest
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    );
  }

  // 2. RESERVATIONS
  if (section === 'reservations') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleAddReservation}
          className="lg:col-span-5 bg-card border border-hairline rounded-[6px] p-4 md:p-6 space-y-3"
        >
          <h2 className="font-display text-lg font-semibold text-ink flex items-center gap-2">
            <CalendarClock className="w-5 h-5 text-forest dark:text-kiwi" />
            New Table Reservation
          </h2>
          <label className="block space-y-1">
            <span className="block text-xs font-medium text-muted">Guest Name</span>
            <input
              type="text"
              required
              value={resGuest}
              onChange={(e) => setResGuest(e.target.value)}
              placeholder="e.g. Mrs. Ayesha Khan"
              className="input-field"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="block text-xs font-medium text-muted">Phone</span>
              <input
                type="tel"
                required
                value={resPhone}
                onChange={(e) => setResPhone(e.target.value)}
                placeholder="0300-1234567"
                className="input-field"
              />
            </label>
            <label className="space-y-1">
              <span className="block text-xs font-medium text-muted">Party Size</span>
              <input
                type="number"
                min={1}
                max={50}
                value={resPartySize}
                onChange={(e) => setResPartySize(e.target.value)}
                className="input-field tabular-nums"
              />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="block text-xs font-medium text-muted">Date & Time</span>
              <input
                type="datetime-local"
                required
                value={resDateTime}
                onChange={(e) => setResDateTime(e.target.value)}
                className="input-field"
              />
            </label>
            <label className="space-y-1">
              <span className="block text-xs font-medium text-muted">Assign Table</span>
              <select
                value={resTableId}
                onChange={(e) => setResTableId(e.target.value)}
                className="input-field"
              >
                <option value="">Any suitable table</option>
                {tables.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label} ({t.seats} seats)
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="block space-y-1">
            <span className="block text-xs font-medium text-muted">Special Notes</span>
            <input
              type="text"
              value={resNotes}
              onChange={(e) => setResNotes(e.target.value)}
              placeholder="Birthday setup, family booth..."
              className="input-field"
            />
          </label>
          <button type="submit" disabled={busy} className="btn-primary w-full sm:w-auto text-xs">
            Save reservation
          </button>
        </form>

        <section className="lg:col-span-7 bg-card border border-hairline rounded-[6px] p-4 md:p-6 space-y-3">
          <h2 className="font-display text-lg font-semibold text-ink">
            Reservations ({reservations.length})
          </h2>
          {reservations.length === 0 ? (
            <p className="text-xs text-muted">No reservations booked yet.</p>
          ) : (
            <div className="divide-y divide-hairline">
              {reservations.map((res) => (
                <div key={res.id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-semibold text-ink">
                      {res.guestName} · {res.partySize} guests {res.tableLabel ? `· ${res.tableLabel}` : ''}
                    </div>
                    <div className="text-muted tabular-nums">
                      {res.dateTimeIso.replace('T', ' ')} · {res.guestPhone}
                    </div>
                    {res.notes && <div className="italic text-muted mt-0.5">{res.notes}</div>}
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      aria-label={`Status for ${res.guestName}`}
                      value={res.status}
                      onChange={(e) =>
                        void saveReservation({
                          ...res,
                          status: e.target.value as ReservationStatus,
                        })
                          .then(() => onFlash('Reservation status updated.'))
                          .catch((err) => onError(err instanceof Error ? err.message : 'Unable to update reservation.'))
                      }
                      className="input-field w-auto text-xs"
                    >
                      <option value="pending">Pending</option>
                      <option value="confirmed">Confirmed</option>
                      <option value="seated">Seated</option>
                      <option value="completed">Completed</option>
                      <option value="cancelled">Cancelled</option>
                    </select>
                    <button
                      type="button"
                      onClick={() =>
                        void deleteReservation(res.id)
                          .then(() => onFlash('Reservation deleted.'))
                          .catch((err) => onError(err instanceof Error ? err.message : 'Unable to delete reservation.'))
                      }
                      aria-label={`Delete reservation ${res.guestName}`}
                      className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-muted hover:text-tomato"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    );
  }

  // 3. EXPENSES
  if (section === 'expenses') {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="bg-card border border-hairline rounded-[6px] p-4">
            <div className="text-xs text-muted">Total Operating Expenses</div>
            <div className="font-display text-2xl font-semibold text-tomato tabular-nums mt-1">
              <CountUpNumber value={totalExpenses} formatter={formatRs} />
            </div>
          </div>
          <div className="bg-card border border-hairline rounded-[6px] p-4">
            <div className="text-xs text-muted">Expense Entries Logged</div>
            <div className="font-display text-2xl font-semibold text-ink tabular-nums mt-1">
              <CountUpNumber value={expenses.length} />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleAddExpense}
            className="lg:col-span-5 bg-card border border-hairline rounded-[6px] p-4 md:p-6 space-y-3"
          >
            <h2 className="font-display text-lg font-semibold text-ink flex items-center gap-2">
              <Wallet className="w-5 h-5 text-carrot" />
              Record Operating Expense
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="block text-xs font-medium text-muted">Category</span>
                <select
                  value={expCategory}
                  onChange={(e) => setExpCategory(e.target.value as ExpenseCategory)}
                  className="input-field"
                >
                  <option value="Ingredients">Ingredients</option>
                  <option value="Utilities">Utilities</option>
                  <option value="Rent">Rent</option>
                  <option value="Salaries">Salaries</option>
                  <option value="Maintenance">Maintenance</option>
                  <option value="Marketing">Marketing</option>
                  <option value="Other">Other</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="block text-xs font-medium text-muted">Date</span>
                <input
                  type="date"
                  required
                  value={expDateKey}
                  onChange={(e) => setExpDateKey(e.target.value)}
                  className="input-field tabular-nums"
                />
              </label>
            </div>
            <label className="block space-y-1">
              <span className="block text-xs font-medium text-muted">Expense Title</span>
              <input
                type="text"
                required
                value={expTitle}
                onChange={(e) => setExpTitle(e.target.value)}
                placeholder="e.g. WAPDA Electricity Bill"
                className="input-field"
              />
            </label>
            <label className="block space-y-1">
              <span className="block text-xs font-medium text-muted">Amount (Rs)</span>
              <input
                type="number"
                required
                min={1}
                value={expAmount}
                onChange={(e) => setExpAmount(e.target.value)}
                className="input-field tabular-nums"
              />
            </label>
            <label className="block space-y-1">
              <span className="block text-xs font-medium text-muted">Notes (optional)</span>
              <input
                type="text"
                value={expNotes}
                onChange={(e) => setExpNotes(e.target.value)}
                className="input-field"
              />
            </label>
            <button type="submit" disabled={busy} className="btn-primary w-full sm:w-auto text-xs">
              Record expense
            </button>
          </form>

          <section className="lg:col-span-7 bg-card border border-hairline rounded-[6px] p-4 md:p-6 space-y-3">
            <h2 className="font-display text-lg font-semibold text-ink">Expense Ledger</h2>
            {expenses.length === 0 ? (
              <p className="text-xs text-muted">No expenses logged yet.</p>
            ) : (
              <div className="divide-y divide-hairline text-xs">
                {expenses.map((exp) => (
                  <div key={exp.id} className="py-3 flex items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-ink">
                        {exp.title} · <span className="text-muted">{exp.category}</span>
                      </div>
                      <div className="text-muted tabular-nums">
                        {exp.dateKey} · by {exp.createdBy}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-semibold text-tomato tabular-nums">
                        {formatRs(exp.amount)}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          void deleteExpense(exp.id)
                            .then(() => onFlash('Expense deleted.'))
                            .catch((err) => onError(err instanceof Error ? err.message : 'Unable to delete expense.'))
                        }
                        aria-label={`Delete ${exp.title}`}
                        className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-muted hover:text-tomato"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    );
  }

  // 4. SHIFTS & CASH DRAWERS
  if (section === 'shifts') {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleAddShift}
            className="lg:col-span-5 bg-card border border-hairline rounded-[6px] p-4 md:p-6 space-y-3"
          >
            <h2 className="font-display text-lg font-semibold text-ink flex items-center gap-2">
              <Clock className="w-5 h-5 text-forest dark:text-kiwi" />
              Schedule Staff Shift
            </h2>
            <label className="block space-y-1">
              <span className="block text-xs font-medium text-muted">Staff Member</span>
              <select
                value={shiftStaffUid}
                onChange={(e) => setShiftStaffUid(e.target.value)}
                className="input-field"
              >
                {staff.map((s) => (
                  <option key={s.uid} value={s.uid}>
                    {s.name} ({s.role})
                  </option>
                ))}
              </select>
            </label>
            <div className="grid grid-cols-3 gap-2">
              <label className="space-y-1">
                <span className="block text-xs font-medium text-muted">Date</span>
                <input
                  type="date"
                  required
                  value={shiftDateKey}
                  onChange={(e) => setShiftDateKey(e.target.value)}
                  className="input-field tabular-nums text-xs"
                />
              </label>
              <label className="space-y-1">
                <span className="block text-xs font-medium text-muted">Start</span>
                <input
                  type="time"
                  required
                  value={shiftStart}
                  onChange={(e) => setShiftStart(e.target.value)}
                  className="input-field tabular-nums text-xs"
                />
              </label>
              <label className="space-y-1">
                <span className="block text-xs font-medium text-muted">End</span>
                <input
                  type="time"
                  required
                  value={shiftEnd}
                  onChange={(e) => setShiftEnd(e.target.value)}
                  className="input-field tabular-nums text-xs"
                />
              </label>
            </div>
            <button type="submit" disabled={busy || staff.length === 0} className="btn-primary w-full sm:w-auto text-xs">
              Schedule shift
            </button>
          </form>

          <section className="lg:col-span-7 bg-card border border-hairline rounded-[6px] p-4 md:p-6 space-y-3">
            <h2 className="font-display text-lg font-semibold text-ink">
              Shift Roster & Attendance ({shifts.length})
            </h2>
            {shifts.length === 0 ? (
              <p className="text-xs text-muted">No staff shifts scheduled yet.</p>
            ) : (
              <div className="divide-y divide-hairline text-xs">
                {shifts.map((sh) => (
                  <div key={sh.id} className="py-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-ink">
                        {sh.staffName} · <span className="capitalize text-muted">{sh.role}</span>
                      </div>
                      <div className="text-muted tabular-nums">
                        {sh.dateKey} · {sh.startTime}–{sh.endTime} ·{' '}
                        <strong className="capitalize">{sh.status.replace('_', ' ')}</strong>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {sh.status === 'scheduled' && (
                        <button
                          type="button"
                          onClick={() =>
                            void clockShiftAttendance(sh.id, 'clocked_in')
                              .then(() => onFlash(`${sh.staffName} clocked in.`))
                              .catch((err) => onError(err instanceof Error ? err.message : 'Unable to clock in.'))
                          }
                          className="btn-primary px-3 text-xs"
                        >
                          Clock in
                        </button>
                      )}
                      {sh.status === 'clocked_in' && (
                        <button
                          type="button"
                          onClick={() =>
                            void clockShiftAttendance(sh.id, 'clocked_out')
                              .then(() => onFlash(`${sh.staffName} clocked out.`))
                              .catch((err) => onError(err instanceof Error ? err.message : 'Unable to clock out.'))
                          }
                          className="btn-secondary px-3 text-xs"
                        >
                          Clock out
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          void deleteShift(sh.id)
                            .then(() => onFlash('Shift deleted.'))
                            .catch((err) => onError(err instanceof Error ? err.message : 'Unable to delete shift.'))
                        }
                        aria-label={`Delete shift for ${sh.staffName}`}
                        className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-muted hover:text-tomato"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        <section className="bg-card border border-hairline rounded-[6px] p-4 md:p-6 space-y-3">
          <h2 className="font-display text-lg font-semibold text-ink">
            Cash Drawer Reconciliation History ({cashDrawers.length})
          </h2>
          {cashDrawers.length === 0 ? (
            <p className="text-xs text-muted">
              No cash drawer shifts recorded yet. Cashiers open/close drawers from the POS Counter.
            </p>
          ) : (
            <div className="divide-y divide-hairline text-xs">
              {cashDrawers.map((cd) => (
                <div key={cd.id} className="py-3 flex flex-wrap items-center justify-between gap-3 tabular-nums">
                  <div>
                    <div className="font-semibold text-ink">
                      {cd.cashierName} · <span className="capitalize text-muted font-medium">{cd.status}</span>
                    </div>
                    <div className="text-muted">
                      Opening: {formatRs(cd.openingCash)} · Cash Sales: {formatRs(cd.cashSalesRecorded)} · Expected: {formatRs(cd.expectedCash)}
                    </div>
                  </div>
                  {cd.status === 'closed' && typeof cd.closingCashActual === 'number' && (
                    <div className="text-end">
                      <div className="font-semibold text-ink">
                        Counted: {formatRs(cd.closingCashActual)}
                      </div>
                      <div className={cd.variance === 0 ? 'text-forest dark:text-kiwi' : 'text-tomato font-semibold'}>
                        Variance: {formatRs(cd.variance || 0)}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    );
  }

  // 5. LOYALTY ACCOUNTS
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <form
        onSubmit={handleSaveLoyalty}
        className="lg:col-span-5 bg-card border border-hairline rounded-[6px] p-4 md:p-6 space-y-3"
      >
        <h2 className="font-display text-lg font-semibold text-ink flex items-center gap-2">
          <Award className="w-5 h-5 text-carrot" />
          Enroll / Adjust Loyalty Member
        </h2>
        <label className="block space-y-1">
          <span className="block text-xs font-medium text-muted">Customer Name</span>
          <input
            type="text"
            required
            value={loyName}
            onChange={(e) => setLoyName(e.target.value)}
            placeholder="e.g. Bilal Raza"
            className="input-field"
          />
        </label>
        <label className="block space-y-1">
          <span className="block text-xs font-medium text-muted">Phone Number</span>
          <input
            type="tel"
            required
            value={loyPhone}
            onChange={(e) => setLoyPhone(e.target.value)}
            placeholder="0300-1234567"
            className="input-field"
          />
        </label>
        <label className="block space-y-1">
          <span className="block text-xs font-medium text-muted">Initial / Bonus Points</span>
          <input
            type="number"
            value={loyPoints}
            onChange={(e) => setLoyPoints(e.target.value)}
            className="input-field tabular-nums"
          />
        </label>
        <button type="submit" disabled={busy} className="btn-primary w-full sm:w-auto text-xs">
          Save loyalty member
        </button>
      </form>

      <section className="lg:col-span-7 bg-card border border-hairline rounded-[6px] p-4 md:p-6 space-y-3">
        <h2 className="font-display text-lg font-semibold text-ink">
          Loyalty Members ({loyaltyAccounts.length})
        </h2>
        <p className="text-xs text-muted">
          Guests earn 1 point per Rs 100 spent at POS/Waiter checkout (1 point = Rs 5 discount).
        </p>
        {loyaltyAccounts.length === 0 ? (
          <p className="text-xs text-muted">No loyalty accounts yet.</p>
        ) : (
          <div className="divide-y divide-hairline text-xs">
            {loyaltyAccounts.map((acc) => (
              <div key={acc.id} className="py-3 flex items-center justify-between gap-2 tabular-nums">
                <div>
                  <div className="font-semibold text-ink">{acc.customerName}</div>
                  <div className="text-muted">
                    {acc.phone} · {acc.visits} visits · Spent {formatRs(acc.totalSpent)}
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-[4px] bg-sunshine text-forest font-semibold">
                  {acc.points} pts
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
