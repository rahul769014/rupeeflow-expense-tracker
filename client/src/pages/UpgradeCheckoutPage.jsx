import { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '../components/common/Button.jsx';
import { StatusBanner } from '../components/common/StatusBanner.jsx';
import { createRazorpayOrder, verifyRazorpayPayment } from '../services/paymentService.js';
import { setAuthenticatedUser } from '../store/slices/authSlice.js';
import { showToast } from '../store/slices/uiSlice.js';
import { loadRazorpayScript } from '../utils/razorpayLoader.js';

const PAYMENT_TABS = [
  { id: 'upi', label: 'UPI / QR' },
  { id: 'card', label: 'Card' },
  { id: 'netbanking', label: 'NetBanking' },
];

const CHECKOUT_PERKS = [
  'Unlimited custom budgets',
  'PDF & CSV ledger exports',
  'Cancel anytime in one click',
];

export function UpgradeCheckoutPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const user = useSelector((state) => state.auth.user);

  const [activeTab, setActiveTab] = useState('upi');
  const [upiId, setUpiId] = useState('success@razorpay');
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvv, setCardCvv] = useState('');
  const [selectedBank, setSelectedBank] = useState('HDFC Bank');
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');

  const isPro = Boolean(user?.isPro);
  const isProExpired = Boolean(user?.isProExpired);
  const orderReference = `RF-PRO-${String(user?.id || '2026').slice(-6).toUpperCase()}`;

  const handlePayNow = async () => {
    if (processing) return;

    setError('');
    setProcessing(true);

    try {
      const [scriptLoaded, order] = await Promise.all([
        loadRazorpayScript(),
        createRazorpayOrder(),
      ]);

      if (!scriptLoaded || typeof window.Razorpay !== 'function') {
        setError('Unable to load Razorpay Checkout. Please check your connection and retry.');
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
        description: 'RupeeFlow Pro / Monthly Subscription',
        order_id: order.orderId,
        prefill: {
          name: user?.name || '',
          email: user?.email || '',
          ...(activeTab === 'upi' && upiId.trim() ? { vpa: upiId.trim() } : {}),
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
            navigate('/payments', { replace: true });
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
        <span className="font-mono text-body-sm text-on-surface-variant bg-surface-card border border-outline-variant px-3 py-1 rounded-full">
          Order #{orderReference}
        </span>
      </div>

      {/* Split-Panel Checkout Card */}
      <section
        aria-label="Razorpay checkout"
        className="grid grid-cols-1 lg:grid-cols-2 rounded-md overflow-hidden border border-outline-variant shadow-sm"
      >
        {/* Left Emerald Summary Panel */}
        <div className="bg-primary text-on-primary p-6 sm:p-8 flex flex-col justify-between gap-8">
          <div className="flex flex-col gap-6">
            <div className="flex items-center gap-3">
              <span className="w-10 h-10 rounded bg-on-primary/15 text-on-primary flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  account_balance_wallet
                </span>
              </span>
              <div>
                <p className="font-headline text-title-md text-on-primary">
                  RupeeFlow Pro / Monthly Subscription
                </p>
                <p className="font-body text-body-sm text-on-primary/80">
                  Instant workspace activation
                </p>
              </div>
            </div>

            <div className="rounded bg-on-primary/10 border border-on-primary/20 p-4 flex flex-col gap-1">
              <span className="font-label text-label-md uppercase tracking-wide text-on-primary/80">
                Total Payable
              </span>
              <p className="font-headline text-display-lg-mobile sm:text-display-lg text-on-primary tabular-nums">
                ₹199.00
              </p>
              <span className="font-body text-body-sm text-on-primary/80">
                Includes ₹30.36 GST (18%)
              </span>
            </div>

            <ul className="flex flex-col gap-3 font-body text-body-md text-on-primary">
              {CHECKOUT_PERKS.map((perk) => (
                <li key={perk} className="flex items-center gap-2.5">
                  <span className="material-symbols-outlined text-title-md text-on-primary shrink-0" aria-hidden="true">
                    check_circle
                  </span>
                  <span>{perk}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="flex flex-col gap-3 border-t border-on-primary/20 pt-4">
            <div>
              <p className="font-label text-label-md text-on-primary/80">Billing Account</p>
              <p className="font-body text-body-md font-medium text-on-primary">
                {user?.name || 'RupeeFlow User'}
              </p>
              <p className="font-body text-body-sm text-on-primary/80">{user?.email || ''}</p>
            </div>
            <p className="font-label text-label-md text-on-primary/90">
              256-bit SSL · Secured by Razorpay
            </p>
          </div>
        </div>

        {/* Right Payment Method Panel */}
        <div className="bg-surface-card p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div className="flex flex-col gap-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-headline text-title-lg text-on-surface">
                Choose Payment Method
              </h2>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-primary-container text-on-primary-container font-label text-label-md shrink-0">
                ⚡ Razorpay
              </span>
            </div>

            {/* Method Tabs */}
            <div
              role="tablist"
              aria-label="Payment methods"
              className="grid grid-cols-3 gap-1.5 p-1 rounded bg-surface-subtle border border-outline-variant"
            >
              {PAYMENT_TABS.map((tab) => {
                const selected = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setActiveTab(tab.id)}
                    className={[
                      'py-2 px-2 rounded font-label text-label-md transition-colors duration-state-change cursor-pointer',
                      selected
                        ? 'bg-surface-card text-primary shadow-sm border border-outline-variant'
                        : 'text-on-surface-variant hover:text-on-surface',
                    ].join(' ')}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <StatusBanner variant="error" message={error} />

            {/* Tab Panels */}
            {activeTab === 'upi' && (
              <div className="flex flex-col gap-4">
                <div className="rounded border border-outline-variant bg-surface p-4 flex items-center gap-4">
                  <div
                    aria-hidden="true"
                    className="w-16 h-16 rounded bg-surface-card border border-outline-variant flex items-center justify-center shrink-0"
                  >
                    <span className="material-symbols-outlined text-headline-lg text-on-surface">
                      qr_code_2
                    </span>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <p className="font-label text-label-lg text-on-surface">
                      Instant UPI / QR (Test Mode)
                    </p>
                    <p className="font-body text-body-sm text-on-surface-variant">
                      Scan in Razorpay modal or use test VPA{' '}
                      <code className="font-mono text-on-surface">success@razorpay</code>.
                    </p>
                  </div>
                </div>

                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-on-surface">UPI ID / VPA</span>
                  <input
                    type="text"
                    name="upiId"
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    placeholder="success@razorpay"
                    className="w-full rounded border border-outline-variant bg-surface-card px-3.5 py-2.5 font-body text-body-md text-on-surface focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                  />
                </label>
              </div>
            )}

            {activeTab === 'card' && (
              <div className="flex flex-col gap-3">
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-on-surface">Card Number</span>
                  <input
                    type="text"
                    name="cardNumber"
                    value={cardNumber}
                    onChange={(e) => setCardNumber(e.target.value)}
                    placeholder="4111 •••• •••• 1111"
                    className="w-full rounded border border-outline-variant bg-surface-card px-3.5 py-2.5 font-body text-body-md text-on-surface tabular-nums focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                  />
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-md text-on-surface">Expiry</span>
                    <input
                      type="text"
                      name="cardExpiry"
                      value={cardExpiry}
                      onChange={(e) => setCardExpiry(e.target.value)}
                      placeholder="12/28"
                      className="w-full rounded border border-outline-variant bg-surface-card px-3.5 py-2.5 font-body text-body-md text-on-surface tabular-nums focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                    />
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-md text-on-surface">CVV</span>
                    <input
                      type="password"
                      name="cardCvv"
                      value={cardCvv}
                      onChange={(e) => setCardCvv(e.target.value)}
                      placeholder="•••"
                      className="w-full rounded border border-outline-variant bg-surface-card px-3.5 py-2.5 font-body text-body-md text-on-surface tabular-nums focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                    />
                  </label>
                </div>
                <p className="font-body text-body-sm text-on-surface-variant">
                  Card details are entered directly inside the encrypted Razorpay Checkout popup.
                </p>
              </div>
            )}

            {activeTab === 'netbanking' && (
              <div className="flex flex-col gap-3">
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-on-surface">Select Bank</span>
                  <select
                    name="bank"
                    value={selectedBank}
                    onChange={(e) => setSelectedBank(e.target.value)}
                    className="w-full rounded border border-outline-variant bg-surface-card px-3.5 py-2.5 font-body text-body-md text-on-surface focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                  >
                    <option value="HDFC Bank">HDFC Bank</option>
                    <option value="ICICI Bank">ICICI Bank</option>
                    <option value="State Bank of India">State Bank of India</option>
                    <option value="Axis Bank">Axis Bank</option>
                  </select>
                </label>
                <p className="font-body text-body-sm text-on-surface-variant">
                  You will be redirected to Razorpay Test Mode NetBanking simulation for{' '}
                  <strong className="text-on-surface">{selectedBank}</strong>.
                </p>
              </div>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <Button fullWidth size="lg" loading={processing} onClick={handlePayNow}>
              {processing
                ? 'Processing...'
                : isPro
                  ? '🔒 Extend Pro (+30 Days) · ₹199.00'
                  : isProExpired
                    ? '🔒 Renew Pro Plan · ₹199.00'
                    : '🔒 Pay ₹199.00 Now'}
            </Button>
            <p className="font-body text-body-sm text-center text-on-surface-variant">
              Secured by Razorpay Standard Checkout (Test Mode)
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
