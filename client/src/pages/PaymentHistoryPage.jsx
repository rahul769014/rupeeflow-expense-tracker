import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
import { Button } from '../components/common/Button.jsx';
import { Card } from '../components/common/Card.jsx';
import { EmptyState } from '../components/common/EmptyState.jsx';
import { Modal } from '../components/common/Modal.jsx';
import { Skeleton } from '../components/common/Skeleton.jsx';
import { StatusBanner } from '../components/common/StatusBanner.jsx';
import { fetchPaymentHistorySummary } from '../services/paymentService.js';
import { formatInrFromPaise } from '../utils/formatCurrency.js';
import { formatDisplayDate } from '../utils/formatDate.js';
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
  created: {
    label: 'Pending',
    className: 'bg-amber-50 text-amber-800 border border-amber-200',
  },
};

function formatBillingMonth(isoDate) {
  if (!isoDate) return '—';
  const dt = new Date(isoDate);
  if (Number.isNaN(dt.getTime())) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(dt);
}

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
  const [nextBillingDate, setNextBillingDate] = useState(user?.proExpiresAt || null);
  const [apiDaysRemaining, setApiDaysRemaining] = useState(user?.daysRemaining ?? 0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedInvoice, setSelectedInvoice] = useState(null);

  const effectiveExpiresAt = nextBillingDate || user?.proExpiresAt || null;
  const timer = useSubscriptionTimer(effectiveExpiresAt, isPro);
  const effectiveDaysRemaining = timer.hasExpiry ? timer.daysRemaining : apiDaysRemaining;

  const loadPayments = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const summary = await fetchPaymentHistorySummary();
      setPayments(summary.payments);
      setNextBillingDate(summary.nextBillingDate);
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

      const billingMonth = formatBillingMonth(payment.createdAt).toLowerCase();
      const paymentId = (payment.razorpayPaymentId || '').toLowerCase();
      const orderId = (payment.razorpayOrderId || '').toLowerCase();
      return (
        billingMonth.includes(query) ||
        paymentId.includes(query) ||
        orderId.includes(query)
      );
    });
  }, [payments, searchQuery, statusFilter]);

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
              <p className="font-body text-body-sm text-on-surface-variant">Next Monthly Charge</p>
              <p className="font-headline text-headline-md text-on-surface tabular-nums mt-0.5">
                {isPro ? '₹199.00' : '₹0.00'}
              </p>
            </div>
            <span className="w-9 h-9 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                payments
              </span>
            </span>
          </div>
          <p className="font-body text-body-sm text-on-surface-variant">
            {isPro && effectiveExpiresAt
              ? `Renews on ${formatDisplayDate(effectiveExpiresAt)}`
              : isProExpired && effectiveExpiresAt
                ? `Expired on ${formatDisplayDate(effectiveExpiresAt)}`
                : '₹199.00/month when upgraded'}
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
            {paidPayments.length} {paidPayments.length === 1 ? 'paid invoice' : 'paid invoices'}
          </p>
        </article>
      </section>

      {/* Monthly Razorpay Invoices Table */}
      <Card className="p-0 overflow-hidden">
        <div className="p-4 sm:p-6 border-b border-outline-variant flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="font-headline text-title-lg text-on-surface">
              Monthly Razorpay Invoices
            </h2>
            <p className="font-body text-body-sm text-on-surface-variant">
              View billing periods, Razorpay transaction references, and GST receipts.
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
                placeholder="Search month or ID"
                aria-label="Search month or ID"
                className="w-full rounded border border-outline-variant bg-surface-card pl-9 pr-3 py-2 font-body text-body-sm text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </div>

            <select
              aria-label="Filter invoices by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded border border-outline-variant bg-surface-card px-3 py-2 font-body text-body-sm text-on-surface focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            >
              <option value="all">All Statuses</option>
              <option value="paid">Paid</option>
              <option value="failed">Failed</option>
              <option value="created">Pending</option>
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

        {loading ? (
          <div className="p-6 flex flex-col gap-3">
            {[0, 1, 2].map((idx) => (
              <Skeleton key={idx} className="h-11 w-full" />
            ))}
          </div>
        ) : payments.length === 0 ? (
          <EmptyState
            icon="receipt_long"
            title="No Razorpay invoices yet"
            description="Upgrade to RupeeFlow Pro to generate your first Razorpay invoice and GST receipt."
            actionLabel="View Pro Plan"
            onAction={() => {}}
          />
        ) : filteredPayments.length === 0 ? (
          <EmptyState
            icon="search_off"
            title="No matching invoices"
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
                    <span className="font-label text-label-md">Billing Month</span>
                  </th>
                  <th scope="col" className="px-4 py-3 text-on-surface-variant uppercase">
                    <span className="font-label text-label-md">Payment ID</span>
                  </th>
                  <th scope="col" className="px-4 py-3 text-on-surface-variant uppercase">
                    <span className="font-label text-label-md">Method</span>
                  </th>
                  <th scope="col" className="px-4 py-3 text-on-surface-variant uppercase">
                    <span className="font-label text-label-md">Paid On</span>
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
                  const paymentIdDisplay = payment.razorpayPaymentId || payment.razorpayOrderId;
                  const billingMonth = formatBillingMonth(payment.createdAt);

                  return (
                    <tr
                      key={payment.id}
                      className="block sm:table-row p-4 sm:p-0 hover:bg-surface transition-colors duration-state-change"
                    >
                      <td className="flex items-center justify-between gap-2 pb-1 sm:table-cell sm:px-4 sm:py-3 text-on-surface font-medium">
                        <span className="sm:hidden font-label text-label-md text-on-surface-variant">
                          Billing Month
                        </span>
                        <span className="font-body text-body-md">{billingMonth}</span>
                      </td>
                      <td className="flex items-center justify-between gap-2 py-1 sm:table-cell sm:px-4 sm:py-3 text-on-surface-variant">
                        <span className="sm:hidden font-label text-label-md text-on-surface-variant">
                          Payment ID
                        </span>
                        <code className="font-mono text-body-sm text-on-surface-variant truncate max-w-[180px] sm:max-w-none">
                          {paymentIdDisplay}
                        </code>
                      </td>
                      <td className="flex items-center justify-between gap-2 py-1 sm:table-cell sm:px-4 sm:py-3 text-on-surface-variant whitespace-nowrap">
                        <span className="sm:hidden font-label text-label-md text-on-surface-variant">
                          Method
                        </span>
                        <span className="font-body text-body-sm">Razorpay</span>
                      </td>
                      <td className="flex items-center justify-between gap-2 py-1 sm:table-cell sm:px-4 sm:py-3 text-on-surface-variant tabular-nums whitespace-nowrap">
                        <span className="sm:hidden font-label text-label-md text-on-surface-variant">
                          Paid On
                        </span>
                        <span className="font-body text-body-md">
                          {formatDisplayDate(payment.createdAt)}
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
                          Receipt
                        </span>
                        <Button
                          variant="secondary"
                          size="sm"
                          aria-label={`View receipt for ${paymentIdDisplay}`}
                          onClick={() => setSelectedInvoice(payment)}
                        >
                          View
                        </Button>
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

      {/* GST Receipt Preview Modal */}
      <Modal
        isOpen={Boolean(selectedInvoice)}
        onClose={() => setSelectedInvoice(null)}
        title="GST Tax Receipt"
        footer={
          <>
            <Button variant="secondary" onClick={() => setSelectedInvoice(null)}>
              Close
            </Button>
            <Button onClick={() => window.print()}>Print Receipt</Button>
          </>
        }
      >
        {selectedInvoice && (
          <div className="p-6 flex flex-col gap-4">
            <div className="flex items-start justify-between gap-3 border-b border-outline-variant pb-4">
              <div>
                <h3 className="font-headline text-title-md text-on-surface">
                  RupeeFlow Pro Subscription
                </h3>
                <p className="font-body text-body-sm text-on-surface-variant">
                  Billing Month: {formatBillingMonth(selectedInvoice.createdAt)}
                </p>
              </div>
              <span
                className={[
                  'px-2.5 py-0.5 rounded-full font-label text-label-md',
                  (STATUS_META[selectedInvoice.status] || STATUS_META.created).className,
                ].join(' ')}
              >
                {(STATUS_META[selectedInvoice.status] || STATUS_META.created).label}
              </span>
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-body-sm">
              <div>
                <dt className="text-on-surface-variant">Billed To</dt>
                <dd className="font-medium text-on-surface">{user?.name || 'RupeeFlow User'}</dd>
                <dd className="text-on-surface-variant">{user?.email || ''}</dd>
              </div>
              <div>
                <dt className="text-on-surface-variant">Paid On</dt>
                <dd className="font-medium text-on-surface">
                  {formatDisplayDate(selectedInvoice.createdAt)}
                </dd>
              </div>
              <div>
                <dt className="text-on-surface-variant">Order ID</dt>
                <dd className="font-mono text-on-surface break-all">
                  {selectedInvoice.razorpayOrderId}
                </dd>
              </div>
              <div>
                <dt className="text-on-surface-variant">Payment ID</dt>
                <dd className="font-mono text-on-surface break-all">
                  {selectedInvoice.razorpayPaymentId || '—'}
                </dd>
              </div>
            </dl>

            <div className="rounded border border-outline-variant bg-surface p-4 flex flex-col gap-2 text-body-sm">
              <div className="flex justify-between">
                <span className="text-on-surface-variant">Subtotal (Base Plan)</span>
                <span className="tabular-nums text-on-surface">₹168.64</span>
              </div>
              <div className="flex justify-between">
                <span className="text-on-surface-variant">GST (18%)</span>
                <span className="tabular-nums text-on-surface">₹30.36</span>
              </div>
              <hr className="border-outline-variant my-1" />
              <div className="flex justify-between font-semibold text-body-md">
                <span className="text-on-surface">Total Amount</span>
                <span className="tabular-nums text-primary">
                  {formatInrTwoDecimals(selectedInvoice.amount)}
                </span>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
