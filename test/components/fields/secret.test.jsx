// @vitest-environment jsdom
import React from 'react';
import ReactModal from 'react-modal';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import SecretField from '../../../src/app/components/main/components/group/components/fields/secret/index.jsx';

describe('SecretField', () => {
  let appRoot;

  beforeEach(() => {
    appRoot = document.createElement('div');
    document.body.appendChild(appRoot);
    ReactModal.setAppElement(appRoot);

    globalThis.api = {
      encrypt: vi.fn((val) => `enc:${val}`),
    };
  });

  afterEach(() => {
    delete globalThis.api;
    appRoot.remove();
  });

  it('masks existing secret value in a disabled password input and leaves it blank when unset', () => {
    const field = {
      label: 'API Key',
      key: 'apiKey',
      type: 'secret',
      help: 'Stored encrypted',
    };
    const { rerender } = render(
      <SecretField field={field} value="" onChange={vi.fn()} />,
      { container: appRoot }
    );

    const passwordInput = screen.getByLabelText('secret');
    expect(passwordInput).toBeDisabled();
    expect(passwordInput).toHaveValue('');
    expect(screen.getByText('Stored encrypted')).toBeInTheDocument();

    rerender(
      <SecretField field={field} value="ZW5jcnlwdGVk" onChange={vi.fn()} />
    );
    expect(screen.getByLabelText('secret')).toHaveValue('superSecret');
  });

  it('encrypts and saves a new secret, resets to null, and supports cancel', () => {
    const onChange = vi.fn();
    const field = { label: 'Password', key: 'password', type: 'secret' };

    render(<SecretField field={field} value="existing" onChange={onChange} />, {
      container: appRoot,
    });

    fireEvent.click(screen.getByRole('button', { name: 'Change' }));
    const modalInput = screen.getByLabelText('Password');
    fireEvent.change(modalInput, { target: { value: 's3cr3t' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(globalThis.api.encrypt).toHaveBeenCalledWith('s3cr3t');
    expect(onChange).toHaveBeenCalledWith('enc:s3cr3t');

    // Reset clears the secret to null
    fireEvent.click(screen.getByRole('button', { name: 'Change' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    expect(onChange).toHaveBeenLastCalledWith(null);

    // Cancel leaves onChange untouched
    onChange.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Change' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onChange).not.toHaveBeenCalled();
  });

  it.fails(
    'controls the modal input with updatedSecret state instead of undefined this.value (GH #220)',
    () => {
      render(
        <SecretField
          field={{ label: 'Token', key: 'token', type: 'secret' }}
          value=""
          onChange={vi.fn()}
        />,
        { container: appRoot }
      );

      fireEvent.click(screen.getByRole('button', { name: 'Change' }));
      const modalInput = screen.getByLabelText('Token');
      fireEvent.change(modalInput, { target: { value: 'typed-secret' } });

      // A controlled React input reflects state updates on the value attribute
      expect(modalInput.getAttribute('value')).toBe('typed-secret');
    }
  );
});
