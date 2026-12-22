import { useCallback, useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '../components/common/Button.jsx';
import { Card } from '../components/common/Card.jsx';
import { PaymentHistoryCard } from '../components/payments/PaymentHistoryCard.jsx';
import { fetchPaymentHistory } from '../services/paymentService.js';
import { formatDisplayDate } from '../utils/formatDate.js';
import { PRO_SUBSCRIPTION_DAYS, useSubscriptionTimer } from '../utils/subscriptionTimer.js';

const FREE_FEATURES = [
  'Track income and expenses',
  'Filter transactions by category',
  'Monthly and yearly spending reports',
  'CSV report export',
  'Rule-based Money Guide',
];

const UPCOMING_PRO_FEATURES = [];

const AVAILABLE_PRO_FEATURES = ['Category-wise monthly budgets', 'Savings goals', 'Advanced spending comparisons', 'PDF report export'];

export function UpgradePage() {
  const navigate = useNavigate();
  const user = useSelector((state) => state.auth.user);

  const [payments, setPayments] = useState([]);
  const isPro = Boolean(user?.isPro);
  const isProExpired = Boolean(user?.isProExpired);
  const timer = useSubscriptionTimer(user?.proExpiresAt, isPro);

  const effectiveDaysRemaining = timer.hasExpiry
    ? timer.daysRemaining
    : user?.daysRemaining ?? (isPro ? PRO_SUBSCRIPTION_DAYS : 0);
  const progressPercent = Math.min(
    100,
    Math.max(0, Math.round((effectiveDaysRemaining / PRO_SUBSCRIPTION_DAYS) * 100))
  );

  const loadHistory = useCallback(async () => {
    try {
      const items = await fetchPaymentHistory();
      setPayments(items);
    } catch {
      // Full payment history and retry controls live on /payments and /settings
    }
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  return (
    <div className="flex flex-col gap-6 max-w-4xl mx-auto py-2">
      {/* Membership overview */}
      <header className="text-center flex flex-col items-center gap-2 max-w-2xl mx-auto">
        <h1 className="font-headline text-headline-md sm:text-headline-lg text-on-surface text-balance">
          RupeeFlow Pro membership
        </h1>
        <p className="font-body text-body-md text-on-surface-variant text-pretty">
          Pay ₹199 once for 30 days. Renew manually when you choose. There are no automatic charges.
        </p>
        <Link
          to="/payments"
          className="mt-1 inline-flex items-center gap-1.5 font-label text-label-md text-primary hover:text-primary-hover underline-offset-4 hover:underline"
        >
          <span>View Payment History</span>
          <span aria-hidden="true">→</span>
        </Link>
      </header>

      {/* Current membership countdown */}
      {isPro && (
        <Card aria-label="Pro membership status" className="border-primary/40 p-5 flex flex-col gap-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="w-10 h-10 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  timer
                </span>
              </span>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-headline text-title-md text-on-surface">
                    Your Pro membership is active
                  </h3>
                  <span className="px-2.5 py-0.5 rounded-full bg-income-container text-on-income-container font-label text-label-md tabular-nums">
                    {timer.hasExpiry ? timer.countdownText : `${effectiveDaysRemaining}d left`}
                  </span>
                </div>
                <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                  {user?.proExpiresAt
                    ? `Access ends on ${formatDisplayDate(user.proExpiresAt)}. Renew manually; no automatic charge.`
                    : 'Active 30-day Pro membership. An expiry date is not available for this account.'}
                </p>
              </div>
            </div>

            <Link
              to="/upgrade/checkout"
              className="inline-flex items-center justify-center px-3.5 py-2 rounded bg-primary-container text-on-primary-container font-label text-label-md hover:opacity-90 transition-opacity self-start sm:self-auto shrink-0"
            >
              Add 30 days · ₹199
            </Link>
          </div>

          <div className="flex flex-col gap-1.5">
            <div className="flex justify-between text-body-sm">
              <span className="text-on-surface-variant">30-day access period</span>
              <span className="font-medium text-on-surface tabular-nums">
                {effectiveDaysRemaining} of {PRO_SUBSCRIPTION_DAYS} days remaining
              </span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-surface-subtle overflow-hidden">
              <div
                className="h-full rounded-full bg-primary transition-all duration-surface-enter"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
        </Card>
      )}

      {/* Expired Pro Banner */}
      {isProExpired && (
        <div
          role="status"
          className="rounded-md border border-amber-300 bg-amber-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-amber-900"
        >
          <div className="flex items-start gap-2.5">
            <span className="material-symbols-outlined text-title-lg shrink-0" aria-hidden="true">
              schedule
            </span>
            <div>
              <p className="font-label text-label-lg">Your Pro membership has expired</p>
              <p className="font-body text-body-sm text-amber-800">
                {user?.proExpiresAt
                  ? `Access ended on ${formatDisplayDate(user.proExpiresAt)}. Make a one-time ₹199 payment to add 30 days.`
                  : 'Make a one-time ₹199 payment to add 30 days of Pro membership.'}
              </p>
            </div>
          </div>
          <Button size="sm" onClick={() => navigate('/upgrade/checkout')} className="shrink-0">
            Renew Now
          </Button>
        </div>
      )}

      {/* Side-by-Side Pricing Cards */}
      <section
        aria-label="Pricing plans"
        className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch"
      >
        {/* Left Card — Free Plan */}
        <Card className="flex flex-col justify-between gap-6">
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <h3 className="font-headline text-title-lg text-on-surface">Free Plan</h3>
              <p className="font-headline text-headline-lg text-on-surface tabular-nums">
                ₹0 <span className="font-body text-body-md text-on-surface-variant">always</span>
              </p>
              <p className="font-body text-body-sm text-on-surface-variant">
                Essential tools for everyday personal expense tracking.
              </p>
            </div>

            <hr className="border-outline-variant" />

            <ul className="flex flex-col gap-3 font-body text-body-md text-on-surface">
              {FREE_FEATURES.map((feature) => (
                <li key={feature} className="flex items-center gap-2.5">
                  <span
                    className="material-symbols-outlined text-title-md text-on-income-container shrink-0"
                    aria-hidden="true"
                  >
                    check_circle
                  </span>
                  <span>{feature}</span>
                </li>
              ))}
            </ul>
          </div>

          <button
            type="button"
            disabled
            className="w-full py-2.5 px-4 rounded bg-surface-subtle text-on-surface-variant border border-outline-variant font-label text-label-lg cursor-not-allowed opacity-80"
          >
            {isPro ? 'Free Tier' : 'Current Plan'}
          </button>
        </Card>

        {/* Right Card — Pro Plan */}
        <Card className="relative border-2 border-primary flex flex-col justify-between gap-6">
          <span className="absolute top-4 right-4 px-3 py-1 rounded-full bg-primary-container text-on-primary-container font-label text-label-md">
            Test Mode
          </span>

          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5 pr-28">
              <h3 className="font-headline text-title-lg text-on-surface">Pro Plan</h3>
              <p className="font-headline text-headline-lg text-on-surface tabular-nums">
                ₹199 <span className="font-body text-body-md text-on-surface-variant">for 30 days</span>
              </p>
              <p className="font-body text-body-sm text-on-surface-variant">
                One-time payment. Renew manually. No automatic charges.
              </p>
            </div>

            <hr className="border-outline-variant" />

            <div className="flex flex-col gap-3">
              <h4 className="font-label text-label-lg text-on-surface">Available with Pro</h4>
              <ul className="flex flex-col gap-3 font-body text-body-md text-on-surface">
                {AVAILABLE_PRO_FEATURES.map(feature => <li key={feature} className="flex items-center gap-2.5">
                  <span className="material-symbols-outlined text-title-md text-on-income-container shrink-0" aria-hidden="true">check_circle</span><span>{feature}</span>
                </li>)}
              </ul>
              {UPCOMING_PRO_FEATURES.length > 0 && <>
                <h4 className="font-label text-label-lg text-on-surface">Upcoming Pro benefits</h4>
                <ul className="flex flex-col gap-3 font-body text-body-md text-on-surface">
                  {UPCOMING_PRO_FEATURES.map((feature) => (
                  <li key={feature} className="flex items-center justify-between gap-3">
                    <span className="flex items-center gap-2.5">
                      <span className="material-symbols-outlined text-title-md text-primary shrink-0" aria-hidden="true">
                        schedule
                      </span>
                      <span>{feature}</span>
                    </span>
                    <span className="shrink-0 rounded-full bg-primary-container px-2.5 py-0.5 font-label text-label-sm text-on-primary-container">
                      Coming soon
                    </span>
                  </li>
                  ))}
                </ul>
                <p className="font-body text-body-sm text-on-surface-variant">These features are not available yet. Current reports, CSV export, and rule-based Money Guide remain available on Free.</p>
              </>}
            </div>
          </div>

          <div className="flex flex-col gap-2">
            {isPro ? (
              <div className="flex flex-col gap-2">
                <div
                  aria-label="Active Pro Plan"
                  className="w-full py-2.5 px-4 rounded bg-primary-container text-on-primary-container border border-primary/30 font-label text-label-lg flex items-center justify-center gap-2"
                >
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    verified
                  </span>
                  <span>Active Pro Plan ({effectiveDaysRemaining}d left)</span>
                </div>
                <Link
                  to="/upgrade/checkout"
                  className="text-center font-label text-label-md text-primary hover:text-primary-hover underline-offset-4 hover:underline"
                >
                  Add 30 days · ₹199
                </Link>
              </div>
            ) : isProExpired ? (
              <Button fullWidth size="lg" onClick={() => navigate('/upgrade/checkout')}>
                Renew for 30 days · ₹199
              </Button>
            ) : (
              <Button fullWidth size="lg" onClick={() => navigate('/upgrade/checkout')}>
                Continue to Test Checkout · ₹199
              </Button>
            )}
            <p className="font-body text-body-sm text-center text-on-surface-variant">
              Razorpay Test Mode · payment details stay in hosted checkout
            </p>
          </div>
        </Card>
      </section>

      {payments.length > 0 && (
        <section aria-label="Recent Payment History">
          <PaymentHistoryCard
            title="Recent Payment History"
            subtitle="Recent upgrade attempts associated with your account."
            payments={payments}
          />
        </section>
      )}
    </div>
  );
}
