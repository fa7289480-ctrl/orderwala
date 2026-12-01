import React, { useEffect, useRef, useState } from 'react';
import { deleteDoc, doc, onSnapshot, setDoc, serverTimestamp } from 'firebase/firestore';
import { ImagePlus, Trash2, X } from 'lucide-react';
import { requireDb } from '../../lib/firebase';

export interface PaymentQrEntry {
  id: string;
  imageData: string;
  methodName: string;
  accountTitle: string;
  accountNumber: string;
}

export interface RestaurantPaymentSettings {
  restaurantId: string;
  qrs: PaymentQrEntry[];
  updatedAt?: unknown;
}

const MAX_FILE_BYTES = 2 * 1024 * 1024;
const MAX_IMAGE_CHARS = 220_000;
const PAYMENT_METHODS = ['JazzCash', 'Easypaisa', 'Bank / Raast'] as const;

async function compressQr(file: File): Promise<string> {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
    throw new Error('Sirf PNG, JPG ya WEBP image upload karein.');
  }
  if (file.size > MAX_FILE_BYTES) throw new Error('Image 2MB se chhoti honi chahiye.');
  const source = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = source;
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('Image read nahi ho saki.'));
    });
    const scale = Math.min(1, 600 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Image compression supported nahi hai.');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    let quality = 0.8;
    let data = canvas.toDataURL('image/webp', quality);
    while (data.length > MAX_IMAGE_CHARS && quality > 0.35) {
      quality -= 0.1;
      data = canvas.toDataURL('image/webp', quality);
    }
    if (data.length > MAX_IMAGE_CHARS) throw new Error('QR image compress hone ke baad bhi bohat bari hai. Clear QR image use karein.');
    return data;
  } finally {
    URL.revokeObjectURL(source);
  }
}

const emptyQr = (id: string): PaymentQrEntry => ({
  id,
  imageData: '',
  methodName: 'JazzCash',
  accountTitle: '',
  accountNumber: '',
});

