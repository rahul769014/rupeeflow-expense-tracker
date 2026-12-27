import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '../components/common/Button.jsx';
import { InputField } from '../components/common/InputField.jsx';
import { PasswordInput } from '../components/common/PasswordInput.jsx';
import { StatusBanner } from '../components/common/StatusBanner.jsx';
import { AuthShell } from '../components/layout/AuthShell.jsx';
import { clearAuthError, logoutUser, registerUser } from '../store/slices/authSlice.js';
import { validateRegisterForm } from '../utils/authValidation.js';

export function RegisterPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { loading, error, fieldErrors, isAuthenticated } = useSelector((state) => state.auth);
  const isServerWaking = useSelector((state) => state.ui.isServerWaking);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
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

    // End an existing demo session before creating a personal account.
    if (isAuthenticated) {
      const logout = await dispatch(logoutUser());
      if (!logoutUser.fulfilled.match(logout)) return;
    }

    const result = await dispatch(
      registerUser({
        name: name.trim(),
        email: email.trim(),
        password,
        confirmPassword,
      })
    );

    if (registerUser.fulfilled.match(result)) {
      navigate('/login', {
        replace: true,
        state: { registrationSuccess: 'Account created successfully. Please log in.' },
      });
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
            placeholder="Enter your name"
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
            placeholder="Enter your email"
            value={email}
            error={getFieldError('email')}
            onChange={(e) => {
              setEmail(e.target.value);
              if (localErrors.email) setLocalErrors((prev) => ({ ...prev, email: '' }));
            }}
          />

          <PasswordInput
            label="Password"
            name="password"
            autoComplete="new-password"
            placeholder="Min 8 chars with letters & numbers"
            value={password}
            error={getFieldError('password')}
            onChange={(e) => {
              setPassword(e.target.value);
              if (localErrors.password) setLocalErrors((prev) => ({ ...prev, password: '' }));
            }}
          />

          <PasswordInput
            label="Confirm Password"
            name="confirmPassword"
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
          />

          <Button type="submit" fullWidth size="lg" loading={loading} className="mt-2">
            {loading ? 'Creating Account...' : 'Create Account'}
          </Button>
        </form>
      </div>
    </AuthShell>
  );
}
