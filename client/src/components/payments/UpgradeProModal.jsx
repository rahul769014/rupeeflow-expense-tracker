import { useCallback, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { createProOrderApi, verifyProPaymentApi } from '../../services/paymentService.js';
import { setAuthenticatedUser } from '../../store/slices/authSlice.js';
import { closeUpgradeModal, showToast } from '../../store/slices/uiSlice.js';
import { loadRazorpayScript } from '../../utils/razorpayLoader.js';
import { Button } from '../common/Button.jsx';
import { Modal } from '../common/Modal.jsx';
import { StatusBanner } from '../common/StatusBanner.jsx';

export function UpgradeProModal() {
  const dispatch = useDispatch();
  const isOpen = useSelector((state) => state.ui.isUpgradeModalOpen);
  const user = useSelector((state) => state.auth.user);

  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');

  const handleClose = useCallback(() => {
    if (processing) return;
    setError('');
    dispatch(closeUpgradeModal());
  }, [processing, dispatch]);

  const handleCheckout = async () => {
    setError('');
    setProcessing(true);

    try {
      const [scriptLoaded, order] = await Promise.all([
        loadRazorpayScript(),
        createProOrderApi(),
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
        description: 'RupeeFlow Pro — Lifetime Upgrade',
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
            const verified = await verifyProPaymentApi({
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            });
            if (verified?.user) {
              dispatch(setAuthenticatedUser(verified.user));
            }
            dispatch(showToast({ type: 'success', message: 'Welcome to RupeeFlow Pro!' }));
            setProcessing(false);
            dispatch(closeUpgradeModal());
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
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title="Upgrade to RupeeFlow Pro"
      footer={
        <>
          <Button variant="secondary" onClick={handleClose} disabled={processing}>
            Cancel
          </Button>
          <Button onClick={handleCheckout} loading={processing}>
            {processing ? 'Processing...' : 'Pay ₹199 with Razorpay'}
          </Button>
        </>
      }
    >
      <div className="p-6 flex flex-col gap-4">
        <StatusBanner variant="error" message={error} />

        <div className="rounded-md border border-primary/20 bg-primary-container/40 p-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-full bg-primary text-on-primary flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                workspace_premium
              </span>
            </span>
            <div>
              <h3 className="font-headline text-title-md text-on-surface">RupeeFlow Pro</h3>
              <p className="font-body text-body-sm text-on-surface-variant">
                One-time lifetime supporter upgrade
              </p>
            </div>
          </div>
          <div className="text-right shrink-0">
            <p className="font-headline text-headline-md text-primary tabular-nums">₹199</p>
            <p className="font-label text-label-sm text-on-surface-variant uppercase">INR</p>
          </div>
        </div>

        <ul className="flex flex-col gap-2 font-body text-body-sm text-on-surface-variant">
          <li className="flex items-center gap-2">
            <span className="material-symbols-outlined text-title-md text-on-income-container" aria-hidden="true">
              check_circle
            </span>
            <span>Verified Pro badge across your RupeeFlow workspace</span>
          </li>
          <li className="flex items-center gap-2">
            <span className="material-symbols-outlined text-title-md text-on-income-container" aria-hidden="true">
              check_circle
            </span>
            <span>Secured with Razorpay order creation &amp; HMAC-SHA256 verification</span>
          </li>
        </ul>

        <p className="font-body text-body-sm text-on-surface-variant bg-surface rounded border border-outline-variant px-3 py-2">
          <strong>Test Mode:</strong> Use Razorpay UPI ID{' '}
          <code className="font-mono text-on-surface">success@razorpay</code> to simulate an instant
          payment without real charges.
        </p>
      </div>
    </Modal>
  );
}
