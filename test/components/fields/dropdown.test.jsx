// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import DropdownField from '../../../src/app/components/main/components/group/components/fields/dropdown/index.jsx';

describe('DropdownField', () => {
  it('renders placeholder and options and calls onChange with selected value', () => {
    const onChange = vi.fn();
    const field = {
      label: 'Role',
      key: 'role',
      type: 'dropdown',
      help: 'Pick your role',
      options: [
        { label: 'Admin', value: 'admin' },
        { label: 'User', value: 'user' },
      ],
    };

    render(<DropdownField field={field} value="admin" onChange={onChange} />);

    const select = screen.getByLabelText('Role');
    expect(select).toHaveValue('admin');
    expect(screen.getByText('-- Select One --')).toBeInTheDocument();
    expect(screen.getByText('Pick your role')).toBeInTheDocument();

    fireEvent.change(select, { target: { value: 'user' } });
    expect(onChange).toHaveBeenCalledWith('user');
  });

  it('supports boolean and numeric option values including false and 0 without PropTypes warnings', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      const boolField = {
        label: 'Enabled',
        key: 'enabled',
        type: 'dropdown',
        options: [
          { label: 'No', value: false },
          { label: 'Yes', value: true },
        ],
      };

      const { rerender } = render(
        <DropdownField field={boolField} value={false} onChange={vi.fn()} />
      );
      expect(screen.getByLabelText('Enabled')).toHaveValue('false');

      rerender(
        <DropdownField field={boolField} value={true} onChange={vi.fn()} />
      );
      expect(screen.getByLabelText('Enabled')).toHaveValue('true');

      const numericField = {
        label: 'Priority',
        key: 'priority',
        type: 'dropdown',
        options: [
          { label: 'Zero', value: 0 },
          { label: 'One', value: 1 },
        ],
      };

      rerender(
        <DropdownField field={numericField} value={0} onChange={vi.fn()} />
      );
      expect(screen.getByLabelText('Priority')).toHaveValue('0');
      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
    }
  });
});
