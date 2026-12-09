import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '../components/common/Button.jsx';
import { InputField } from '../components/common/InputField.jsx';
import { StatusBanner } from '../components/common/StatusBanner.jsx';
import { AuthShell } from '../components/layout/AuthShell.jsx';
import { clearAuthError, registerUser } from '../store/slices/authSlice.js';
import { showToast } from '../store/slices/uiSlice.js';
import { validateRegisterForm } from '../utils/authValidation.js';

export function RegisterPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { loading, error, fieldErrors } = useSelector((state) => state.auth);
  const isServerWaking = useSelector((state) => state.ui.isServerWaking);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [localErrors, setLocalErrors] = useState({});

  useEffect(() => {
    dispatch(clearAuthError());
    return () => {
      dispatch(clearAuthError());
    };
  }, [dispatch]);

  const getFieldError = (field) =>
    localErrors[field] || fieldErrors.find((err) => err.field === field)?.message || '';

  const handleSubmit = async (event) => {
    event.preventDefault();
    const validationErrors = validateRegisterForm({
      name,
      email,
      password,
      confirmPassword,
    });
    setLocalErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) return;

    const result = await dispatch(
      registerUser({
        name: name.trim(),
        email: email.trim(),
        password,
        confirmPassword,
      })
    );

    if (registerUser.fulfilled.match(result)) {
      dispatch(showToast({ type: 'success', message: 'Account created successfully.' }));
      navigate('/dashboard', { replace: true });
    }
  };

  return (
    <AuthShell
      title="Create Your Account"
      subtitle="Start tracking your expenses in seconds."
      footer={
        <p className="font-body text-body-sm text-on-surface-variant">
          Already have an account?{' '}
          <Link to="/login" className="font-label text-label-md text-primary hover:text-primary-hover">
            Log in
          </Link>
        </p>
      }
    >
      <div className="flex flex-col gap-4">
        {isServerWaking && loading && (
          <StatusBanner variant="info" message="Waking up server, please wait..." />
        )}
        <StatusBanner variant="error" message={error} />

        <form className="flex flex-col gap-4" onSubmit={handleSubmit} noValidate>
          <InputField
            label="Full Name"
            name="name"
            type="text"
            autoComplete="name"
            placeholder="Arjun Mehta"
            value={name}
            error={getFieldError('name')}
            onChange={(e) => {
              setName(e.target.value);
              if (localErrors.name) setLocalErrors((prev) => ({ ...prev, name: '' }));
            }}
          />

          <InputField
            label="Email"
            name="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="arjun.mehta@gmail.com"
            value={email}
            error={getFieldError('email')}
            onChange={(e) => {
              setEmail(e.target.value);
              if (localErrors.email) setLocalErrors((prev) => ({ ...prev, email: '' }));
            }}
          />

          <InputField
            label="Password"
            name="password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            placeholder="Min 8 chars with letters & numbers"
            value={password}
            error={getFieldError('password')}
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

          <InputField
            label="Confirm Password"
            name="confirmPassword"
            type={showConfirmPassword ? 'text' : 'password'}
            autoComplete="new-password"
            placeholder="Re-enter your password"
            value={confirmPassword}
            error={getFieldError('confirmPassword')}
            onChange={(e) => {
              setConfirmPassword(e.target.value);
              if (localErrors.confirmPassword) {
                setLocalErrors((prev) => ({ ...prev, confirmPassword: '' }));
              }
            }}
            rightElement={
              <button
                type="button"
                aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                onClick={() => setShowConfirmPassword((prev) => !prev)}
                className="inline-flex items-center justify-center w-8 h-8 rounded text-on-surface-variant hover:text-on-surface hover:bg-surface-subtle transition-colors duration-state-change cursor-pointer"
              >
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  {showConfirmPassword ? 'visibility_off' : 'visibility'}
                </span>
              </button>
            }
          />

          <Button type="submit" fullWidth size="lg" loading={loading} className="mt-2">
            {loading ? 'Creating Account...' : 'Create Account'}
          </Button>
        </form>
      </div>
    </AuthShell>
  );
}
