import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PasswordInput } from '../components/common/PasswordInput.jsx';

describe('PasswordInput', () => {
  it('hides each field by default and toggles independently without submitting', () => {
    const submit = vi.fn(event => event.preventDefault());
    render(<form onSubmit={submit}>
      <PasswordInput label="Password" name="password" autoComplete="new-password" />
      <PasswordInput label="Confirm Password" name="confirmPassword" autoComplete="new-password" />
    </form>);
    const password = screen.getByLabelText('Password');
    const confirm = screen.getByLabelText('Confirm Password');
    expect(password).toHaveAttribute('type', 'password');
    expect(confirm).toHaveAttribute('type', 'password');
    expect(password).toHaveAttribute('autocomplete', 'new-password');
    fireEvent.change(password, { target: { value: 'Example123' } });
    const toggle = screen.getByRole('button', { name: 'Show password' });
    toggle.focus();
    expect(toggle).toHaveFocus();
    expect(toggle).toHaveAttribute('type', 'button');
    fireEvent.click(toggle);
    expect(password).toHaveAttribute('type', 'text');
    expect(password).toHaveValue('Example123');
    expect(confirm).toHaveAttribute('type', 'password');
    fireEvent.click(screen.getByRole('button', { name: 'Show confirm password' }));
    fireEvent.click(screen.getByRole('button', { name: 'Hide password' }));
    expect(password).toHaveAttribute('type', 'password');
    expect(confirm).toHaveAttribute('type', 'text');
    expect(submit).not.toHaveBeenCalled();
  });

  it('preserves validation associations and disabled state', () => {
    render(<PasswordInput label="Current Password" name="currentPassword" error="Required" disabled />);
    const input = screen.getByLabelText('Current Password');
    expect(input).toBeDisabled();
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('Required');
    expect(screen.getByRole('button', { name: 'Show current password' })).toBeDisabled();
  });
});
