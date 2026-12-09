import { useCallback, useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Button } from '../components/common/Button.jsx';
import { StatusBanner } from '../components/common/StatusBanner.jsx';
import { PaymentHistoryCard } from '../components/payments/PaymentHistoryCard.jsx';
import {
  createRazorpayOrder,
  fetchPaymentHistory,
  verifyRazorpayPayment,
} from '../services/paymentService.js';
import { setAuthenticatedUser } from '../store/slices/authSlice.js';
import { showToast } from '../store/slices/uiSlice.js';
import { loadRazorpayScript } from '../utils/razorpayLoader.js';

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
  const dispatch = useDispatch();
  const user = useSelector((state) => state.auth.user);

  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');
  const [payments, setPayments] = useState([]);

  const isPro = Boolean(user?.isPro);

  const loadHistory = useCallback(async () => {
    try {
      const items = await fetchPaymentHistory();
      setPayments(items);
    } catch {
      // Non-blocking on /upgrade; full retry UI lives in Settings -> Billing & Payment History
    }
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const handleRazorpayCheckout = async () => {
    if (isPro || processing) return;

    setError('');
    setProcessing(true);

    try {
      const [scriptLoaded, order] = await Promise.all([
        loadRazorpayScript(),
        createRazorpayOrder(),
      ]);

      if (!scriptLoaded || typeof window.Razorpay !== 'function') {
        setError('Unable to load Razorpay Checkout. Please check your connection and try again.');
        setProcessing(false);
        return;
      }

      const keyId = order.keyId || import.meta.env.VITE_RAZORPAY_KEY_ID || '';
      if (!keyId) {
        setError('Razorpay key is not configured.');
        setProcessing(false);
        return;
      }

      const razorpay = new window.Razorpay({
        key: keyId,
        amount: order.amount,
        currency: order.currency,
        name: 'RupeeFlow',
        description: 'RupeeFlow Pro Plan',
        order_id: order.orderId,
        prefill: {
          name: user?.name || '',
          email: user?.email || '',
        },
        theme: {
          color: '#0F766E',
        },
        modal: {
          ondismiss: () => {
            setProcessing(false);
          },
        },
        handler: async (response) => {
          try {
            const verified = await verifyRazorpayPayment({
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            });
            if (verified?.user) {
              dispatch(setAuthenticatedUser(verified.user));
            }
            dispatch(showToast({ type: 'success', message: 'Welcome to RupeeFlow Pro!' }));
            setProcessing(false);
            loadHistory();
          } catch (verifyErr) {
            setError(verifyErr?.message || 'Payment verification failed. Please try again.');
            setProcessing(false);
          }
        },
      });

      if (typeof razorpay.on === 'function') {
        razorpay.on('payment.failed', (failure) => {
          setError(failure?.error?.description || 'Payment was not completed.');
          setProcessing(false);
        });
      }

      razorpay.open();
    } catch (err) {
      setError(err?.message || 'Could not initiate Razorpay checkout. Please try again.');
      setProcessing(false);
    }
  };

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
      </header>

      {isPro && (
        <StatusBanner
          variant="success"
          message="Your RupeeFlow Pro plan is active. Thank you for supporting RupeeFlow!"
        />
      )}

      <StatusBanner variant="error" message={error} />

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
              <div
                aria-label="Active Pro Plan"
                className="w-full py-2.5 px-4 rounded bg-primary-container text-on-primary-container border border-primary/30 font-label text-label-lg flex items-center justify-center gap-2"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  verified
                </span>
                <span>Active Pro Plan</span>
              </div>
            ) : (
              <Button
                fullWidth
                size="lg"
                loading={processing}
                onClick={handleRazorpayCheckout}
              >
                {processing ? 'Processing...' : '⚡ Pay with Razorpay'}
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
