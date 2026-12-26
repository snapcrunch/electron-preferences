// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import ColorField from '../../../src/app/components/main/components/group/components/fields/color/index.jsx';

describe('ColorField', () => {
  it('renders swatch background for hex, rgb, and hsl formats', () => {
    const { container, rerender } = render(
      <ColorField
        field={{
          label: 'Accent',
          key: 'accent',
          type: 'color',
          format: 'hex',
          help: 'Pick a color',
        }}
        value="#ff0000"
        onChange={vi.fn()}
      />
    );

    expect(screen.getByText('Accent')).toBeInTheDocument();
    expect(screen.getByText('Pick a color')).toBeInTheDocument();
    expect(container.querySelector('.color')).toHaveStyle({
      background: '#ff0000',
    });

    rerender(
      <ColorField
        field={{ label: 'Accent', key: 'accent', type: 'color', format: 'rgb' }}
        value={{ r: 10, g: 20, b: 30, a: 0.5 }}
        onChange={vi.fn()}
      />
    );
    expect(container.querySelector('.color')).toHaveStyle({
      background: 'rgba(10, 20, 30, 0.5)',
    });

    rerender(
      <ColorField
        field={{ label: 'Accent', key: 'accent', type: 'color', format: 'hsl' }}
        value={{ h: 120, s: 0.5, l: 0.5, a: 1 }}
        onChange={vi.fn()}
      />
    );
    expect(container.querySelector('.color')).toHaveStyle({
      background: 'hsla(120, 50%, 50%, 1)',
    });
  });

  it('toggles color picker popover on swatch click and closes on outside click', () => {
    const { container } = render(
      <ColorField
        field={{
          label: 'Eye Color',
          key: 'eyeColor',
          type: 'color',
          format: 'hex',
        }}
        value="#112233"
        onChange={vi.fn()}
      />
    );

    expect(container.querySelector('.color-popover')).toBeNull();

    fireEvent.click(container.querySelector('.color-swatch'));
    expect(container.querySelector('.color-popover')).not.toBeNull();

    fireEvent.click(document.body);
    expect(container.querySelector('.color-popover')).toBeNull();
  });

  it('emits color formatted according to field.format when edited in the picker', () => {
    const onChange = vi.fn();
    const { container } = render(
      <ColorField
        field={{
          label: 'Hex Color',
          key: 'hexColor',
          type: 'color',
          format: 'hex',
        }}
        value="#112233"
        onChange={onChange}
      />
    );

    fireEvent.click(container.querySelector('.color-swatch'));
    const hexInput = container.querySelector('.color-popover input');
    fireEvent.change(hexInput, { target: { value: '#445566' } });

    expect(onChange).toHaveBeenCalledWith('#445566');
  });
});
