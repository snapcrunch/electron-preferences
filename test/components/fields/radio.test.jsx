// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import RadioField from '../../../src/app/components/main/components/group/components/fields/radio/index.jsx';

describe('RadioField', () => {
  it('renders radio options, marks the selected value, and emits the chosen option value', () => {
    const onChange = vi.fn();
    const field = {
      label: 'Theme',
      key: 'theme',
      type: 'radio',
      help: 'Choose theme',
      options: [
        { label: 'Light', value: 'light' },
        { label: 'Dark', value: 'dark' },
      ],
    };

    render(<RadioField field={field} value="light" onChange={onChange} />);

    const light = screen.getByRole('radio', { name: 'Light' });
    const dark = screen.getByRole('radio', { name: 'Dark' });

    expect(light).toBeChecked();
    expect(dark).not.toBeChecked();
    expect(screen.getByText('Choose theme')).toBeInTheDocument();

    fireEvent.click(dark);
    expect(onChange).toHaveBeenCalledWith('dark');
  });

  it('supports boolean option values', () => {
    const onChange = vi.fn();
    const field = {
      label: 'Enable',
      key: 'enable',
      type: 'radio',
      options: [
        { label: 'No', value: false },
        { label: 'Yes', value: true },
      ],
    };

    render(<RadioField field={field} value={false} onChange={onChange} />);

    expect(screen.getByRole('radio', { name: 'No' })).toBeChecked();
    fireEvent.click(screen.getByRole('radio', { name: 'Yes' }));
    expect(onChange).toHaveBeenCalledWith(true);
  });
});
