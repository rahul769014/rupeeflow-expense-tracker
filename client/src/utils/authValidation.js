const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const textEncoder = new TextEncoder();

export function getUtf8ByteLength(value) {
  return textEncoder.encode(value).length;
}

export function validatePasswordComplexity(password) {
  if (!password || password.length < 8) {
    return 'Password must be at least 8 characters';
  }
  if (getUtf8ByteLength(password) > 72) {
    return 'Password must not exceed 72 UTF-8 bytes';
  }
  if (!/[A-Za-z]/.test(password)) {
    return 'Password must contain at least one letter';
  }
  if (!/\d/.test(password)) {
    return 'Password must contain at least one number';
  }
  return '';
}

export function validateLoginForm({ email, password }) {
  const errors = {};
  const trimmedEmail = email.trim();

  if (!trimmedEmail) {
    errors.email = 'Email is required';
  } else if (!EMAIL_REGEX.test(trimmedEmail)) {
    errors.email = 'Please enter a valid email address';
  }

  if (!password) {
    errors.password = 'Password is required';
  }

  return errors;
}

export function validateRegisterForm({ name, email, password, confirmPassword }) {
  const errors = {};
  const trimmedName = name.trim();
  const trimmedEmail = email.trim();

  if (!trimmedName) {
    errors.name = 'Full name is required';
  } else if (trimmedName.length < 2) {
    errors.name = 'Name must be at least 2 characters';
  } else if (trimmedName.length > 80) {
    errors.name = 'Name must not exceed 80 characters';
  }

  if (!trimmedEmail) {
    errors.email = 'Email is required';
  } else if (!EMAIL_REGEX.test(trimmedEmail)) {
    errors.email = 'Please enter a valid email address';
  }

  const passErr = validatePasswordComplexity(password);
  if (passErr) {
    errors.password = passErr;
  }

  if (!confirmPassword) {
    errors.confirmPassword = 'Please confirm your password';
  } else if (password !== confirmPassword) {
    errors.confirmPassword = 'Passwords do not match';
  }

  return errors;
}

export function validateProfileName(name) {
  const trimmed = name.trim();
  if (!trimmed) return 'Full name is required';
  if (trimmed.length < 2) return 'Name must be at least 2 characters';
  if (trimmed.length > 80) return 'Name must not exceed 80 characters';
  return '';
}

export function validateChangePasswordForm({
  currentPassword,
  newPassword,
  confirmNewPassword,
}) {
  const errors = {};

  if (!currentPassword) {
    errors.currentPassword = 'Current password is required';
  }

  const newPassErr = validatePasswordComplexity(newPassword);
  if (newPassErr) {
    errors.newPassword = newPassErr;
  } else if (currentPassword && newPassword === currentPassword) {
    errors.newPassword = 'New password must be different from current password';
  }

  if (!confirmNewPassword) {
    errors.confirmNewPassword = 'Please confirm your new password';
  } else if (newPassword !== confirmNewPassword) {
    errors.confirmNewPassword = 'New passwords do not match';
  }

  return errors;
}
