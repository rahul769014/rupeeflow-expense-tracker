import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
import { Button } from '../components/common/Button.jsx';
import { Card } from '../components/common/Card.jsx';
import { EmptyState } from '../components/common/EmptyState.jsx';
import { Modal } from '../components/common/Modal.jsx';
import { Skeleton } from '../components/common/Skeleton.jsx';
import { StatusBanner } from '../components/common/StatusBanner.jsx';
import { fetchPaymentHistorySummary, reconcileRazorpayPayment } from '../services/paymentService.js';
import { formatInrFromPaise } from '../utils/formatCurrency.js';
import { formatDisplayDate } from '../utils/formatDate.js';
import { isReceiptDownloadEligible } from '../utils/paymentReceiptEligibility.js';
import { useSubscriptionTimer } from '../utils/subscriptionTimer.js';

const STATUS_META = {
  paid: {
    label: 'Paid',
    className: 'bg-income-container text-on-income-container',
  },
  failed: {
    label: 'Failed',
    className: 'bg-expense-container text-on-expense-container',
  },
  cancelled: {
    label: 'Cancelled',
    className: 'bg-surface-subtle text-on-surface-variant border border-outline-variant',
  },
  pending: {
    label: 'Pending',
    className: 'bg-amber-50 text-amber-800 border border-amber-200',
  },
  created: {
    label: 'Pending',
    className: 'bg-amber-50 text-amber-800 border border-amber-200',
  },
};

// Earlier API responses did not include receiptAvailable. Persisted paid status
// was written only after server-side payment verification, so accept that
// legacy response unless the current server explicitly denies receipt access.
function formatInrTwoDecimals(paise = 0) {
  const rupees = Number(paise || 0) / 100;
  return `₹${new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(rupees)}`;
}

