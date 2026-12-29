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

  it('supports boolean and numeric option values without PropTypes warnings', () => {
    const onChange = vi.fn();
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const boolField = {
      label: 'Enable',
      key: 'enable',
      type: 'radio',
      options: [
        { label: 'No', value: false },
        { label: 'Yes', value: true },
      ],
    };

    try {
      const { rerender } = render(
        <RadioField field={boolField} value={false} onChange={onChange} />
      );

      expect(screen.getByRole('radio', { name: 'No' })).toBeChecked();
      fireEvent.click(screen.getByRole('radio', { name: 'Yes' }));
      expect(onChange).toHaveBeenCalledWith(true);

      const numericField = {
        label: 'Level',
        key: 'level',
        type: 'radio',
        options: [
          { label: 'Zero', value: 0 },
          { label: 'One', value: 1 },
        ],
      };

      rerender(
        <RadioField field={numericField} value={0} onChange={onChange} />
      );
      expect(screen.getByRole('radio', { name: 'Zero' })).toBeChecked();
      fireEvent.click(screen.getByRole('radio', { name: 'One' }));
      expect(onChange).toHaveBeenLastCalledWith(1);

      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
    }
  });
});
