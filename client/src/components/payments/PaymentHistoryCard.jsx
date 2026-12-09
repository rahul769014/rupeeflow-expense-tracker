import { formatInrFromPaise } from '../../utils/formatCurrency.js';
import { formatDisplayDate } from '../../utils/formatDate.js';
import { Button } from '../common/Button.jsx';
import { Card } from '../common/Card.jsx';
import { EmptyState } from '../common/EmptyState.jsx';
import { Skeleton } from '../common/Skeleton.jsx';
import { StatusBanner } from '../common/StatusBanner.jsx';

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

export function PaymentHistoryCard({
  title = 'Payment History',
  subtitle = 'Your recent Razorpay checkout attempts and receipts.',
  payments = [],
  loading = false,
  error = '',
  onRetry,
}) {
  return (
    <Card className="p-0 overflow-hidden">
      <div className="p-5 sm:p-6 border-b border-outline-variant flex items-center justify-between gap-3">
        <div>
          <h3 className="font-headline text-title-lg text-on-surface">{title}</h3>
          <p className="font-body text-body-sm text-on-surface-variant">{subtitle}</p>
        </div>
      </div>

      {error && (
        <div className="p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex-1">
            <StatusBanner variant="error" message={error} />
          </div>
          {onRetry && (
            <Button variant="secondary" size="sm" onClick={onRetry}>
              Retry
            </Button>
          )}
        </div>
      )}

      {loading ? (
        <div className="p-6 flex flex-col gap-3">
          {[0, 1].map((idx) => (
            <Skeleton key={idx} className="h-11 w-full" />
          ))}
        </div>
      ) : payments.length === 0 ? (
        <EmptyState
          icon="payments"
          title="No payment records yet"
          description="Your RupeeFlow Pro checkout history will appear here once you initiate an upgrade."
        />
      ) : (
        <div className="sm:overflow-x-auto">
          <table className="w-full text-left border-collapse block sm:table">
            <thead className="hidden sm:table-header-group bg-surface border-b border-outline-variant">
              <tr>
                <th scope="col" className="px-4 py-3 text-on-surface-variant uppercase">
                  <span className="font-label text-label-md">Date</span>
                </th>
                <th scope="col" className="px-4 py-3 text-on-surface-variant uppercase">
                  <span className="font-label text-label-md">Plan / Description</span>
                </th>
                <th scope="col" className="px-4 py-3 text-on-surface-variant uppercase">
                  <span className="font-label text-label-md">Payment / Order ID</span>
                </th>
                <th scope="col" className="px-4 py-3 text-on-surface-variant uppercase text-right">
                  <span className="font-label text-label-md">Amount</span>
                </th>
                <th scope="col" className="px-4 py-3 text-on-surface-variant uppercase text-right">
                  <span className="font-label text-label-md">Status</span>
                </th>
              </tr>
            </thead>
            <tbody className="block sm:table-row-group divide-y divide-outline-variant">
              {payments.map((payment) => {
                const statusInfo = STATUS_META[payment.status] || STATUS_META.created;
                const referenceId = payment.razorpayPaymentId || payment.razorpayOrderId;

                return (
                  <tr
                    key={payment.id}
                    className="block sm:table-row p-4 sm:p-0 hover:bg-surface transition-colors duration-state-change"
                  >
                    <td className="flex items-center justify-between gap-2 pb-1 sm:table-cell sm:px-4 sm:py-3 text-on-surface-variant tabular-nums whitespace-nowrap">
                      <span className="sm:hidden font-label text-label-md text-on-surface-variant">
                        Date
                      </span>
                      <span className="font-body text-body-md">
                        {formatDisplayDate(payment.createdAt)}
                      </span>
                    </td>
                    <td className="flex items-center justify-between gap-2 py-1 sm:table-cell sm:px-4 sm:py-3 text-on-surface">
                      <span className="sm:hidden font-label text-label-md text-on-surface-variant">
                        Plan
                      </span>
                      <span className="font-body text-body-md font-medium">
                        {payment.description || 'RupeeFlow Pro Upgrade'}
                      </span>
                    </td>
                    <td className="flex items-center justify-between gap-2 py-1 sm:table-cell sm:px-4 sm:py-3 text-on-surface-variant">
                      <span className="sm:hidden font-label text-label-md text-on-surface-variant">
                        Reference
                      </span>
                      <code className="font-mono text-body-sm text-on-surface-variant truncate max-w-[180px] sm:max-w-none">
                        {referenceId}
                      </code>
                    </td>
                    <td className="flex items-center justify-between gap-2 py-1 sm:table-cell sm:px-4 sm:py-3 sm:text-right font-semibold tabular-nums whitespace-nowrap text-on-surface">
                      <span className="sm:hidden font-label text-label-md text-on-surface-variant">
                        Amount
                      </span>
                      <span className="font-body text-body-md">
                        {formatInrFromPaise(payment.amount)}
                      </span>
                    </td>
                    <td className="flex items-center justify-between gap-2 pt-1.5 sm:table-cell sm:px-4 sm:py-3 sm:text-right whitespace-nowrap">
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
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