export function PaymentHistoryPage() {
  const user = useSelector((state) => state.auth.user);
  const isPro = Boolean(user?.isPro);
  const isProExpired = Boolean(user?.isProExpired);

  const [payments, setPayments] = useState([]);
  const [membershipExpiresAt, setMembershipExpiresAt] = useState(user?.proExpiresAt || null);
  const [apiDaysRemaining, setApiDaysRemaining] = useState(user?.daysRemaining ?? 0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedReceipt, setSelectedReceipt] = useState(null);
  const [receiptPdfLoading, setReceiptPdfLoading] = useState(false);
  const [receiptPdfError, setReceiptPdfError] = useState('');
  const [reconcilingId, setReconcilingId] = useState('');
  const [statusMessage, setStatusMessage] = useState('');

  const effectiveExpiresAt = membershipExpiresAt || user?.proExpiresAt || null;
  const timer = useSubscriptionTimer(effectiveExpiresAt, isPro);
  const effectiveDaysRemaining = timer.hasExpiry ? timer.daysRemaining : apiDaysRemaining;

  async function downloadReceiptPdf() {
    if (!isReceiptDownloadEligible(selectedReceipt) || receiptPdfLoading) return;
    setReceiptPdfLoading(true);
    setReceiptPdfError('');
    try {
      const { createPaymentReceiptPdf } = await import('../utils/paymentReceiptPdf.js');
      const { doc, filename } = createPaymentReceiptPdf(selectedReceipt, user);
      doc.save(filename);
    } catch {
      setReceiptPdfError('Could not create the receipt PDF. Please try again.');
    } finally {
      setReceiptPdfLoading(false);
    }
  }

  const loadPayments = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const summary = await fetchPaymentHistorySummary();
      setPayments(summary.payments);
      setMembershipExpiresAt(summary.membershipExpiresAt);
      setApiDaysRemaining(summary.daysRemaining);
    } catch (err) {
      setError(err?.message || 'Unable to load payment history.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPayments();
  }, [loadPayments]);

  const paidPayments = useMemo(
    () => payments.filter((item) => item.status === 'paid'),
    [payments]
  );

  const totalPaidPaise = useMemo(
    () => paidPayments.reduce((sum, item) => sum + Number(item.amount || 0), 0),
    [paidPayments]
  );

  const filteredPayments = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return payments.filter((payment) => {
      const matchesStatus = statusFilter === 'all' || payment.status === statusFilter;
      if (!matchesStatus) return false;
      if (!query) return true;

      const paymentId = (payment.razorpayPaymentId || '').toLowerCase();
      const orderId = (payment.razorpayOrderId || '').toLowerCase();
      return (
        String(payment.createdAt || '').toLowerCase().includes(query) ||
        paymentId.includes(query) ||
        orderId.includes(query)
      );
    });
  }, [payments, searchQuery, statusFilter]);

  const handleReconcile = async (payment) => {
    setReconcilingId(payment.id);
    setStatusMessage('');
    try {
      const result = await reconcileRazorpayPayment(payment.razorpayOrderId);
      setStatusMessage(result.status === 'paid'
        ? 'Payment confirmed. Your receipt is ready.'
        : result.status === 'failed'
          ? 'Razorpay reports that this payment attempt failed.'
          : result.status === 'cancelled'
            ? 'No payment was found for the closed checkout.'
            : 'Payment is still pending with Razorpay.');
      await loadPayments();
    } catch (err) {
      setStatusMessage(err?.message || 'Unable to check payment status. Try again later.');
    } finally {
      setReconcilingId('');
    }
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Top KPI Cards */}
      <section aria-label="Billing summary" className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
        <article className="bg-surface-card rounded-md border border-outline-variant p-4 shadow-sm flex flex-col justify-between gap-2">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-body text-body-sm text-on-surface-variant">Current Plan</p>
              <h2 className="font-headline text-headline-md text-on-surface mt-0.5">
                {isPro ? 'RupeeFlow Pro' : isProExpired ? 'Pro Expired' : 'Free Plan'}
              </h2>
            </div>
            <span
              className={[
                'px-2.5 py-0.5 rounded-full font-label text-label-md shrink-0 tabular-nums',
                isPro
                  ? 'bg-income-container text-on-income-container'
                  : isProExpired
                    ? 'bg-amber-50 text-amber-800 border border-amber-200'
                    : 'bg-surface-subtle text-on-surface-variant border border-outline-variant',
              ].join(' ')}
            >
              {isPro
                ? `Active · ${effectiveDaysRemaining}d left`
                : isProExpired
                  ? 'Expired'
                  : 'Free'}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
              {isPro
                ? timer.hasExpiry
                  ? timer.countdownText
                  : `${effectiveDaysRemaining} days remaining`
                : isProExpired
                  ? 'Your 30-day plan has ended'
                  : 'Upgrade anytime for full Pro access'}
            </p>
            {isProExpired && (
              <Link
                to="/upgrade"
                className="font-label text-label-md text-primary hover:text-primary-hover shrink-0"
              >
                Renew Now →
              </Link>
            )}
          </div>
        </article>

        <article className="bg-surface-card rounded-md border border-outline-variant p-4 shadow-sm flex flex-col justify-between gap-2">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-body text-body-sm text-on-surface-variant">Membership expiry</p>
              <p className="font-headline text-headline-md text-on-surface tabular-nums mt-0.5">
                {isPro && effectiveExpiresAt ? formatDisplayDate(effectiveExpiresAt) : '—'}
              </p>
            </div>
            <span className="w-9 h-9 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">event</span>
            </span>
          </div>
          <p className="font-body text-body-sm text-on-surface-variant">
            {isPro ? 'One-time 30-day access · manual renewal' : isProExpired && effectiveExpiresAt ? `Expired ${formatDisplayDate(effectiveExpiresAt)}` : 'No active paid membership'}
          </p>
        </article>

        <article className="bg-surface-card rounded-md border border-outline-variant p-4 shadow-sm flex flex-col justify-between gap-2">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-body text-body-sm text-on-surface-variant">Total Paid</p>
              <p className="font-headline text-headline-md text-on-surface tabular-nums mt-0.5">
                {formatInrFromPaise(totalPaidPaise)}
              </p>
            </div>
            <span className="w-9 h-9 rounded-full bg-income-container text-on-income-container flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                receipt_long
              </span>
            </span>
          </div>
          <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
            {paidPayments.length} {paidPayments.length === 1 ? 'verified payment' : 'verified payments'}
          </p>
        </article>
      </section>

      {/* Payment history */}
      <Card className="p-0 overflow-hidden">
        <div className="p-4 sm:p-6 border-b border-outline-variant flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="font-headline text-title-lg text-on-surface">
              Payment history
            </h2>
            <p className="font-body text-body-sm text-on-surface-variant">
              Review payment attempts and print receipts for confirmed demo payments. Receipts are not tax invoices.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <div className="relative flex items-center sm:w-56">
              <span
                className="absolute left-3 text-on-surface-variant pointer-events-none flex items-center"
                aria-hidden="true"
              >
                <span className="material-symbols-outlined text-title-md">search</span>
              </span>
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search payment or order ID"
                aria-label="Search payment or order ID"
                className="w-full rounded border border-outline-variant bg-surface-card pl-9 pr-3 py-2 font-body text-body-sm text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </div>

            <select
              aria-label="Filter payments by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded border border-outline-variant bg-surface-card px-3 py-2 font-body text-body-sm text-on-surface focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            >
              <option value="all">All Statuses</option>
              <option value="paid">Paid</option>
              <option value="failed">Failed</option>
              <option value="pending">Pending</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>
        </div>

        {error && (
          <div className="p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex-1">
              <StatusBanner variant="error" message={error} />
            </div>
            <Button variant="secondary" size="sm" onClick={loadPayments}>
              Retry
            </Button>
          </div>
        )}

        {statusMessage && <div className="px-4 sm:px-6 pt-4"><StatusBanner variant="info" message={statusMessage} /></div>}

        {loading ? (
          <div className="p-6 flex flex-col gap-3">
            {[0, 1, 2].map((idx) => (
              <Skeleton key={idx} className="h-11 w-full" />
            ))}
          </div>
        ) : payments.length === 0 ? (
          <EmptyState
            icon="receipt_long"
            title="No payments yet"
            description="Your Razorpay Test Mode payment attempts will appear here."
          />
        ) : filteredPayments.length === 0 ? (
          <EmptyState
            icon="search_off"
            title="No matching payments"
            description="Try clearing your search or selecting a different status filter."
            actionLabel="Reset Filters"
            onAction={() => {
              setSearchQuery('');
              setStatusFilter('all');
            }}
          />
        ) : (
          <div className="sm:overflow-x-auto">
            <table className="w-full text-left border-collapse block sm:table">
              <thead className="hidden sm:table-header-group bg-surface border-b border-outline-variant">
                <tr>
                  <th scope="col" className="px-4 py-3 text-on-surface-variant uppercase">
                    <span className="font-label text-label-md">Order date</span>
                  </th>
                  <th scope="col" className="px-4 py-3 text-on-surface-variant uppercase">
                    <span className="font-label text-label-md">Payment / order reference</span>
                  </th>
                  <th scope="col" className="px-4 py-3 text-on-surface-variant uppercase">
                    <span className="font-label text-label-md">Method</span>
                  </th>
                  <th scope="col" className="px-4 py-3 text-on-surface-variant uppercase">
                    <span className="font-label text-label-md">Verified date</span>
                  </th>
                  <th scope="col" className="px-4 py-3 text-on-surface-variant uppercase text-right">
                    <span className="font-label text-label-md">Amount</span>
                  </th>
                  <th scope="col" className="px-4 py-3 text-on-surface-variant uppercase text-right">
                    <span className="font-label text-label-md">Status</span>
                  </th>
                  <th scope="col" className="px-4 py-3 text-on-surface-variant uppercase text-right">
                    <span className="font-label text-label-md">Receipt</span>
                  </th>
                </tr>
              </thead>
              <tbody className="block sm:table-row-group divide-y divide-outline-variant">
                {filteredPayments.map((payment) => {
                  const statusInfo = STATUS_META[payment.status] || STATUS_META.created;
                  const paymentIdDisplay = payment.razorpayPaymentId || payment.lastAttemptPaymentId || payment.razorpayOrderId;

                  return (
                    <tr
                      key={payment.id}
                      className="block sm:table-row p-4 sm:p-0 hover:bg-surface transition-colors duration-state-change"
                    >
                      <td className="flex items-center justify-between gap-2 pb-1 sm:table-cell sm:px-4 sm:py-3 text-on-surface font-medium">
                        <span className="sm:hidden font-label text-label-md text-on-surface-variant">
                          Order date
                        </span>
                        <span className="font-body text-body-md">{formatDisplayDate(payment.createdAt)}</span>
                      </td>
                      <td className="flex items-center justify-between gap-2 py-1 sm:table-cell sm:px-4 sm:py-3 text-on-surface-variant">
                        <span className="sm:hidden font-label text-label-md text-on-surface-variant">
                          Reference
                        </span>
                        <code className="font-mono text-body-sm text-on-surface-variant truncate max-w-[180px] sm:max-w-none">
                          {paymentIdDisplay}
                        </code>
                      </td>
                      <td className="flex items-center justify-between gap-2 py-1 sm:table-cell sm:px-4 sm:py-3 text-on-surface-variant whitespace-nowrap">
                        <span className="sm:hidden font-label text-label-md text-on-surface-variant">
                          Method
                        </span>
                        <span className="font-body text-body-sm">{payment.paymentMethod ? payment.paymentMethod.toUpperCase() : 'Not recorded'}</span>
                      </td>
                      <td className="flex items-center justify-between gap-2 py-1 sm:table-cell sm:px-4 sm:py-3 text-on-surface-variant tabular-nums whitespace-nowrap">
                        <span className="sm:hidden font-label text-label-md text-on-surface-variant">
                          Verified date
                        </span>
                        <span className="font-body text-body-md">
                          {payment.verifiedAt ? formatDisplayDate(payment.verifiedAt) : 'Not recorded'}
                        </span>
                      </td>
                      <td className="flex items-center justify-between gap-2 py-1 sm:table-cell sm:px-4 sm:py-3 sm:text-right font-semibold tabular-nums whitespace-nowrap text-on-surface">
                        <span className="sm:hidden font-label text-label-md text-on-surface-variant">
                          Amount
                        </span>
                        <span className="font-body text-body-md">
                          {formatInrTwoDecimals(payment.amount)}
                        </span>
                      </td>
                      <td className="flex items-center justify-between gap-2 py-1 sm:table-cell sm:px-4 sm:py-3 sm:text-right whitespace-nowrap">
                        <span className="sm:hidden font-label text-label-md text-on-surface-variant">
                          Status
                        </span>
                        <span
                          className={[
                            'inline-flex items-center px-2.5 py-0.5 rounded-full font-label text-label-md',
                            statusInfo.className,
                          ].join(' ')}
                        >
                          {statusInfo.label}
                        </span>
                      </td>
                      <td className="flex items-center justify-between gap-2 pt-1.5 sm:table-cell sm:px-4 sm:py-3 sm:text-right whitespace-nowrap">
                        <span className="sm:hidden font-label text-label-md text-on-surface-variant">
                          {isReceiptDownloadEligible(payment) ? 'Receipt' : 'Check status'}
                        </span>
                        {isReceiptDownloadEligible(payment) ? (
                          <Button
                            variant="secondary"
                            size="sm"
                            aria-label={`View receipt for ${paymentIdDisplay}`}
                            onClick={() => { setSelectedReceipt(payment); setReceiptPdfError(''); }}
                          >
                            Receipt
                          </Button>
                        ) : (
                          <Button
                            variant="secondary"
                            size="sm"
                            loading={reconcilingId === payment.id}
                            aria-label={`Recheck payment ${payment.razorpayOrderId}`}
                            onClick={() => handleReconcile(payment)}
                          >
                            Recheck
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {!loading && payments.length === 0 && !error && (
          <div className="px-6 pb-6 flex justify-center">
            <Link
              to="/upgrade"
              className="inline-flex items-center gap-2 px-4 py-2 rounded bg-primary text-on-primary font-label text-label-md hover:bg-primary-hover transition-colors"
            >
              ⚡ Upgrade to Pro (₹199)
            </Link>
          </div>
        )}
      </Card>

      {/* Printable receipt; only paid, verified records can open this dialog. */}
      <Modal
        isOpen={isReceiptDownloadEligible(selectedReceipt)}
        onClose={() => setSelectedReceipt(null)}
        title="Demo payment receipt"
        footer={
          <div className="payment-receipt-no-print flex gap-3">
            <Button variant="secondary" onClick={() => setSelectedReceipt(null)}>Close</Button>
            <Button onClick={() => window.print()}>Print receipt</Button>
            <Button loading={receiptPdfLoading} onClick={downloadReceiptPdf}>
              {receiptPdfLoading ? 'Preparing PDF…' : 'Download PDF'}
            </Button>
          </div>
        }
      >
        {isReceiptDownloadEligible(selectedReceipt) && (
          <article id="payment-receipt-print" className="p-6 sm:p-8 flex flex-col gap-5 text-on-surface">
            {receiptPdfError && <p role="alert" className="rounded-xl bg-expense-container p-3 text-body-sm text-on-expense-container">{receiptPdfError}</p>}
            <header className="border-b border-outline-variant pb-4">
              <p className="font-label text-label-md uppercase tracking-wide text-primary">RupeeFlow · Test Mode</p>
              <h3 className="mt-1 font-headline text-title-lg">Payment receipt</h3>
              <p className="mt-1 font-body text-body-sm text-on-surface-variant">Demo payment · No real money charged</p>
            </header>
            <div className="flex items-center justify-between gap-4 rounded-xl bg-income-container p-4">
              <span className="font-label text-label-md text-on-income-container">Payment verified</span>
              <span className="font-headline text-title-lg font-semibold tabular-nums text-on-income-container">
                {formatInrTwoDecimals(selectedReceipt.amount)}
              </span>
            </div>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 text-body-sm">
              <div><dt className="text-on-surface-variant">Customer</dt><dd className="mt-1 font-medium">{user?.name || 'RupeeFlow User'}</dd><dd className="text-on-surface-variant">{user?.email || ''}</dd></div>
              <div><dt className="text-on-surface-variant">Verified on</dt><dd className="mt-1 font-medium">{selectedReceipt.verifiedAt ? formatDisplayDate(selectedReceipt.verifiedAt) : 'Not recorded in this legacy payment record'}</dd></div>
              <div><dt className="text-on-surface-variant">Order reference</dt><dd className="mt-1 break-all font-mono">{selectedReceipt.razorpayOrderId}</dd></div>
              <div><dt className="text-on-surface-variant">Payment reference</dt><dd className="mt-1 break-all font-mono">{selectedReceipt.razorpayPaymentId}</dd></div>
              <div><dt className="text-on-surface-variant">Payment method</dt><dd className="mt-1 font-medium">{selectedReceipt.paymentMethod ? selectedReceipt.paymentMethod.toUpperCase() : 'Not recorded'}</dd></div>
              <div><dt className="text-on-surface-variant">Item</dt><dd className="mt-1 font-medium">RupeeFlow Pro · 30-day access</dd></div>
            </dl>
            <p className="border-t border-outline-variant pt-4 font-body text-body-sm text-on-surface-variant">
              This is a demo payment receipt for your records. It is not a GST invoice or tax invoice.
            </p>
          </article>
        )}
      </Modal>
    </div>
  );
}
