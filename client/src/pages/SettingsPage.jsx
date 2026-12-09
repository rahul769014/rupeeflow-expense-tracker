import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Button } from '../components/common/Button.jsx';
import { Card } from '../components/common/Card.jsx';
import { InputField } from '../components/common/InputField.jsx';
import { StatusBanner } from '../components/common/StatusBanner.jsx';
import {
  changePassword,
  clearAuthError,
  updateProfile,
} from '../store/slices/authSlice.js';
import { showToast } from '../store/slices/uiSlice.js';
import {
  validateChangePasswordForm,
  validateProfileName,
} from '../utils/authValidation.js';

export function SettingsPage() {
  const dispatch = useDispatch();
  const { user, profileLoading, passwordLoading } = useSelector((state) => state.auth);

  const [name, setName] = useState(user?.name || '');
  const [nameError, setNameError] = useState('');
  const [profileStatus, setProfileStatus] = useState(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [passwordErrors, setPasswordErrors] = useState({});
  const [passwordStatus, setPasswordStatus] = useState(null);

  useEffect(() => {
    setName(user?.name || '');
  }, [user?.name]);

  useEffect(() => {
    return () => {
      dispatch(clearAuthError());
    };
  }, [dispatch]);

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

  return (
    <div className="flex flex-col gap-6 max-w-3xl">
      <div>
        <h2 className="font-headline text-headline-lg text-on-surface">Profile &amp; Security</h2>
        <p className="font-body text-body-md text-on-surface-variant mt-1">
          Manage your account details and password.
        </p>
      </div>

      {/* Profile Details */}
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
            <InputField
              label="Full Name"
              name="profileName"
              type="text"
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
              value={user?.email || ''}
              disabled
            />

            <div className="flex items-center justify-between pt-2">
              <span className="font-body text-body-sm text-on-surface-variant">
                Default Currency: <strong className="text-on-surface">INR (₹)</strong>
              </span>
              <Button type="submit" loading={profileLoading}>
                {profileLoading ? 'Saving...' : 'Save Changes'}
              </Button>
            </div>
          </form>
        </div>
      </Card>

      {/* Change Password */}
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
            <InputField
              label="Current Password"
              name="currentPassword"
              type="password"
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

            <InputField
              label="New Password"
              name="newPassword"
              type="password"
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

            <InputField
              label="Confirm New Password"
              name="confirmNewPassword"
              type="password"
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
              <Button type="submit" loading={passwordLoading}>
                {passwordLoading ? 'Updating...' : 'Update Password'}
              </Button>
            </div>
          </form>
        </div>
      </Card>
    </div>
  );
}
