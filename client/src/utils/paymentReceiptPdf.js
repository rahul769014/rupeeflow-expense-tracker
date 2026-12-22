import { jsPDF } from 'jspdf';
import { isReceiptDownloadEligible } from './paymentReceiptEligibility.js';

export { isReceiptDownloadEligible } from './paymentReceiptEligibility.js';

const PAGE_WIDTH = 210;
const PAGE_HEIGHT = 297;
const MARGIN = 18;

function cleanFilenamePart(value) {
  return String(value || '')
    .replace(/[^a-z0-9_-]/gi, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 80);
}

function formatInr(paise) {
  const value = Number(paise);
  if (!Number.isSafeInteger(value) || value < 0) return 'Not recorded';
  return `INR ${new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value / 100)}`;
}

function formatVerifiedDate(value) {
  if (!value) return 'Not recorded in this legacy payment record';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Not recorded';
  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function addDetail(doc, label, value, y) {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(91, 85, 105);
  doc.text(label.toUpperCase(), MARGIN, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.setTextColor(35, 31, 45);
  const lines = doc.splitTextToSize(String(value || 'Not recorded'), PAGE_WIDTH - MARGIN * 2);
  doc.text(lines, MARGIN, y + 6);
  return y + 9 + (lines.length - 1) * 4.5;
}

export function createPaymentReceiptPdf(payment, account = {}) {
  if (!isReceiptDownloadEligible(payment)) {
    throw new Error('A verified paid payment is required to create a receipt.');
  }

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const paymentReference = payment.razorpayPaymentId || payment.lastAttemptPaymentId || '';
  const orderReference = payment.razorpayOrderId || '';
  const filenameReference = cleanFilenamePart(paymentReference || orderReference) || 'PaymentReference';

  doc.setFillColor(237, 233, 254);
  doc.rect(0, 0, PAGE_WIDTH, 53, 'F');

  doc.setTextColor(91, 33, 182);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('RUPEEFLOW  /  TEST MODE', MARGIN, 17);

  doc.setTextColor(35, 31, 45);
  doc.setFontSize(22);
  doc.text('Payment receipt', MARGIN, 29);

  doc.setTextColor(76, 70, 89);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text('Demo payment  |  No real money charged', MARGIN, 38);

  doc.setFillColor(250, 249, 255);
  doc.setDrawColor(221, 214, 254);
  doc.roundedRect(MARGIN, 65, PAGE_WIDTH - MARGIN * 2, 29, 3, 3, 'FD');
  doc.setTextColor(91, 33, 182);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('PAYMENT VERIFIED', MARGIN + 7, 76);
  doc.setTextColor(35, 31, 45);
  doc.setFontSize(17);
  doc.text(formatInr(payment.amount), MARGIN + 7, 86);

  let y = 109;
  y = addDetail(doc, 'Account holder (current profile)', account.name || 'Not recorded', y);
  if (account.email) y = addDetail(doc, 'Account email', account.email, y);
  y = addDetail(doc, 'Verified on', formatVerifiedDate(payment.verifiedAt), y + 3);
  y = addDetail(doc, 'Order reference', orderReference || 'Not recorded', y + 3);
  y = addDetail(doc, 'Payment reference', paymentReference || 'Not recorded', y + 3);
  y = addDetail(doc, 'Payment method', payment.paymentMethod ? payment.paymentMethod.toUpperCase() : 'Not recorded', y + 3);
  y = addDetail(doc, 'Item', 'RupeeFlow Pro · 30-day access', y + 3);

  const disclaimerY = Math.min(Math.max(y + 8, 242), PAGE_HEIGHT - 35);
  doc.setDrawColor(221, 214, 254);
  doc.line(MARGIN, disclaimerY, PAGE_WIDTH - MARGIN, disclaimerY);
  doc.setTextColor(76, 70, 89);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text('This is a demo payment receipt for your records.', MARGIN, disclaimerY + 7);
  doc.text('It is not a GST invoice or tax invoice.', MARGIN, disclaimerY + 12);

  return {
    doc,
    filename: `RupeeFlow_Receipt_${filenameReference}.pdf`,
  };
}
