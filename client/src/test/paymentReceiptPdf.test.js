import { describe, expect, it } from 'vitest';
import { createPaymentReceiptPdf, isReceiptDownloadEligible } from '../utils/paymentReceiptPdf.js';

const paymentFixture = {
  status: 'paid',
  receiptAvailable: true,
  amount: 19900,
  razorpayOrderId: 'order_synthetic_456',
  razorpayPaymentId: 'pay_synthetic_123',
  paymentMethod: 'upi',
  verifiedAt: '2026-12-18T09:30:00.000Z',
};

describe('payment receipt PDF', () => {
  it('creates a one-page named PDF with accurate payment data and demo disclaimer', () => {
    const { doc, filename } = createPaymentReceiptPdf(paymentFixture, {
      name: 'Synthetic Test User',
      email: 'synthetic@example.test',
    });
    const output = doc.output();

    expect(filename).toBe('RupeeFlow_Receipt_pay_synthetic_123.pdf');
    expect(output.match(/\/Type \/Page\b/g)).toHaveLength(1);
    expect(output).toContain('Payment receipt');
    expect(output).toContain('Demo payment');
    expect(output).toContain('No real money charged');
    expect(output).toContain('INR 199.00');
    expect(output).toContain('pay_synthetic_123');
    expect(output).toContain('order_synthetic_456');
    expect(output).toContain('UPI');
    expect(output).toContain('It is not a GST invoice or tax invoice.');
    expect(output).not.toContain('Print receipt');
    expect(output).not.toContain('Download PDF');
    expect(output).not.toContain('Dashboard');
  });

  it('preserves unrecorded legacy metadata without inventing it', () => {
    const { doc } = createPaymentReceiptPdf({
      status: 'paid',
      amount: 19900,
      razorpayOrderId: 'order_synthetic_legacy',
    });
    const output = doc.output();

    expect(output).toContain('Not recorded in this legacy payment record');
    expect(output).toContain('Not recorded');
  });

  it('rejects receipts that are pending or explicitly ineligible', () => {
    expect(isReceiptDownloadEligible({ status: 'pending', receiptAvailable: false })).toBe(false);
    expect(isReceiptDownloadEligible({ status: 'paid', receiptAvailable: false })).toBe(false);
    expect(() => createPaymentReceiptPdf({ status: 'pending', amount: 19900 })).toThrow(
      'A verified paid payment is required to create a receipt.'
    );
  });
});
