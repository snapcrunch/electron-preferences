// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import AcceleratorField from '../../../src/app/components/main/components/group/components/fields/accelerator/index.jsx';

describe('AcceleratorField', () => {
  it('captures modifier + key combinations and emits accelerator string', () => {
    const onChange = vi.fn();
    const field = {
      label: 'Shortcut',
      key: 'shortcut',
      type: 'accelerator',
      help: 'Press a shortcut',
    };

    render(<AcceleratorField field={field} value="" onChange={onChange} />);

    const input = screen.getByLabelText('Shortcut');
    expect(screen.getByText('Press a shortcut')).toBeInTheDocument();

    fireEvent.keyDown(input, {
      keyCode: 75,
      which: 75,
      ctrlKey: true,
      shiftKey: true,
    });
    expect(onChange).toHaveBeenCalledWith('Control+Shift+K');

    fireEvent.keyUp(input);
  });

  it('requires a modifier when modifierRequired is true', () => {
    const onChange = vi.fn();
    const field = {
      label: 'Shortcut',
      key: 'shortcut',
      type: 'accelerator',
      modifierRequired: true,
    };

    render(
      <AcceleratorField field={field} value="Control+A" onChange={onChange} />
    );

    const input = screen.getByLabelText('Shortcut');
    fireEvent.keyDown(input, { keyCode: 65, which: 65 });
    expect(onChange).not.toHaveBeenCalled();

    fireEvent.keyDown(input, { keyCode: 65, which: 65, ctrlKey: true });
    expect(onChange).toHaveBeenCalledWith('Control+A');
  });

  it('clears the accelerator on Backspace or Delete without modifiers', () => {
    const onChange = vi.fn();
    render(
      <AcceleratorField
        field={{ label: 'Shortcut', key: 'shortcut', type: 'accelerator' }}
        value="Control+A"
        onChange={onChange}
      />
    );

    const input = screen.getByLabelText('Shortcut');
    fireEvent.keyDown(input, { keyCode: 8, which: 8 });
    expect(onChange).toHaveBeenLastCalledWith('');

    fireEvent.keyDown(input, { keyCode: 46, which: 46 });
    expect(onChange).toHaveBeenLastCalledWith('');
  });

  it('allows a single modifier key when allowOnlyModifier is enabled (GH #218)', () => {
    const onChange = vi.fn();
    const errors = [];
    const onWindowError = (event) => {
      event.preventDefault();
      errors.push(event.error);
    };

    window.addEventListener('error', onWindowError);
    try {
      render(
        <AcceleratorField
          field={{
            label: 'Shortcut',
            key: 'shortcut',
            type: 'accelerator',
            allowOnlyModifier: true,
          }}
          value=""
          onChange={onChange}
        />
      );

      const input = screen.getByLabelText('Shortcut');
      fireEvent.keyDown(input, { keyCode: 17, which: 17, ctrlKey: true });

      expect(errors).toEqual([]);
      expect(onChange).toHaveBeenCalledWith('Control');

      fireEvent.keyDown(input, { keyCode: 16, which: 16, shiftKey: true });
      expect(onChange).toHaveBeenLastCalledWith('Shift');

      fireEvent.keyDown(input, { keyCode: 18, which: 18, altKey: true });
      expect(onChange).toHaveBeenLastCalledWith('Alt');

      fireEvent.keyDown(input, { keyCode: 91, which: 91, metaKey: true });
      expect(onChange).toHaveBeenLastCalledWith('Meta');

      // Multiple simultaneous modifiers should not emit a single-modifier shortcut
      onChange.mockClear();
      fireEvent.keyDown(input, {
        keyCode: 16,
        which: 16,
        ctrlKey: true,
        shiftKey: true,
      });
      expect(onChange).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener('error', onWindowError);
    }
  });

  it('ignores modifier-only keys unless allowOnlyModifier is true and enforces modifierRequired', () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <AcceleratorField
        field={{
          label: 'Shortcut',
          key: 'shortcut',
          type: 'accelerator',
          allowOnlyModifier: false,
        }}
        value=""
        onChange={onChange}
      />
    );

    const input = screen.getByLabelText('Shortcut');
    fireEvent.keyDown(input, { keyCode: 17, which: 17, ctrlKey: true });
    expect(onChange).not.toHaveBeenCalled();

    rerender(
      <AcceleratorField
        field={{
          label: 'Shortcut',
          key: 'shortcut',
          type: 'accelerator',
          modifierRequired: true,
          allowOnlyModifier: true,
        }}
        value=""
        onChange={onChange}
      />
    );

    // Non-modifier alone is blocked by modifierRequired
    fireEvent.keyDown(input, { keyCode: 65, which: 65 });
    expect(onChange).not.toHaveBeenCalled();

    // Single modifier is permitted by allowOnlyModifier
    fireEvent.keyDown(input, { keyCode: 16, which: 16, shiftKey: true });
    expect(onChange).toHaveBeenCalledWith('Shift');
  });

  it('stays controlled when value is undefined without console warnings', () => {
    const onChange = vi.fn();
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      render(
        <AcceleratorField
          field={{ label: 'Shortcut', key: 'shortcut', type: 'accelerator' }}
          onChange={onChange}
        />
      );

      const input = screen.getByLabelText('Shortcut');
      expect(input).toHaveValue('');

      fireEvent.keyDown(input, { keyCode: 75, which: 75, ctrlKey: true });
      expect(input).toHaveValue('Control+K');
      expect(onChange).toHaveBeenCalledWith('Control+K');

      fireEvent.keyUp(input);
      expect(input).toHaveValue('');
      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
    }
  });
});
