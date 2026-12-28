// @vitest-environment jsdom
import React from 'react';
import ReactModal from 'react-modal';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  render,
  screen,
  fireEvent,
  waitFor,
  act,
} from '@testing-library/react';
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

  it('encrypts and saves a new secret, resets to null, and supports cancel', async () => {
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

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    // Reset clears the secret to null
    fireEvent.click(screen.getByRole('button', { name: 'Change' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    expect(onChange).toHaveBeenLastCalledWith(null);

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    // Cancel leaves onChange untouched
    onChange.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Change' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onChange).not.toHaveBeenCalled();

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  it('controls the modal input with updatedSecret state instead of undefined this.value (GH #220)', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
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
      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
    }
  });

  it('passes modalCloseTimeoutMS to ReactModal with default fallback (GH #220)', () => {
    vi.useFakeTimers();

    try {
      const { rerender } = render(
        <SecretField
          field={{
            label: 'Token',
            key: 'token',
            type: 'secret',
            modalCloseTimeoutMS: 250,
          }}
          value=""
          onChange={vi.fn()}
        />,
        { container: appRoot }
      );

      fireEvent.click(screen.getByRole('button', { name: 'Change' }));
      expect(screen.getByRole('dialog')).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
      act(() => {
        vi.advanceTimersByTime(200);
      });
      expect(screen.getByRole('dialog')).toBeInTheDocument();

      act(() => {
        vi.advanceTimersByTime(50);
      });
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

      // Default 100ms timeout when modalCloseTimeoutMS is omitted
      rerender(
        <SecretField
          field={{ label: 'Token', key: 'token', type: 'secret' }}
          value=""
          onChange={vi.fn()}
        />
      );

      fireEvent.click(screen.getByRole('button', { name: 'Change' }));
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
      act(() => {
        vi.advanceTimersByTime(50);
      });
      expect(screen.getByRole('dialog')).toBeInTheDocument();

      act(() => {
        vi.advanceTimersByTime(50);
      });
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });
});
