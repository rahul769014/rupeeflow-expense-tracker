import { useId, useState } from 'react';
import { InputField } from './InputField.jsx';

export function PasswordInput({ label = 'Password', id: providedId, disabled, ...props }) {
  const generatedId = useId();
  const id = providedId || generatedId;
  const [visible, setVisible] = useState(false);
  const fieldName = label.toLowerCase();

  return (
    <InputField
      {...props}
      id={id}
      label={label}
      disabled={disabled}
      type={visible ? 'text' : 'password'}
      spellCheck={false}
      autoCapitalize="none"
      autoCorrect="off"
      rightElement={
        <button
          type="button"
          disabled={disabled}
          aria-label={`${visible ? 'Hide' : 'Show'} ${fieldName}`}
          aria-controls={id}
          onClick={() => setVisible(value => !value)}
          className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-on-surface-variant transition-colors hover:bg-primary-container hover:text-on-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-50"
        >
          <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
            {visible ? 'visibility_off' : 'visibility'}
          </span>
        </button>
      }
    />
  );
}
