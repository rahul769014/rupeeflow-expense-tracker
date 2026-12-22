export function isReceiptDownloadEligible(payment) {
  return payment?.status === 'paid' && payment.receiptAvailable !== false;
}
