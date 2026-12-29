// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import ColorField from '../../../src/app/components/main/components/group/components/fields/color/index.jsx';

describe('ColorField', () => {
  it('renders swatch background for hex, rgb, hsl, and default formats without PropTypes warnings', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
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
          field={{
            label: 'Accent',
            key: 'accent',
            type: 'color',
            format: 'rgb',
          }}
          value={{ r: 10, g: 20, b: 30, a: 0.5 }}
          onChange={vi.fn()}
        />
      );
      expect(container.querySelector('.color')).toHaveStyle({
        background: 'rgba(10, 20, 30, 0.5)',
      });

      rerender(
        <ColorField
          field={{
            label: 'Accent',
            key: 'accent',
            type: 'color',
            format: 'hsl',
          }}
          value={{ h: 120, s: 0.5, l: 0.5, a: 1 }}
          onChange={vi.fn()}
        />
      );
      expect(container.querySelector('.color')).toHaveStyle({
        background: 'hsla(120, 50%, 50%, 1)',
      });

      rerender(
        <ColorField
          field={{ label: 'Accent', key: 'accent', type: 'color' }}
          value={{ hex: '#123456' }}
          onChange={vi.fn()}
        />
      );
      expect(container.querySelector('.color')).toHaveStyle({
        background: '#123456',
      });

      // Fallback when value is omitted for rgb/hsl/default
      rerender(
        <ColorField
          field={{
            label: 'Accent',
            key: 'accent',
            type: 'color',
            format: 'rgb',
          }}
          onChange={vi.fn()}
        />
      );
      expect(container.querySelector('.color')).toHaveStyle({
        background: 'rgba(255, 255, 255, 1)',
      });

      rerender(
        <ColorField
          field={{ label: 'Accent', key: 'accent', type: 'color' }}
          onChange={vi.fn()}
        />
      );
      expect(container.querySelector('.color')).toHaveStyle({
        background: '#ffffff',
      });

      // Default format swatch preserves alpha when a < 1
      rerender(
        <ColorField
          field={{ label: 'Accent', key: 'accent', type: 'color' }}
          value={{ hex: '#ff0000', rgb: { r: 255, g: 0, b: 0, a: 0.5 } }}
          onChange={vi.fn()}
        />
      );
      expect(container.querySelector('.color')).toHaveStyle({
        background: 'rgba(255, 0, 0, 0.5)',
      });

      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
    }
  });

  it('toggles color picker popover on swatch click, stays open on inside click, and closes on outside click', () => {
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

    // Open on swatch click
    fireEvent.click(container.querySelector('.color-swatch'));
    expect(container.querySelector('.color-popover')).not.toBeNull();

    // Clicking inside the popover keeps it open
    fireEvent.click(container.querySelector('.color-popover'));
    expect(container.querySelector('.color-popover')).not.toBeNull();

    // Clicking outside closes it
    fireEvent.click(document.body);
    expect(container.querySelector('.color-popover')).toBeNull();

    // Open again and toggle closed by clicking swatch
    fireEvent.click(container.querySelector('.color-swatch'));
    expect(container.querySelector('.color-popover')).not.toBeNull();
    fireEvent.click(container.querySelector('.color-swatch'));
    expect(container.querySelector('.color-popover')).toBeNull();
  });

  it('positions the popover inside the viewport and flips it near the edges', () => {
    const rect = (left, top, width, height) => ({
      left,
      top,
      width,
      height,
      right: left + width,
      bottom: top + height,
      x: left,
      y: top,
      toJSON() {},
    });
    const originalWidth = window.innerWidth;
    const originalHeight = window.innerHeight;

    try {
      Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        value: 800,
      });
      Object.defineProperty(window, 'innerHeight', {
        configurable: true,
        value: 600,
      });

      const { container } = render(
        <ColorField
          field={{ label: 'Accent', key: 'accent', type: 'color' }}
          value="#ff0000"
          onChange={vi.fn()}
        />
      );

      let swatchRect = rect(100, 100, 46, 24);
      const rectSpy = vi
        .spyOn(Element.prototype, 'getBoundingClientRect')
        .mockImplementation(function getRect() {
          if (this.classList.contains('color-popover')) {
            return rect(0, 0, 245, 260);
          }
          if (this.classList.contains('color-swatch')) {
            return swatchRect;
          }
          return rect(0, 0, 0, 0);
        });

      try {
        fireEvent.click(container.querySelector('.color-swatch'));
        let popover = container.querySelector('.color-popover');
        expect(popover).toHaveStyle({ left: '150px', top: '100px' });

        // Near the bottom-right corner: flip to the left and above the swatch.
        swatchRect = rect(560, 500, 46, 24);
        fireEvent(window, new Event('resize'));
        popover = container.querySelector('.color-popover');
        expect(popover).toHaveStyle({ left: '311px', top: '264px' });
      } finally {
        rectSpy.mockRestore();
      }
    } finally {
      Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        value: originalWidth,
      });
      Object.defineProperty(window, 'innerHeight', {
        configurable: true,
        value: originalHeight,
      });
    }
  });

  it('handles hex format without alpha and emits lowercase hex strings', () => {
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

    // Alpha slider is omitted for hex format
    expect(container.querySelector('.react-colorful__alpha')).toBeNull();

    const hexInput = screen.getByLabelText('Hex color');
    fireEvent.change(hexInput, { target: { value: '#445566' } });
    expect(onChange).toHaveBeenCalledWith('#445566');

    fireEvent.change(hexInput, { target: { value: '#AABBCC' } });
    expect(onChange).toHaveBeenLastCalledWith('#aabbcc');

    // Expands 3-digit shorthand hex to 6-digit lowercase #rrggbb
    fireEvent.change(hexInput, { target: { value: 'abc' } });
    expect(onChange).toHaveBeenLastCalledWith('#aabbcc');

    // Keyboard interaction on the Hue slider emits a hex string
    const hueSlider = screen.getByRole('slider', { name: 'Hue' });
    fireEvent.keyDown(hueSlider, { keyCode: 39 });
    expect(onChange).toHaveBeenLastCalledWith(
      expect.stringMatching(/^#[0-9a-f]{6}$/)
    );
  });

  it('handles rgb format with alpha and emits { r, g, b, a } objects', () => {
    const onChange = vi.fn();
    const { container } = render(
      <ColorField
        field={{
          label: 'Hair Color',
          key: 'hairColor',
          type: 'color',
          format: 'rgb',
        }}
        value={{ r: 10, g: 20, b: 30, a: 0.5 }}
        onChange={onChange}
      />
    );

    fireEvent.click(container.querySelector('.color-swatch'));

    expect(container.querySelector('.react-colorful__alpha')).not.toBeNull();

    const redInput = screen.getByRole('spinbutton', { name: 'Red' });
    const alphaInput = screen.getByRole('spinbutton', { name: 'Alpha' });

    fireEvent.change(redInput, { target: { value: '128' } });
    expect(onChange).toHaveBeenLastCalledWith({ r: 128, g: 20, b: 30, a: 0.5 });

    // Clamps out-of-range values and reflects clamped value in the input
    fireEvent.change(redInput, { target: { value: '300' } });
    expect(onChange).toHaveBeenLastCalledWith({ r: 255, g: 20, b: 30, a: 0.5 });
    expect(redInput).toHaveValue(255);

    fireEvent.change(redInput, { target: { value: '-10' } });
    expect(onChange).toHaveBeenLastCalledWith({ r: 0, g: 20, b: 30, a: 0.5 });
    expect(redInput).toHaveValue(0);

    // Transient empty input does not emit invalid value; blur resets display
    const callsBeforeEmpty = onChange.mock.calls.length;
    fireEvent.change(redInput, { target: { value: '' } });
    expect(onChange).toHaveBeenCalledTimes(callsBeforeEmpty);
    fireEvent.blur(redInput);
    expect(redInput).toHaveValue(10);

    // Alpha input updates a in [0, 1]
    fireEvent.change(alphaInput, { target: { value: '0.75' } });
    expect(onChange).toHaveBeenLastCalledWith({
      r: 10,
      g: 20,
      b: 30,
      a: 0.75,
    });

    // Visual alpha slider emits { r, g, b, a }
    const alphaSlider = screen.getByRole('slider', { name: 'Alpha' });
    fireEvent.keyDown(alphaSlider, { keyCode: 37 });
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({
        r: 10,
        g: 20,
        b: 30,
        a: expect.any(Number),
      })
    );
    const lastPayload = onChange.mock.calls.at(-1)[0];
    expect(lastPayload.a).toBeLessThan(0.5);
  });

  it('handles hsl format with alpha and preserves 0..1 s/l scale for backward compatibility', () => {
    const onChange = vi.fn();
    const { container } = render(
      <ColorField
        field={{
          label: 'Theme Color',
          key: 'themeColor',
          type: 'color',
          format: 'hsl',
        }}
        value={{ h: 120, s: 0.5, l: 0.5, a: 1 }}
        onChange={onChange}
      />
    );

    fireEvent.click(container.querySelector('.color-swatch'));

    expect(container.querySelector('.react-colorful__alpha')).not.toBeNull();

    // Displays S and L as 0..100 percentages
    const hueInput = screen.getByRole('spinbutton', { name: 'Hue' });
    const satInput = screen.getByRole('spinbutton', { name: 'Saturation' });
    const lightInput = screen.getByRole('spinbutton', { name: 'Lightness' });
    const alphaInput = screen.getByRole('spinbutton', { name: 'Alpha' });

    expect(hueInput).toHaveValue(120);
    expect(satInput).toHaveValue(50);
    expect(lightInput).toHaveValue(50);
    expect(alphaInput).toHaveValue(1);

    // Editing S% emits s in 0..1
    fireEvent.change(satInput, { target: { value: '75' } });
    expect(onChange).toHaveBeenLastCalledWith({
      h: 120,
      s: 0.75,
      l: 0.5,
      a: 1,
    });

    // Editing L% emits l in 0..1
    fireEvent.change(lightInput, { target: { value: '25' } });
    expect(onChange).toHaveBeenLastCalledWith({
      h: 120,
      s: 0.5,
      l: 0.25,
      a: 1,
    });

    // Editing A emits a in 0..1
    fireEvent.change(alphaInput, { target: { value: '0.4' } });
    expect(onChange).toHaveBeenLastCalledWith({
      h: 120,
      s: 0.5,
      l: 0.5,
      a: 0.4,
    });

    // Visual Hue slider emits { h, s, l, a } with s and l in 0..1
    const hueSlider = screen.getByRole('slider', { name: 'Hue' });
    fireEvent.keyDown(hueSlider, { keyCode: 39 });
    const lastPayload = onChange.mock.calls.at(-1)[0];
    expect(lastPayload.h).toBeGreaterThan(120);
    expect(lastPayload.s).toBe(0.5);
    expect(lastPayload.l).toBe(0.5);
    expect(lastPayload.a).toBe(1);
  });

  it('emits combined { hex, rgb, hsl, hsv, oldHue } object when field.format is omitted and normalizes shorthand hex', () => {
    const onChange = vi.fn();
    const { container } = render(
      <ColorField
        field={{
          label: 'Any Color',
          key: 'anyColor',
          type: 'color',
        }}
        value={{ hex: '#ff0000', rgb: { r: 255, g: 0, b: 0, a: 0.5 } }}
        onChange={onChange}
      />
    );

    fireEvent.click(container.querySelector('.color-swatch'));
    const hexInput = screen.getByLabelText('Hex color');
    fireEvent.change(hexInput, { target: { value: '#00ff00' } });

    expect(onChange).toHaveBeenLastCalledWith({
      hex: '#00ff00',
      rgb: { r: 0, g: 255, b: 0, a: 0.5 },
      hsl: { h: 120, s: 1, l: 0.5, a: 0.5 },
      hsv: { h: 120, s: 1, v: 1, a: 0.5 },
      oldHue: 120,
    });

    // Shorthand hex expands to 6-digit #rrggbb while preserving alpha
    fireEvent.change(hexInput, { target: { value: 'abc' } });
    expect(onChange).toHaveBeenLastCalledWith({
      hex: '#aabbcc',
      rgb: { r: 170, g: 187, b: 204, a: 0.5 },
      hsl: { h: 210, s: 0.25, l: 0.7333, a: 0.5 },
      hsv: { h: 210, s: 0.1667, v: 0.8, a: 0.5 },
      oldHue: 210,
    });

    // Visual Hue slider also emits the full shape with hsv and oldHue
    const hueSlider = screen.getByRole('slider', { name: 'Hue' });
    fireEvent.keyDown(hueSlider, { keyCode: 39 });
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({
        hex: expect.stringMatching(/^#[0-9a-f]{6}$/),
        rgb: expect.objectContaining({ a: 0.5 }),
        hsl: expect.objectContaining({ a: 0.5 }),
        hsv: expect.objectContaining({
          h: expect.any(Number),
          s: expect.any(Number),
          v: expect.any(Number),
          a: 0.5,
        }),
        oldHue: expect.any(Number),
      })
    );
  });

  it('never emits an invalid hex for non-hex CSS color strings and parses them across formats', () => {
    const onChange = vi.fn();
    const { container, rerender } = render(
      <ColorField
        field={{
          label: 'Named Color',
          key: 'namedColor',
          type: 'color',
          format: 'hex',
        }}
        value="red"
        onChange={onChange}
      />
    );

    expect(container.querySelector('.color')).toHaveStyle({
      background: '#ff0000',
    });

    fireEvent.click(container.querySelector('.color-swatch'));
    expect(screen.getByLabelText('Hex color')).toHaveValue('#ff0000');

    const hueSlider = screen.getByRole('slider', { name: 'Hue' });
    fireEvent.keyDown(hueSlider, { keyCode: 39 });
    expect(onChange).toHaveBeenLastCalledWith(
      expect.stringMatching(/^#[0-9a-f]{6}$/)
    );

    // rgb() string in hex format
    rerender(
      <ColorField
        field={{
          label: 'Named Color',
          key: 'namedColor',
          type: 'color',
          format: 'hex',
        }}
        value="rgb(0, 128, 255)"
        onChange={onChange}
      />
    );
    expect(screen.getByLabelText('Hex color')).toHaveValue('#0080ff');

    // Invalid string falls back to default white instead of emitting #nannannan
    rerender(
      <ColorField
        field={{
          label: 'Named Color',
          key: 'namedColor',
          type: 'color',
          format: 'hex',
        }}
        value="not-a-color"
        onChange={onChange}
      />
    );
    expect(screen.getByLabelText('Hex color')).toHaveValue('#ffffff');
    fireEvent.keyDown(screen.getByRole('slider', { name: 'Color' }), {
      keyCode: 39,
    });
    expect(onChange).toHaveBeenLastCalledWith(
      expect.stringMatching(/^#[0-9a-f]{6}$/)
    );

    // Non-hex strings also parse cleanly in rgb and hsl formats
    rerender(
      <ColorField
        field={{
          label: 'Named Color',
          key: 'namedColor',
          type: 'color',
          format: 'rgb',
        }}
        value="red"
        onChange={onChange}
      />
    );
    expect(screen.getByRole('spinbutton', { name: 'Red' })).toHaveValue(255);
    expect(screen.getByRole('spinbutton', { name: 'Green' })).toHaveValue(0);
    expect(screen.getByRole('spinbutton', { name: 'Blue' })).toHaveValue(0);

    rerender(
      <ColorField
        field={{
          label: 'Named Color',
          key: 'namedColor',
          type: 'color',
          format: 'hsl',
        }}
        value="red"
        onChange={onChange}
      />
    );
    expect(screen.getByRole('spinbutton', { name: 'Hue' })).toHaveValue(0);
    expect(screen.getByRole('spinbutton', { name: 'Saturation' })).toHaveValue(
      100
    );
    expect(screen.getByRole('spinbutton', { name: 'Lightness' })).toHaveValue(
      50
    );
  });
});
