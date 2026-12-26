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
});
