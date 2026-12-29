// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import SliderField from '../../../src/app/components/main/components/group/components/fields/slider/index.jsx';

describe('SliderField', () => {
  it('renders range input with min/max/step/value and emits parsed integer on change', () => {
    const onChange = vi.fn();
    const field = {
      label: 'Volume',
      key: 'volume',
      type: 'slider',
      min: 0,
      max: 100,
      step: 5,
      help: 'Adjust volume',
    };

    render(<SliderField field={field} value={25} onChange={onChange} />);

    const slider = screen.getByLabelText('Volume');
    expect(slider).toHaveAttribute('type', 'range');
    expect(slider).toHaveAttribute('min', '0');
    expect(slider).toHaveAttribute('max', '100');
    expect(slider).toHaveAttribute('step', '5');
    expect(slider).toHaveValue('25');
    expect(screen.getByText('25')).toBeInTheDocument();
    expect(screen.getByText('Adjust volume')).toBeInTheDocument();

    fireEvent.change(slider, { target: { value: '60' } });
    expect(onChange).toHaveBeenCalledWith(60);
  });

  it('falls back to min when value is undefined', () => {
    render(
      <SliderField
        field={{
          label: 'Level',
          key: 'level',
          type: 'slider',
          min: 10,
          max: 50,
        }}
        onChange={vi.fn()}
      />
    );

    expect(screen.getByLabelText('Level')).toHaveValue('10');
  });

  it('preserves value 0 when min is non-zero (GH #228)', () => {
    render(
      <SliderField
        field={{
          label: 'Offset',
          key: 'offset',
          type: 'slider',
          min: -50,
          max: 50,
        }}
        value={0}
        onChange={vi.fn()}
      />
    );

    expect(screen.getByLabelText('Offset')).toHaveValue('0');
    expect(screen.getByText('0')).toBeInTheDocument();
  });

  it('preserves fractional values when step is a decimal (GH #228)', () => {
    const onChange = vi.fn();
    render(
      <SliderField
        field={{
          label: 'Opacity',
          key: 'opacity',
          type: 'slider',
          min: 0,
          max: 1,
          step: 0.5,
        }}
        value={0}
        onChange={onChange}
      />
    );

    fireEvent.change(screen.getByLabelText('Opacity'), {
      target: { value: '0.5' },
    });
    expect(onChange).toHaveBeenCalledWith(0.5);
  });

  it('preserves max 0 and handles negative fractional values', () => {
    const onChange = vi.fn();
    render(
      <SliderField
        field={{
          label: 'Gain',
          key: 'gain',
          type: 'slider',
          min: -10,
          max: 0,
          step: 0.25,
        }}
        value={-2.5}
        onChange={onChange}
      />
    );

    const slider = screen.getByLabelText('Gain');
    expect(slider).toHaveAttribute('min', '-10');
    expect(slider).toHaveAttribute('max', '0');
    expect(slider).toHaveValue('-2.5');

    fireEvent.change(slider, { target: { value: '-0.25' } });
    expect(onChange).toHaveBeenCalledWith(-0.25);
  });
});
