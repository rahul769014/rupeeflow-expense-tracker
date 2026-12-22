import { useCallback, useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { Button } from '../components/common/Button.jsx';
import { Card } from '../components/common/Card.jsx';
import { InputField } from '../components/common/InputField.jsx';
import { PasswordInput } from '../components/common/PasswordInput.jsx';
import { ProfilePhotoEditor } from '../components/common/ProfilePhotoEditor.jsx';
import { Modal } from '../components/common/Modal.jsx';
import { StatusBanner } from '../components/common/StatusBanner.jsx';
import { PaymentHistoryCard } from '../components/payments/PaymentHistoryCard.jsx';
import { fetchPaymentHistory } from '../services/paymentService.js';
import { fetchTransactionsApi } from '../services/transactionService.js';
import {
  changePassword,
  clearAuthError,
  updateProfile,
} from '../store/slices/authSlice.js';
import { clearAllTransactions } from '../store/slices/transactionSlice.js';
import { showToast } from '../store/slices/uiSlice.js';
import {
  validateChangePasswordForm,
  validateProfileName,
} from '../utils/authValidation.js';
import { downloadTransactionsCsv } from '../utils/exportCsv.js';
import { formatDisplayDate } from '../utils/formatDate.js';
import { useSubscriptionTimer } from '../utils/subscriptionTimer.js';



const SETTINGS_SECTIONS = [
  { id: 'settings-profile', label: 'Profile & Security', icon: 'person' },
  { id: 'settings-billing', label: 'Billing & History', icon: 'receipt_long' },
  { id: 'settings-data', label: 'Data & Export', icon: 'download' },
  { id: 'settings-danger', label: 'Danger Zone', icon: 'warning' },
];

export function SettingsPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { user, profileLoading, passwordLoading } = useSelector((state) => state.auth);
  const mutating = useSelector((state) => state.transactions.mutating);

  const [name, setName] = useState(user?.name || '');
  const [nameError, setNameError] = useState('');
  const [profileStatus, setProfileStatus] = useState(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [passwordErrors, setPasswordErrors] = useState({});
  const [passwordStatus, setPasswordStatus] = useState(null);

  const [payments, setPayments] = useState([]);
  const [paymentsLoading, setPaymentsLoading] = useState(true);
  const [paymentsError, setPaymentsError] = useState('');

  const [exportingCsv, setExportingCsv] = useState(false);
  const [exportError, setExportError] = useState('');

  const [isResetModalOpen, setIsResetModalOpen] = useState(false);
  const [resetInput, setResetInput] = useState('');
  const [resetError, setResetError] = useState('');

  const isDemoUser = Boolean(user?.isDemoSession);
  const isPro = Boolean(user?.isPro);
  const isProExpired = Boolean(user?.isProExpired);
  const timer = useSubscriptionTimer(user?.proExpiresAt, isPro);
  const effectiveDaysRemaining = timer.hasExpiry
    ? timer.daysRemaining
    : user?.daysRemaining ?? 30;

  useEffect(() => {
    setName(user?.name || '');
  }, [user?.name]);

  useEffect(() => {
    return () => {
      dispatch(clearAuthError());
    };
  }, [dispatch]);

  const loadPayments = useCallback(async () => {
    setPaymentsLoading(true);
    setPaymentsError('');
    try {
      const items = await fetchPaymentHistory();
      setPayments(items);
    } catch (err) {
      setPaymentsError(err?.message || 'Unable to load payment history.');
    } finally {
      setPaymentsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPayments();
  }, [loadPayments]);

  const handleProfileSubmit = async (event) => {
    event.preventDefault();
    setProfileStatus(null);
    const validationErr = validateProfileName(name);
    setNameError(validationErr);
    if (validationErr) return;

    const result = await dispatch(updateProfile({ name: name.trim() }));
    if (updateProfile.fulfilled.match(result)) {
      setProfileStatus({ variant: 'success', message: 'Profile updated successfully.' });
      dispatch(showToast({ type: 'success', message: 'Profile updated.' }));
    } else {
      setProfileStatus({
        variant: 'error',
        message: result.payload?.message || 'Failed to update profile.',
      });
    }
  };

  const handlePasswordSubmit = async (event) => {
    event.preventDefault();
    setPasswordStatus(null);
    const validationErrors = validateChangePasswordForm({
      currentPassword,
      newPassword,
      confirmNewPassword,
    });
    setPasswordErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) return;

    const result = await dispatch(
      changePassword({
        currentPassword,
        newPassword,
        confirmNewPassword,
      })
    );

    if (changePassword.fulfilled.match(result)) {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setPasswordStatus({ variant: 'success', message: 'Password updated successfully.' });
      dispatch(showToast({ type: 'success', message: 'Password updated.' }));
    } else {
      setPasswordStatus({
        variant: 'error',
        message: result.payload?.message || 'Failed to change password.',
      });
    }
  };

  const handleExportCsv = async () => {
    setExportError('');
    setExportingCsv(true);

    try {
      const allTransactions = [];
      let page = 1;
      let hasNextPage = true;

      while (hasNextPage) {
        const res = await fetchTransactionsApi({ page, limit: 50, sortBy: 'date', sortOrder: 'desc' });
        const batch = res?.transactions || [];
        allTransactions.push(...batch);
        hasNextPage = Boolean(res?.pagination?.hasNextPage);
        page += 1;
      }

      if (allTransactions.length === 0) {
        dispatch(showToast({ type: 'info', message: 'No transactions available to export yet.' }));
        setExportingCsv(false);
        return;
      }

      downloadTransactionsCsv(allTransactions);
      dispatch(
        showToast({
          type: 'success',
          message: `Exported ${allTransactions.length} transactions to CSV.`,
        })
      );
    } catch (err) {
      setExportError(err?.message || 'Failed to export transactions.');
    } finally {
      setExportingCsv(false);
    }
  };

  const handleCloseResetModal = useCallback(() => {
    if (mutating) return;
    setIsResetModalOpen(false);
    setResetInput('');
    setResetError('');
  }, [mutating]);

  const handleConfirmClearAll = async (event) => {
    event.preventDefault();
    if (resetInput.trim() !== 'RESET') {
      setResetError('Please type RESET to confirm.');
      return;
    }

    setResetError('');
    const result = await dispatch(clearAllTransactions());

    if (clearAllTransactions.fulfilled.match(result)) {
      dispatch(
        showToast({
          type: 'success',
          message: 'All active transactions moved to Recently Deleted.',
        })
      );
      setIsResetModalOpen(false);
      setResetInput('');
    } else {
      setResetError(result.payload?.message || 'Failed to clear transactions.');
    }
  };

  return (
    <div className="flex max-w-6xl flex-col gap-6">
      {/* Page Overview + Section Navigation */}
      <div className="flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-headline text-headline-md sm:text-headline-lg text-on-surface">
              Account Settings
            </h2>
            <p className="font-body text-body-md text-on-surface-variant mt-0.5">
              Manage your profile, security, billing history, and ledger data.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={[
                'inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-label text-label-md tabular-nums',
                isPro
                  ? 'bg-primary-container text-on-primary-container'
                  : isProExpired
                    ? 'bg-amber-50 text-amber-800 border border-amber-200'
                    : 'bg-surface-subtle text-on-surface-variant border border-outline-variant',
              ].join(' ')}
            >
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                {isPro ? 'workspace_premium' : isProExpired ? 'schedule' : 'person'}
              </span>
              <span>
                {isPro
                  ? `Pro Member · ${effectiveDaysRemaining}d left`
                  : isProExpired
                    ? 'Pro Expired'
                    : 'Free Plan'}
              </span>
            </span>
            {user?.createdAt && (
              <span className="font-body text-body-sm text-on-surface-variant">
                Member since {formatDisplayDate(user.createdAt)}
              </span>
            )}
          </div>
        </div>

        <nav aria-label="Settings sections" className="flex flex-wrap gap-2">
          {SETTINGS_SECTIONS.map((sec) => (
            <a
              key={sec.id}
              href={`#${sec.id}`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface-card border border-outline-variant font-label text-label-md text-on-surface-variant hover:text-on-surface hover:border-primary/40 transition-colors duration-state-change"
            >
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                {sec.icon}
              </span>
              <span>{sec.label}</span>
            </a>
          ))}
        </nav>
      </div>

      <ProfilePhotoEditor user={user} />

      {/* 1. Profile & Security */}
      <section id="settings-profile" aria-label="Profile and Security" className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <Card>
          <div className="flex flex-col gap-5">
            <div>
              <h3 className="font-headline text-title-lg text-on-surface">Profile Information</h3>
              <p className="font-body text-body-sm text-on-surface-variant">
                Update your display name. Your registered email remains fixed.
              </p>
            </div>

            <StatusBanner variant={profileStatus?.variant} message={profileStatus?.message} />

            <form className="flex flex-col gap-4" onSubmit={handleProfileSubmit} noValidate>
              <fieldset disabled={isDemoUser} className="flex min-w-0 flex-col gap-4">
              <InputField
                label="Full Name"
                name="profileName"
                type="text"
                disabled={isDemoUser}
                value={name}
                error={nameError}
                onChange={(e) => {
                  setName(e.target.value);
                  if (nameError) setNameError('');
                }}
              />

              <InputField
                label="Email Address"
                name="profileEmail"
                type="email"
                value={isDemoUser ? 'Demo account' : user?.email || ''}
                disabled
              />

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
                <span className="font-body text-body-sm text-on-surface-variant">
                  Default Currency: <strong className="text-on-surface">INR (₹)</strong>
                </span>
                <Button type="submit" loading={profileLoading} disabled={isDemoUser}>
                  {profileLoading ? 'Saving...' : 'Save Changes'}
                </Button>
              </div>
              </fieldset>
            </form>
          </div>
        </Card>

        <Card>
          <div className="flex flex-col gap-5">
            <div>
              <h3 className="font-headline text-title-lg text-on-surface">Change Password</h3>
              <p className="font-body text-body-sm text-on-surface-variant">
                Use at least 8 characters including letters and numbers (max 72 UTF-8 bytes).
              </p>
            </div>

            <StatusBanner variant={passwordStatus?.variant} message={passwordStatus?.message} />

            <form className="flex flex-col gap-4" onSubmit={handlePasswordSubmit} noValidate>
              <fieldset disabled={isDemoUser} className="flex min-w-0 flex-col gap-4">
              <PasswordInput
                label="Current Password"
                name="currentPassword"
                disabled={isDemoUser}
                autoComplete="current-password"
                value={currentPassword}
                error={passwordErrors.currentPassword}
                onChange={(e) => {
                  setCurrentPassword(e.target.value);
                  if (passwordErrors.currentPassword) {
                    setPasswordErrors((prev) => ({ ...prev, currentPassword: '' }));
                  }
                }}
              />

              <PasswordInput
                label="New Password"
                name="newPassword"
                disabled={isDemoUser}
                autoComplete="new-password"
                value={newPassword}
                error={passwordErrors.newPassword}
                onChange={(e) => {
                  setNewPassword(e.target.value);
                  if (passwordErrors.newPassword) {
                    setPasswordErrors((prev) => ({ ...prev, newPassword: '' }));
                  }
                }}
              />

              <PasswordInput
                label="Confirm New Password"
                name="confirmNewPassword"
                disabled={isDemoUser}
                autoComplete="new-password"
                value={confirmNewPassword}
                error={passwordErrors.confirmNewPassword}
                onChange={(e) => {
                  setConfirmNewPassword(e.target.value);
                  if (passwordErrors.confirmNewPassword) {
                    setPasswordErrors((prev) => ({ ...prev, confirmNewPassword: '' }));
                  }
                }}
              />

              <div className="flex justify-end pt-2">
                <Button type="submit" loading={passwordLoading} disabled={isDemoUser}>
                  {passwordLoading ? 'Updating...' : 'Update Password'}
                </Button>
              </div>
              </fieldset>
            </form>
          </div>
        </Card>
      </section>

      {/* 2. Billing & Payment History */}
      <section id="settings-billing" aria-label="Billing and Payment History" className="flex flex-col gap-4">
        <Card>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <span
                className={[
                  'w-10 h-10 rounded-full flex items-center justify-center shrink-0',
                  isPro
                    ? 'bg-primary-container text-on-primary-container'
                    : 'bg-surface-subtle text-on-surface-variant',
                ].join(' ')}
              >
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  workspace_premium
                </span>
              </span>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-headline text-title-lg text-on-surface">
                    {isPro
                      ? 'RupeeFlow Pro — Active'
                      : isProExpired
                        ? 'RupeeFlow Pro — Expired'
                        : 'Free Plan'}
                  </h3>
                  {isPro ? (
                    <span className="px-2.5 py-0.5 rounded-full bg-income-container text-on-income-container font-label text-label-md tabular-nums">
                      {effectiveDaysRemaining}d left
                    </span>
                  ) : isProExpired ? (
                    <span className="px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 font-label text-label-md">
                      Expired
                    </span>
                  ) : null}
                </div>
                <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                  {isPro
                    ? user?.proExpiresAt
                      ? `Renews on ${formatDisplayDate(user.proExpiresAt)} (${timer.countdownText}).`
                      : `Active 30-day RupeeFlow Pro plan (${effectiveDaysRemaining} days remaining).`
                    : isProExpired
                      ? 'Your 30-day Pro subscription has expired. Renew now to restore Pro features.'
                      : 'Upgrade once for ₹199 via Razorpay Test Mode to unlock Pro Member status.'}
                </p>
              </div>
            </div>

            {isProExpired ? (
              <Button onClick={() => navigate('/upgrade')} className="shrink-0">
                Renew Now
              </Button>
            ) : !isPro ? (
              <Button onClick={() => navigate('/upgrade')} className="shrink-0">
                Upgrade to Pro (₹199)
              </Button>
            ) : (
              <Button variant="secondary" onClick={() => navigate('/upgrade')} className="shrink-0">
                Manage Plan
              </Button>
            )}
          </div>
        </Card>

        <PaymentHistoryCard
          payments={payments}
          loading={paymentsLoading}
          error={paymentsError}
          onRetry={loadPayments}
        />
      </section>

      {/* 3. Data & Export Preferences */}
      <section id="settings-data" aria-label="Data and Export Preferences">
        <Card>
          <div className="flex flex-col gap-4">
            <div>
              <h3 className="font-headline text-title-lg text-on-surface">
                Data &amp; Export Preferences
              </h3>
              <p className="font-body text-body-sm text-on-surface-variant">
                Download a complete backup of your recorded transactions or review formatting settings.
              </p>
            </div>

            <StatusBanner variant="error" message={exportError} />

            <div className="rounded border border-outline-variant bg-surface p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="font-label text-label-lg text-on-surface">Currency &amp; Numbering</p>
                <p className="font-body text-body-sm text-on-surface-variant">
                  INR (₹) — Indian Numbering System (1,00,000)
                </p>
              </div>
              <span className="px-3 py-1 rounded-full bg-surface-card border border-outline-variant font-label text-label-md text-on-surface self-start sm:self-auto">
                en-IN
              </span>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <p className="font-body text-body-sm text-on-surface-variant">
                Exports date, type, title, category, INR amount, payment method, and notes.
              </p>
              <Button
                variant="secondary"
                loading={exportingCsv}
                onClick={handleExportCsv}
                className="shrink-0"
              >
                {exportingCsv ? 'Exporting...' : 'Export Transactions (CSV)'}
              </Button>
            </div>
          </div>
        </Card>
      </section>

      {/* 4. Danger Zone */}
      <section id="settings-danger" aria-label="Danger Zone">
        <Card className="border-expense/30">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="font-headline text-title-lg text-on-expense-container">Danger Zone</h3>
              <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                {isDemoUser
                  ? 'Clear All Transactions is disabled for demo accounts. Sign in again for a fresh demo.'
                  : 'Move all active income and expense entries to Recently Deleted for 30 days.'}
              </p>
            </div>

            <Button
              variant="danger"
              disabled={isDemoUser}
              onClick={() => setIsResetModalOpen(true)}
              className="shrink-0"
            >
              Clear All Transactions
            </Button>
          </div>
        </Card>
      </section>

      {/* Clear All Confirmation Modal */}
      <Modal
        isOpen={isResetModalOpen}
        onClose={handleCloseResetModal}
        title="Clear All Transactions"
        footer={
          <>
            <Button variant="secondary" onClick={handleCloseResetModal} disabled={mutating}>
              Cancel
            </Button>
            <Button
              variant="danger"
              type="submit"
              form="clear-transactions-form"
              loading={mutating}
              disabled={resetInput.trim() !== 'RESET'}
            >
              {mutating ? 'Clearing...' : 'Confirm Clear All'}
            </Button>
          </>
        }
      >
        <form
          id="clear-transactions-form"
          onSubmit={handleConfirmClearAll}
          className="p-6 flex flex-col gap-4"
        >
          <StatusBanner variant="error" message={resetError} />
          <p className="font-body text-body-md text-on-surface">
            This will move all active transactions to Recently Deleted for 30 days and reset your
            dashboard totals to ₹0.
          </p>
          <InputField
            label="Type RESET to confirm"
            name="resetConfirmation"
            type="text"
            placeholder="RESET"
            value={resetInput}
            onChange={(e) => {
              setResetInput(e.target.value);
              if (resetError) setResetError('');
            }}
          />
        </form>
      </Modal>
    </div>
  );
}