export const PaymentQrSettings: React.FC<{ restaurantId: string }> = ({ restaurantId }) => {
  const [qrs, setQrs] = useState<PaymentQrEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const settingsRef = doc(requireDb(), 'restaurants', restaurantId, 'settings', 'payment');

  useEffect(() => onSnapshot(settingsRef, (snap) => {
    const data = snap.exists() ? snap.data() as RestaurantPaymentSettings : null;
    setQrs((data?.qrs || []).slice(0, 3));
    setLoading(false);
  }, (err) => {
    setError(err.message || 'Payment settings load nahi ho sakin.');
    setLoading(false);
  }), [restaurantId]);

  const save = async (next: PaymentQrEntry[]) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const clean = next.slice(0, 3);
      const approxBytes = new Blob([JSON.stringify(clean)]).size;
      if (approxBytes > 850_000) throw new Error('QR settings 1MB Firestore limit se neeche rehni chahiye. Images compress karein.');
      await setDoc(settingsRef, { restaurantId, qrs: clean, updatedAt: serverTimestamp() });
      setQrs(clean);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save nahi ho saka.');
    } finally {
      setBusy(false);
    }
  };

  const addQr = () => {
    if (qrs.length >= 3) return;
    const next = [...qrs, emptyQr(crypto.randomUUID())];
    setQrs(next);
    // Save the new entry after an image has been selected.
  };

  const updateQr = (id: string, patch: Partial<PaymentQrEntry>) => {
    setQrs((current) => current.map((qr) => qr.id === id ? { ...qr, ...patch } : qr));
  };

  const handleImage = async (id: string, file?: File) => {
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      const imageData = await compressQr(file);
      const next = qrs.map((qr) => qr.id === id ? { ...qr, imageData } : qr);
      const approxBytes = new Blob([JSON.stringify(next)]).size;
      if (approxBytes > 850_000) throw new Error('Combined QR images 1MB document limit ke qareeb hain. Smaller images use karein.');
      await setDoc(settingsRef, { restaurantId, qrs: next, updatedAt: serverTimestamp() });
      setQrs(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Image save nahi ho saki.');
    } finally {
      setBusy(false);
      const input = inputRefs.current[id];
      if (input) input.value = '';
    }
  };

  const removeQr = async (id: string) => {
    const next = qrs.filter((qr) => qr.id !== id);
    if (next.length === 0) {
      setBusy(true);
      try {
        await deleteDoc(settingsRef);
        setQrs([]);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'QR remove nahi ho saka.');
      } finally { setBusy(false); }
    } else {
      await save(next);
    }
  };

  if (loading) return <section className="bg-card border border-hairline rounded-[6px] p-4">Payment QR settings loading…</section>;

  return (
    <section className="bg-card border border-hairline rounded-[6px] p-4 md:p-6 space-y-4">
      <div>
        <h2 className="font-display text-lg font-semibold text-ink">Payment QR</h2>
        <p className="text-sm text-muted mt-1">JazzCash, Easypaisa ya bank Raast QR add karein. Maximum 3 QR codes.</p>
        <p className="text-xs text-muted mt-2">Customer ka payment seedha aapke account mein jata hai. OrderWala paisa receive ya hold nahi karta.</p>
      </div>
      {qrs.map((qr, index) => (
        <div key={qr.id} className="border border-hairline rounded-[6px] p-3 sm:p-4 space-y-3">
          <div className="flex items-center justify-between">
            <strong className="text-sm text-ink">Payment QR {index + 1}</strong>
            <button type="button" onClick={() => void removeQr(qr.id)} disabled={busy} className="min-h-[44px] px-3 inline-flex items-center gap-2 text-sm text-red-600">
              <Trash2 className="w-4 h-4" /> Remove
            </button>
          </div>
          {qr.imageData ? <img src={qr.imageData} alt={qr.methodName + ' payment QR preview'} className="w-40 h-40 object-contain rounded border border-hairline bg-white" /> : <div className="w-40 h-40 border border-dashed border-hairline rounded flex flex-col items-center justify-center text-muted"><ImagePlus className="w-7 h-7" /><span className="text-xs mt-2">QR not uploaded</span></div>}
          <input ref={(el) => { inputRefs.current[qr.id] = el; }} type="file" accept="image/png,image/jpeg,image/webp" className="block w-full text-sm" onChange={(e) => void handleImage(qr.id, e.target.files?.[0])} />
          {qr.imageData && <button type="button" onClick={() => inputRefs.current[qr.id]?.click()} disabled={busy} className="min-h-[44px] px-4 rounded border border-hairline text-sm">Replace image</button>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="text-xs text-muted space-y-1">Method name<select className="input-field" value={qr.methodName} onChange={(e) => updateQr(qr.id, { methodName: e.target.value })} onBlur={() => { if (qrs.every((item) => item.imageData)) void save(qrs); }}>{PAYMENT_METHODS.map((method) => <option key={method}>{method}</option>)}</select></label>
            <label className="text-xs text-muted space-y-1">Account title<input className="input-field" maxLength={80} value={qr.accountTitle} onChange={(e) => updateQr(qr.id, { accountTitle: e.target.value })} onBlur={() => { if (qrs.every((item) => item.imageData)) void save(qrs); }} placeholder="Account holder name" /></label>
            <label className="text-xs text-muted space-y-1 sm:col-span-2">Account number (optional)<input className="input-field" maxLength={40} value={qr.accountNumber} onChange={(e) => updateQr(qr.id, { accountNumber: e.target.value })} onBlur={() => void save(qrs)} placeholder="Wallet / bank account number" /></label>
          </div>
        </div>
      ))}
      {qrs.length < 3 && <button type="button" onClick={addQr} disabled={busy} className="min-h-[48px] px-4 rounded-[6px] bg-[#19532B] text-white text-sm font-semibold">+ Add payment QR</button>}
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {busy && <p className="text-xs text-muted">Saving…</p>}
    </section>
  );
};
