// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import CheckboxField from '../../../src/app/components/main/components/group/components/fields/checkbox/index.jsx';

describe('CheckboxField', () => {
  const multiField = {
    label: 'Foods',
    key: 'foods',
    type: 'checkbox',
    help: 'Pick foods',
    options: [
      { label: 'Ice Cream', value: 'iceCream' },
      { label: 'Cake', value: 'cake' },
    ],
  };

  it('renders options with checked state and adds/removes values on change', () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <CheckboxField
        field={multiField}
        value={['iceCream']}
        onChange={onChange}
      />
    );

    const iceCream = screen.getByRole('checkbox', { name: 'Ice Cream' });
    const cake = screen.getByRole('checkbox', { name: 'Cake' });

    expect(iceCream).toBeChecked();
    expect(cake).not.toBeChecked();
    expect(screen.getByText('Pick foods')).toBeInTheDocument();

    fireEvent.click(cake);
    expect(onChange).toHaveBeenLastCalledWith(['iceCream', 'cake']);

    rerender(
      <CheckboxField
        field={multiField}
        value={['iceCream', 'cake']}
        onChange={onChange}
      />
    );
    fireEvent.click(screen.getByRole('checkbox', { name: 'Ice Cream' }));
    expect(onChange).toHaveBeenLastCalledWith(['cake']);
  });

  it('coerces boolean true default value for a single checkbox option', () => {
    const onChange = vi.fn();
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const singleField = {
      label: 'Tired',
      key: 'tired',
      type: 'checkbox',
      options: [{ label: 'Yes', value: 'yes' }],
    };

    try {
      const { rerender } = render(
        <CheckboxField field={singleField} value={true} onChange={onChange} />
      );

      const checkbox = screen.getByRole('checkbox', { name: 'Yes' });
      expect(checkbox).toBeChecked();

      fireEvent.click(checkbox);
      expect(onChange).toHaveBeenCalledWith([]);

      rerender(
        <CheckboxField field={singleField} value={false} onChange={onChange} />
      );
      expect(checkbox).not.toBeChecked();

      fireEvent.click(checkbox);
      expect(onChange).toHaveBeenLastCalledWith(['yes']);
      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
    }
  });
});
