import React, { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { BottomSheetModal } from './MotionPrimitives';
import { requireDb } from '../../lib/firebase';
import { formatRs } from '../../lib/pricing';
import { markOrdersPaidOnline } from '../../services/firestoreService';
import type { Order } from '../../types/models';

interface QrEntry { id: string; imageData: string; methodName: string; accountTitle: string; accountNumber: string; }
interface PaymentSettings { restaurantId: string; qrs: QrEntry[]; }

export const WaiterPaymentQrModal: React.FC<{
  open: boolean;
  restaurantId: string;
  waiterUid: string;
  orders: Order[];
  onClose: () => void;
  onPaid: () => void;
}> = ({ open, restaurantId, waiterUid, orders, onClose, onPaid }) => {
  const [qrs, setQrs] = useState<QrEntry[]>([]);
  const [selected, setSelected] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!open || !restaurantId) return;
    return onSnapshot(doc(requireDb(), 'restaurants', restaurantId, 'settings', 'payment'), (snap) => {
      const data = snap.exists() ? snap.data() as PaymentSettings : null;
      setQrs((data?.qrs || []).filter((q) => typeof q.imageData === 'string' && q.imageData.startsWith('data:image/')).slice(0, 3));
      setSelected(0);
    }, (err) => setError(err.message));
  }, [open, restaurantId]);
  const total = orders.reduce((sum, order) => sum + order.total, 0);
  const qr = qrs[selected];
  const confirmPaid = async () => {
    if (!qr || !window.confirm('Kya customer ne payment kar di hai? Confirm karne se bill PAID mark ho jayega.')) return;
    setBusy(true);
    setError('');
    try {
      await markOrdersPaidOnline({ orderIds: orders.map((order) => order.id), waiterUid, restaurantId });
      onPaid();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment status update nahi ho saka.');
    } finally { setBusy(false); }
  };
  return (
    <BottomSheetModal open={open} onClose={onClose} ariaLabel="Online payment QR" maxWidthClass="max-w-xl">
      <div className="min-h-[80vh] p-4 sm:p-6 flex flex-col items-center justify-center gap-4 text-center">
        <h2 className="text-xl font-semibold text-ink">Online payment</h2>
        <p className="text-2xl font-bold text-[#19532B]">{formatRs(total)}</p>
        <p className="text-sm text-muted">{orders[0]?.tableLabel || 'Bill'}</p>
        {qrs.length === 0 ? (
          <p className="rounded bg-cream p-5 text-sm text-ink">Owner ne abhi QR add nahi kiya.</p>
        ) : (
          <>
            {qrs.length > 1 && <div className="flex flex-wrap justify-center gap-2">{qrs.map((item, index) => <button key={item.id} type="button" onClick={() => setSelected(index)} className={selected === index ? 'btn-primary min-h-[44px]' : 'btn-secondary min-h-[44px]'}>{item.methodName}</button>)}</div>}
            <img src={qr.imageData} alt={qr.methodName + ' payment QR'} className="w-64 h-64 sm:w-80 sm:h-80 object-contain bg-white rounded border border-hairline" />
            <p className="font-semibold text-ink">{qr.methodName}</p>
            {qr.accountTitle && <p className="text-sm text-muted">Account title: {qr.accountTitle}</p>}
            {qr.accountNumber && <p className="text-sm text-muted">Account: {qr.accountNumber}</p>}
            <p className="text-xs text-muted">Payment seedha owner ke account mein jati hai. OrderWala paisa hold nahi karta.</p>
            <button type="button" onClick={() => void confirmPaid()} disabled={busy} className="btn-primary min-h-[50px] w-full">{busy ? 'Confirming…' : 'Payment received'}</button>
          </>
        )}
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <button type="button" onClick={onClose} className="btn-secondary min-h-[44px] w-full">Close</button>
      </div>
    </BottomSheetModal>
  );
};
