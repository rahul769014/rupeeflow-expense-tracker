import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Button } from '../components/common/Button.jsx';
import { InputField } from '../components/common/InputField.jsx';
import { StatusBanner } from '../components/common/StatusBanner.jsx';
import { AuthShell } from '../components/layout/AuthShell.jsx';
import {
  clearAuthError,
  clearSessionExpiredMessage,
  loginUser,
} from '../store/slices/authSlice.js';
import { showToast } from '../store/slices/uiSlice.js';
import { validateLoginForm } from '../utils/authValidation.js';

export function LoginPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const { loading, error, sessionExpiredMessage } = useSelector((state) => state.auth);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localErrors, setLocalErrors] = useState({});

  useEffect(() => {
    dispatch(clearAuthError());
    return () => {
      dispatch(clearAuthError());
      dispatch(clearSessionExpiredMessage());
    };
  }, [dispatch]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    const validationErrors = validateLoginForm({ email, password });
    setLocalErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) return;

    const result = await dispatch(
      loginUser({
        email: email.trim(),
        password,
      })
    );

    if (loginUser.fulfilled.match(result)) {
      dispatch(showToast({ type: 'success', message: 'Signed in successfully.' }));
      const redirectTo = location.state?.from?.pathname || '/dashboard';
      navigate(redirectTo, { replace: true });
    }
  };

  return (
    <AuthShell
      title="Welcome Back"
      subtitle="Sign in to manage your personal finances."
      footer={
        <p className="font-body text-body-sm text-on-surface-variant">
          Don&apos;t have an account?{' '}
          <Link to="/register" className="font-label text-label-md text-primary hover:text-primary-hover">
            Create one
          </Link>
        </p>
      }
    >
      <div className="flex flex-col gap-4">
        <StatusBanner variant="info" message={sessionExpiredMessage} />
        <StatusBanner variant="error" message={error} />

        <form className="flex flex-col gap-4" onSubmit={handleSubmit} noValidate>
          <InputField
            label="Email"
            name="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="arjun.mehta@gmail.com"
            value={email}
            error={localErrors.email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (localErrors.email) setLocalErrors((prev) => ({ ...prev, email: '' }));
            }}
          />

          <InputField
            label="Password"
            name="password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            placeholder="Enter your password"
            value={password}
            error={localErrors.password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (localErrors.password) setLocalErrors((prev) => ({ ...prev, password: '' }));
            }}
            rightElement={
              <button
                type="button"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((prev) => !prev)}
                className="inline-flex items-center justify-center w-8 h-8 rounded text-on-surface-variant hover:text-on-surface hover:bg-surface-subtle transition-colors duration-state-change cursor-pointer"
              >
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  {showPassword ? 'visibility_off' : 'visibility'}
                </span>
              </button>
            }
          />

          <Button type="submit" fullWidth size="lg" loading={loading} className="mt-2">
            {loading ? 'Signing In...' : 'Log In'}
          </Button>
        </form>
      </div>
    </AuthShell>
  );
}
