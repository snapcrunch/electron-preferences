// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import TextField from '../../../src/app/components/main/components/group/components/fields/text/index.jsx';

describe('TextField', () => {
  it('renders label, value, and help text, and calls onChange when edited', () => {
    const onChange = vi.fn();
    const field = {
      label: 'First Name',
      key: 'firstName',
      type: 'text',
      help: 'Enter your first name',
    };

    render(<TextField field={field} value="Ada" onChange={onChange} />);

    expect(screen.getByText('First Name')).toBeInTheDocument();
    expect(screen.getByText('Enter your first name')).toBeInTheDocument();

    const input = screen.getByLabelText('First Name');
    expect(input).toHaveAttribute('type', 'text');
    expect(input).toHaveValue('Ada');

    fireEvent.change(input, { target: { value: 'Grace' } });
    expect(onChange).toHaveBeenCalledWith('Grace');
  });

  it('supports number type and custom inputType override', () => {
    const { rerender } = render(
      <TextField
        field={{ label: 'Age', key: 'age', type: 'number' }}
        value="42"
        onChange={vi.fn()}
      />
    );
    expect(screen.getByLabelText('Age')).toHaveAttribute('type', 'number');

    rerender(
      <TextField
        field={{
          label: 'Email',
          key: 'email',
          type: 'text',
          inputType: 'email',
        }}
        value=""
        onChange={vi.fn()}
      />
    );
    expect(screen.getByLabelText('Email')).toHaveAttribute('type', 'email');
  });

  it('preserves numeric values including 0 without PropTypes warnings', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      const { rerender } = render(
        <TextField
          field={{ label: 'Count', key: 'count', type: 'number' }}
          value={0}
          onChange={vi.fn()}
        />
      );
      expect(screen.getByLabelText('Count')).toHaveValue(0);

      rerender(
        <TextField
          field={{ label: 'Count', key: 'count', type: 'number' }}
          value={42}
          onChange={vi.fn()}
        />
      );
      expect(screen.getByLabelText('Count')).toHaveValue(42);

      rerender(
        <TextField
          field={{ label: 'Code', key: 'code', type: 'text' }}
          value={0}
          onChange={vi.fn()}
        />
      );
      expect(screen.getByLabelText('Code')).toHaveValue('0');
      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
    }
  });
});
