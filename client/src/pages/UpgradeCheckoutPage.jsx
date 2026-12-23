import { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '../components/common/Button.jsx';
import { StatusBanner } from '../components/common/StatusBanner.jsx';
import { createRazorpayOrder, reconcileRazorpayPayment, verifyRazorpayPayment } from '../services/paymentService.js';
import { setAuthenticatedUser } from '../store/slices/authSlice.js';
import { showToast } from '../store/slices/uiSlice.js';
import { loadRazorpayScript } from '../utils/razorpayLoader.js';

const UPCOMING_PRO_FEATURES = [];

const AVAILABLE_PRO_FEATURES = ['Category-wise budgets', 'Savings goals', 'Advanced spending comparisons', 'PDF report export'];

export function UpgradeCheckoutPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const user = useSelector((state) => state.auth.user);

  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');

  const handlePayNow = async () => {
    if (processing) return;

    setError('');
    setProcessing(true);

    try {
      const scriptLoaded = await loadRazorpayScript();

      if (!scriptLoaded || typeof window.Razorpay !== 'function') {
        setError('Unable to load Razorpay Checkout. Please check your connection and retry.');
        setProcessing(false);
        return;
      }

      const order = await createRazorpayOrder();

      const keyId = order.keyId || '';
      if (!keyId.startsWith('rzp_test_')) {
        setError('Razorpay Test Mode is not configured. No payment was started.');
        setProcessing(false);
        return;
      }

      const reconcileCheckout = async (checkoutClosed) => {
        try {
          const result = await reconcileRazorpayPayment(order.orderId, { checkoutClosed });
          if (result.status === 'paid') {
            if (result.user) dispatch(setAuthenticatedUser(result.user));
            dispatch(showToast({ type: 'success', message: 'Payment verified. Pro membership updated.' }));
            navigate('/payments', { replace: true });
            return;
          }
          setError(result.status === 'failed'
            ? 'Razorpay reports this payment attempt failed. You can recheck its status in Payment History.'
            : result.status === 'cancelled'
              ? 'Checkout closed before a payment attempt was recorded.'
              : 'Payment status is still pending. Recheck it in Payment History before trying again.');
        } catch {
          setError('Payment status could not be confirmed. Check Payment History before trying again.');
        } finally {
          setProcessing(false);
        }
      };

      const razorpay = new window.Razorpay({
        key: keyId,
        amount: order.amount,
        currency: order.currency,
        name: 'RupeeFlow',
        description: 'RupeeFlow Pro · 30-day membership',
        order_id: order.orderId,
        prefill: {
          name: user?.name || '',
          email: user?.email || '',
        },
        theme: {
          color: '#6D28D9',
        },
        modal: {
          ondismiss: () => {
            void reconcileCheckout(true);
          },
        },
        handler: async (response) => {
          try {
            const verified = await verifyRazorpayPayment({
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            });
            if (verified.status !== 'paid') {
              setProcessing(false);
              navigate('/payments', { replace: true });
              return;
            }
            if (verified?.user) {
              dispatch(setAuthenticatedUser(verified.user));
            }
            dispatch(showToast({ type: 'success', message: 'Payment verified. Pro membership updated.' }));
            setProcessing(false);
            navigate('/payments', { replace: true });
          } catch {
            setError('Payment could not be confirmed. Check Payment History before starting another payment.');
            setProcessing(false);
          }
        },
      });

      if (typeof razorpay.on === 'function') {
        razorpay.on('payment.failed', () => {
          void reconcileCheckout(false);
        });
      }

      razorpay.open();
    } catch (err) {
      setError(err?.message || 'Could not initiate checkout. Please try again.');
      setProcessing(false);
    }
  };

  return (
    <div className="flex flex-col gap-5 max-w-5xl mx-auto py-1">
      {/* Top Action Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/upgrade"
          className="inline-flex items-center gap-1.5 font-label text-label-lg text-primary hover:text-primary-hover focus-visible:outline-none focus-visible:underline"
        >
          <span>← Back to Plans</span>
        </Link>
        <span aria-hidden="true" className="hidden sm:block font-headline text-title-md font-semibold tracking-tight text-[#2B2B35]">
          Razorpay
        </span>
      </div>

      {/* Split-Panel Checkout Card */}
      <section
        aria-label="Razorpay checkout"
        className="grid grid-cols-1 lg:grid-cols-2 rounded-md overflow-hidden border border-outline-variant shadow-sm"
      >
        {/* Soft lavender membership summary */}
        <div className="bg-[#EDE9FE] text-[#241B35] p-5 sm:p-7 flex flex-col gap-5">
          <div className="flex flex-col gap-5">
            <div className="flex items-center gap-3">
              <span className="w-10 h-10 rounded-xl bg-white text-primary flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  account_balance_wallet
                </span>
              </span>
              <div>
                <p className="font-headline text-title-md text-[#241B35]">RupeeFlow Pro · 30 days</p>
                <p className="font-body text-body-sm text-[#514866]">
                  One-time membership payment
                </p>
              </div>
            </div>

            <div className="rounded-xl bg-white border border-[#DDD6FE] p-4 flex flex-col gap-1">
              <span className="font-label text-label-md uppercase tracking-wide text-[#514866]">
                Total Payable
              </span>
              <p className="font-headline text-display-lg-mobile sm:text-display-lg text-[#4C1D95] tabular-nums">
                ₹199.00
              </p>
              <span className="font-body text-body-sm text-[#514866]">
                Pay once. Renew manually. No automatic charges.
              </span>
            </div>

            <div className="flex flex-col gap-3">
              <h2 className="font-label text-label-lg text-[#241B35]">Available with Pro</h2>
              <ul className="grid grid-cols-1 gap-2 font-body text-body-sm text-[#241B35]">
                {AVAILABLE_PRO_FEATURES.map(feature => <li key={feature} className="flex items-center gap-2 rounded-lg border border-[#DDD6FE] bg-white px-3 py-2"><span className="material-symbols-outlined text-on-income-container" aria-hidden="true">check_circle</span>{feature}</li>)}
              </ul>
              {UPCOMING_PRO_FEATURES.length > 0 && <>
                <h2 className="font-label text-label-lg text-[#241B35]">Upcoming Pro benefits</h2>
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 font-body text-body-sm text-[#241B35]">
                  {UPCOMING_PRO_FEATURES.map((feature) => (
                  <li key={feature} className="flex items-center justify-between gap-2 rounded-lg border border-[#DDD6FE] bg-white px-3 py-2">
                    <span>{feature}</span>
                    <span className="shrink-0 rounded-full bg-[#EDE9FE] px-2 py-0.5 font-label text-label-sm text-[#4C1D95]">Coming soon</span>
                  </li>
                  ))}
                </ul>
                <p className="font-body text-body-sm text-[#514866]">These features are not available yet. Current reports, CSV export, and rule-based Money Guide remain available on Free.</p>
              </>}
            </div>
          </div>

          <div className="flex flex-col gap-3 rounded-xl bg-white/80 p-4">
            <div>
              <p className="font-label text-label-md text-[#514866]">Billing Account</p>
              <p className="font-body text-body-md font-medium text-[#241B35]">
                {user?.name || 'RupeeFlow User'}
              </p>
              <p className="font-body text-body-sm text-[#514866]">{user?.email || ''}</p>
            </div>
          </div>
        </div>

        {/* White hosted-checkout panel */}
        <div className="bg-white p-5 sm:p-7 flex flex-col justify-center gap-5">
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-headline text-title-lg text-on-surface">Complete your payment</h2>
              <span aria-hidden="true" className="font-headline text-title-sm font-semibold tracking-tight text-[#2B2B35] sm:hidden">
                Razorpay
              </span>
            </div>

            <StatusBanner variant="error" message={error} />
            <div className="rounded-xl border border-outline-variant bg-white p-4">
              <p className="font-label text-label-md text-on-surface-variant">Pay securely with</p>
              <ul className="mt-3 flex flex-wrap gap-2" aria-label="Available payment methods">
                {[
                  ['qr_code_2', 'UPI'],
                  ['credit_card', 'Cards'],
                  ['account_balance', 'Net Banking'],
                ].map(([icon, label]) => (
                  <li key={label} className="inline-flex items-center gap-2 rounded-lg bg-[#F8F7FC] px-3 py-2 font-label text-label-md text-on-surface">
                    <span className="material-symbols-outlined text-title-sm text-primary" aria-hidden="true">{icon}</span>
                    {label}
                  </li>
                ))}
              </ul>
            </div>
            <div className="flex items-center justify-between gap-3 rounded-xl bg-[#F8F7FC] px-4 py-3">
              <span className="font-label text-label-lg text-on-surface">Total payable</span>
              <span className="font-headline text-title-lg font-semibold text-on-surface tabular-nums">₹199</span>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <Button fullWidth size="lg" loading={processing} onClick={handlePayNow}>
              {processing ? 'Opening hosted checkout…' : 'Pay ₹199'}
            </Button>
            <p className="font-body text-body-sm text-center text-on-surface-variant">
              Secure payments powered by Razorpay
            </p>
            <p className="font-body text-label-sm text-center text-on-surface-variant/80">
              Demo payment · No real money charged
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
