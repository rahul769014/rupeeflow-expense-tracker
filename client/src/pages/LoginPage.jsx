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

const DEMO_CREDENTIALS = Object.freeze({
  email: 'demo@rupeeflow.app',
  password: 'Demo@1234',
});

export function LoginPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const { loading, error, sessionExpiredMessage } = useSelector((state) => state.auth);
  const isServerWaking = useSelector((state) => state.ui.isServerWaking);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localErrors, setLocalErrors] = useState({});
  const [loginMode, setLoginMode] = useState('standard');

  useEffect(() => {
    dispatch(clearAuthError());
    return () => {
      dispatch(clearAuthError());
      dispatch(clearSessionExpiredMessage());
    };
  }, [dispatch]);

  const submitCredentials = async (credentials, mode) => {
    setLoginMode(mode);
    const result = await dispatch(loginUser(credentials));

    if (loginUser.fulfilled.match(result)) {
      dispatch(
        showToast({
          type: 'success',
          message:
            mode === 'demo' ? 'Signed in to demo account.' : 'Signed in successfully.',
        })
      );
      const redirectTo = location.state?.from?.pathname || '/dashboard';
      navigate(redirectTo, { replace: true });
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const validationErrors = validateLoginForm({ email, password });
    setLocalErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) return;

    await submitCredentials({ email: email.trim(), password }, 'standard');
  };

  const handleDemoLogin = async () => {
    setEmail(DEMO_CREDENTIALS.email);
    setPassword(DEMO_CREDENTIALS.password);
    setLocalErrors({});
    await submitCredentials(DEMO_CREDENTIALS, 'demo');
  };

  const isStandardLoading = loading && loginMode === 'standard';
  const isDemoLoading = loading && loginMode === 'demo';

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
        {isServerWaking && loading && (
          <StatusBanner variant="info" message="Waking up server, please wait..." />
        )}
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

          <Button
            type="submit"
            fullWidth
            size="lg"
            loading={isStandardLoading}
            disabled={loading}
            className="mt-2"
          >
            {isStandardLoading ? 'Signing In...' : 'Log In'}
          </Button>
        </form>

        <div className="flex items-center gap-3">
          <span className="h-px flex-1 bg-outline-variant" aria-hidden="true" />
          <span className="font-label text-label-md text-on-surface-variant uppercase">or</span>
          <span className="h-px flex-1 bg-outline-variant" aria-hidden="true" />
        </div>

        <div className="flex flex-col gap-2">
          <Button
            type="button"
            variant="secondary"
            fullWidth
            size="lg"
            loading={isDemoLoading}
            disabled={loading}
            onClick={handleDemoLogin}
          >
            {isDemoLoading ? 'Signing into Demo...' : 'Try Demo Account'}
          </Button>
          <p className="font-body text-body-sm text-center text-on-surface-variant">
            Instant access with pre-populated sample data ({DEMO_CREDENTIALS.email})
          </p>
        </div>
      </div>
    </AuthShell>
  );
}
