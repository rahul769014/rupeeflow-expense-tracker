import { useCallback, useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '../components/common/Button.jsx';
import { PaymentHistoryCard } from '../components/payments/PaymentHistoryCard.jsx';
import { fetchPaymentHistory } from '../services/paymentService.js';
import { formatDisplayDate } from '../utils/formatDate.js';
import { PRO_SUBSCRIPTION_DAYS, useSubscriptionTimer } from '../utils/subscriptionTimer.js';

const FREE_FEATURES = [
  'Add/Edit/Delete expenses',
  'Category filters',
  'Basic monthly summary',
];

const PRO_FEATURES = [
  'Unlimited custom budgets',
  'Export PDF & CSV reports',
  'Advanced spending analytics',
  'Priority support',
];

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
      {/* Centered Header */}
      <header className="text-center flex flex-col items-center gap-2 max-w-2xl mx-auto">
        <h2 className="font-headline text-headline-md sm:text-headline-lg text-on-surface text-balance">
          Upgrade Your Financial Tracking
        </h2>
        <p className="font-body text-body-md text-on-surface-variant text-pretty">
          Take control of your monthly budgets with automated reports, deeper spending insights, and
          instant Razorpay checkout.
        </p>
        <Link
          to="/payments"
          className="mt-1 inline-flex items-center gap-1.5 font-label text-label-md text-primary hover:text-primary-hover underline-offset-4 hover:underline"
        >
          <span>View Payment History</span>
          <span aria-hidden="true">→</span>
        </Link>
      </header>

      {/* 30-Day Subscription Counter Banner */}
      {isPro && (
        <section
          aria-label="30-Day Subscription Counter"
          className="bg-surface-card rounded-md border border-primary/40 p-5 shadow-sm flex flex-col gap-4"
        >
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
                    30-Day Subscription Counter
                  </h3>
                  <span className="px-2.5 py-0.5 rounded-full bg-income-container text-on-income-container font-label text-label-md tabular-nums">
                    {timer.hasExpiry ? timer.countdownText : `${effectiveDaysRemaining}d left`}
                  </span>
                </div>
                <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                  {user?.proExpiresAt
                    ? `Renews / expires on ${formatDisplayDate(user.proExpiresAt)}`
                    : 'Active 30-day RupeeFlow Pro subscription'}
                </p>
              </div>
            </div>

            <Link
              to="/upgrade/checkout"
              className="inline-flex items-center justify-center px-3.5 py-2 rounded bg-primary-container text-on-primary-container font-label text-label-md hover:opacity-90 transition-opacity self-start sm:self-auto shrink-0"
            >
              Extend +30 Days
            </Link>
          </div>

          <div className="flex flex-col gap-1.5">
            <div className="flex justify-between text-body-sm">
              <span className="text-on-surface-variant">Subscription cycle</span>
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
        </section>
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
              <p className="font-label text-label-lg">Your 30-day Pro plan has expired</p>
              <p className="font-body text-body-sm text-amber-800">
                {user?.proExpiresAt
                  ? `Expired on ${formatDisplayDate(user.proExpiresAt)}. Renew for ₹199 to restore Pro access for 30 days.`
                  : 'Renew for ₹199 to restore Pro access for 30 days.'}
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
        <article className="bg-surface-card rounded-md border border-outline-variant p-6 shadow-sm flex flex-col justify-between gap-6">
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <h3 className="font-headline text-title-lg text-on-surface">Free Plan</h3>
              <p className="font-headline text-headline-lg text-on-surface tabular-nums">
                ₹0 <span className="font-body text-body-md text-on-surface-variant">/month</span>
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
        </article>

        {/* Right Card — Pro Plan */}
        <article className="relative bg-surface-card rounded-md border-2 border-primary p-6 shadow-sm flex flex-col justify-between gap-6">
          <span className="absolute top-4 right-4 px-3 py-1 rounded-full bg-primary-container text-on-primary-container font-label text-label-md">
            Recommended
          </span>

          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5 pr-28">
              <h3 className="font-headline text-title-lg text-on-surface">Pro Plan</h3>
              <p className="font-headline text-headline-lg text-on-surface tabular-nums">
                ₹199 <span className="font-body text-body-md text-on-surface-variant">/month</span>
              </p>
              <p className="font-body text-body-sm text-on-surface-variant">
                Built for power users who want complete financial clarity.
              </p>
            </div>

            <hr className="border-outline-variant" />

            <ul className="flex flex-col gap-3 font-body text-body-md text-on-surface">
              {PRO_FEATURES.map((feature) => (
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
                  Extend +30 Days (₹199)
                </Link>
              </div>
            ) : isProExpired ? (
              <Button fullWidth size="lg" onClick={() => navigate('/upgrade/checkout')}>
                ⚡ Renew Pro Plan (₹199)
              </Button>
            ) : (
              <Button fullWidth size="lg" onClick={() => navigate('/upgrade/checkout')}>
                ⚡ Pay with Razorpay
              </Button>
            )}
            <p className="font-body text-body-sm text-center text-on-surface-variant">
              Secured by Razorpay · UPI, Cards &amp; NetBanking
            </p>
          </div>
        </article>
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
