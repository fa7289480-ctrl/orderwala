import type { PaymentMethod } from '../types/models';

export interface PaymentRequest {
  orderId: string;
  amountRs: number;
  method: Exclude<PaymentMethod, 'unpaid'>;
  referenceNote?: string;
}

export interface PaymentReceipt {
  success: boolean;
  method: Exclude<PaymentMethod, 'unpaid'>;
  amountRs: number;
  transactionRef: string;
  recordedAtIso: string;
}

/**
 * Abstraction layer for payment collection.
 * Currently backed by manual POS entry (Cash, Card, JazzCash, Easypaisa).
 * Future gateways (JazzCash API, Easypaisa API, Stripe) implement this same contract.
 */
export interface PaymentProvider {
  readonly id: string;
  readonly label: string;
  recordPayment(request: PaymentRequest): Promise<PaymentReceipt>;
}

export class ManualPaymentProvider implements PaymentProvider {
  readonly id = 'manual-pos';
  readonly label = 'Manual POS Entry';

  async recordPayment(request: PaymentRequest): Promise<PaymentReceipt> {
    if (request.amountRs < 0) {
      throw new Error('Payment amount cannot be negative.');
    }
    return {
      success: true,
      method: request.method,
      amountRs: Math.round(request.amountRs),
      transactionRef: `POS-${request.method.toUpperCase()}-${Date.now().toString().slice(-6)}`,
      recordedAtIso: new Date().toISOString(),
    };
  }
}

export const defaultPaymentProvider: PaymentProvider = new ManualPaymentProvider();
