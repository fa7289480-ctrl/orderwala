import React from 'react';
import { formatRs } from '../../lib/pricing';
import type { OrderItem } from '../../types/models';

interface ReceiptCardProps {
  title?: string;
  subtitle?: string;
  items: OrderItem[];
  subtotal: number;
  tax: number;
  taxRate?: number;
  serviceCharge?: number;
  discount?: number;
  total: number;
  kitchenNote?: string;
  footerText?: string;
  lang?: 'en' | 'ur';
  children?: React.ReactNode;
}

export const ReceiptCard: React.FC<ReceiptCardProps> = ({
  title,
  subtitle,
  items,
  subtotal,
  tax,
  taxRate = 16,
  serviceCharge = 0,
  discount = 0,
  total,
  kitchenNote,
  footerText,
  lang = 'en',
  children,
}) => {
  return (
    <div className="bg-card border border-hairline rounded-[6px] p-4 sm:p-6 print-sheet">
      {(title || subtitle) && (
        <div className="pb-3 mb-3 border-b border-dashed border-hairline flex items-baseline justify-between gap-2">
          {title && <h3 className="font-display font-semibold text-base text-ink">{title}</h3>}
          {subtitle && <span className="text-xs text-muted tabular-nums">{subtitle}</span>}
        </div>
      )}

      <ul className="space-y-3 text-sm">
        {items.map((item, idx) => (
          <li key={`${item.menuItemId}-${idx}`} className="space-y-1">
            <div className="flex items-baseline">
              <span className="font-medium text-ink tabular-nums">
                {item.qty}x {lang === 'ur' && item.nameUr ? item.nameUr : item.nameEn}
                {item.variant ? ` (${item.variant})` : ''}
              </span>
              <span className="dotted-leader" aria-hidden="true" />
              <span className="font-medium text-ink tabular-nums shrink-0 text-end">
                {formatRs(item.price * item.qty)}
              </span>
            </div>
            {item.addons && item.addons.length > 0 && (
              <div className="text-xs text-muted ps-4">+ {item.addons.join(', ')}</div>
            )}
            {item.note && (
              <div className="text-xs italic text-muted ps-4">Note: {item.note}</div>
            )}
          </li>
        ))}
      </ul>

      {kitchenNote && (
        <div className="mt-4 border-s-2 border-sunshine ps-3 py-1 text-xs italic text-ink">
          {kitchenNote}
        </div>
      )}

      <div className="mt-4 pt-3 receipt-dashed space-y-2 text-sm">
        <div className="flex items-baseline justify-between text-muted">
          <span>{lang === 'ur' ? 'ذیلی کل' : 'Subtotal'}</span>
          <span className="tabular-nums text-end">{formatRs(subtotal)}</span>
        </div>
        <div className="flex items-baseline justify-between text-muted">
          <span>{lang === 'ur' ? `سیلز ٹیکس (${taxRate}%)` : `Sales tax (${taxRate}%)`}</span>
          <span className="tabular-nums text-end">{formatRs(tax)}</span>
        </div>
        {serviceCharge > 0 && (
          <div className="flex items-baseline justify-between text-muted">
            <span>{lang === 'ur' ? 'سروس چارج' : 'Service charge'}</span>
            <span className="tabular-nums text-end">{formatRs(serviceCharge)}</span>
          </div>
        )}
        {discount > 0 && (
          <div className="flex items-baseline justify-between text-forest dark:text-kiwi">
            <span>{lang === 'ur' ? 'رعایت' : 'Discount'}</span>
            <span className="tabular-nums text-end">-{formatRs(discount)}</span>
          </div>
        )}
        <div className="pt-2 mt-2 receipt-dashed flex items-baseline justify-between font-display font-semibold">
          <span className="text-base text-ink">{lang === 'ur' ? 'کل رقم' : 'Total'}</span>
          <span className="text-xl text-carrot tabular-nums text-end">{formatRs(total)}</span>
        </div>
      </div>

      {children && <div className="mt-4 pt-3 receipt-dashed">{children}</div>}

      {footerText && (
        <p className="mt-4 pt-3 receipt-dashed text-center text-xs text-muted">{footerText}</p>
      )}
    </div>
  );
};
