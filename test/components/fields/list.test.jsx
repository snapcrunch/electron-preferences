// @vitest-environment jsdom
import React from 'react';
import ReactModal from 'react-modal';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  render,
  screen,
  fireEvent,
  waitFor,
  act,
} from '@testing-library/react';
import ListField from '../../../src/app/components/main/components/group/components/fields/list/index.jsx';

describe('ListField', () => {
  let appRoot;

  beforeEach(() => {
    appRoot = document.createElement('div');
    document.body.appendChild(appRoot);
    ReactModal.setAppElement(appRoot);
  });

  afterEach(() => {
    appRoot.remove();
  });

  it('renders items, validates and adds new items via modal, and supports cancel', async () => {
    const onChange = vi.fn();
    const field = {
      label: 'Favorite Foods',
      key: 'foods',
      type: 'list',
      addItemLabel: 'Food Name',
      addItemValidator: /^[A-Za-z ]+$/.toString(),
      help: 'List your foods',
    };

    render(
      <ListField
        field={field}
        value={['Pizza', 'Tacos']}
        onChange={onChange}
      />,
      { container: appRoot }
    );

    expect(screen.getByText('Favorite Foods')).toBeInTheDocument();
    expect(screen.getByText('List your foods')).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Pizza' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Tacos' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Add' }));

    const modalInput = screen.getByLabelText('Food Name');
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();

    // Invalid input (digits) keeps Save disabled
    fireEvent.change(modalInput, { target: { value: '12345' } });
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();

    // Valid input enables Save
    fireEvent.change(modalInput, { target: { value: 'Ice Cream' } });
    const saveButton = screen.getByRole('button', { name: 'Save' });
    expect(saveButton).toBeEnabled();

    fireEvent.click(saveButton);
    expect(onChange).toHaveBeenCalledWith(['Pizza', 'Tacos', 'Ice Cream']);

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    // Re-open and cancel does not call onChange
    onChange.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    fireEvent.change(screen.getByLabelText('Food Name'), {
      target: { value: 'Salad' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onChange).not.toHaveBeenCalled();

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  it('removes the selected item and enforces min and max button states', () => {
    const onChange = vi.fn();
    const field = {
      label: 'Items',
      key: 'items',
      type: 'list',
      min: 1,
      max: 2,
    };

    const { container, rerender } = render(
      <ListField field={field} value={['One', 'Two']} onChange={onChange} />,
      { container: appRoot }
    );

    expect(screen.getByRole('button', { name: 'Add' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Remove' })).toBeEnabled();

    const select = container.querySelector('select.ep-list');
    select.selectedIndex = 1;
    fireEvent.change(select);
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));

    expect(onChange).toHaveBeenCalledWith(['One']);

    rerender(<ListField field={field} value={['One']} onChange={onChange} />);
    expect(screen.getByRole('button', { name: 'Add' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Remove' })).toBeDisabled();
  });

  it('reorders items up and down when orderable is true', () => {
    const onChange = vi.fn();
    const field = {
      label: 'Places',
      key: 'places',
      type: 'list',
      orderable: true,
    };

    const { container, rerender } = render(
      <ListField
        field={field}
        value={['First', 'Second', 'Third']}
        onChange={onChange}
      />,
      { container: appRoot }
    );

    // Move index 0 down -> [Second, First, Third]
    fireEvent.click(screen.getByRole('button', { name: 'Move down' }));
    expect(onChange).toHaveBeenLastCalledWith(['Second', 'First', 'Third']);

    rerender(
      <ListField
        field={field}
        value={['Second', 'First', 'Third']}
        onChange={onChange}
      />
    );

    // Move index 1 back up -> [First, Second, Third]
    const select = container.querySelector('select.ep-list');
    select.selectedIndex = 1;
    fireEvent.change(select);
    fireEvent.click(screen.getByRole('button', { name: 'Move up' }));
    expect(onChange).toHaveBeenLastCalledWith(['First', 'Second', 'Third']);
  });

  it('controls select value by index cleanly and clamps on removal without React warnings (GH #221, #229)', () => {
    const onChange = vi.fn();
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      const field = {
        label: 'Items',
        key: 'items',
        type: 'list',
      };

      const { container, rerender } = render(
        <ListField field={field} value={['One', 'Two']} onChange={onChange} />,
        { container: appRoot }
      );

      const select = container.querySelector('select.ep-list');
      expect(select).toHaveValue('0');

      fireEvent.change(select, { target: { value: '1' } });
      expect(select).toHaveValue('1');

      fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
      expect(onChange).toHaveBeenCalledWith(['One']);

      rerender(<ListField field={field} value={['One']} onChange={onChange} />);
      expect(select).toHaveValue('0');

      // Removing down to an empty list keeps select controlled and disables Remove
      rerender(<ListField field={field} value={[]} onChange={onChange} />);
      expect(select.value).toBe('');
      expect(select.options).toHaveLength(0);
      expect(screen.getByRole('button', { name: 'Remove' })).toBeDisabled();

      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
    }
  });

  it('tracks duplicate items accurately by index during selection, reorder, and removal', () => {
    const onChange = vi.fn();
    const field = {
      label: 'Fruits',
      key: 'fruits',
      type: 'list',
      orderable: true,
    };

    const { container, rerender } = render(
      <ListField
        field={field}
        value={['Apple', 'Banana', 'Apple']}
        onChange={onChange}
      />,
      { container: appRoot }
    );

    const select = container.querySelector('select.ep-list');
    fireEvent.change(select, { target: { value: '2' } });
    expect(select.selectedIndex).toBe(2);
    expect(select).toHaveValue('2');

    fireEvent.click(screen.getByRole('button', { name: 'Move up' }));
    expect(onChange).toHaveBeenLastCalledWith(['Apple', 'Apple', 'Banana']);

    rerender(
      <ListField
        field={field}
        value={['Apple', 'Apple', 'Banana']}
        onChange={onChange}
      />
    );
    expect(select.selectedIndex).toBe(1);
    expect(select).toHaveValue('1');

    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    expect(onChange).toHaveBeenLastCalledWith(['Apple', 'Banana']);
  });

  it('tracks selection automatically across consecutive moves and ignores boundary/empty no-ops', () => {
    const onChange = vi.fn();
    const field = {
      label: 'Places',
      key: 'places',
      type: 'list',
      orderable: true,
    };

    const { container, rerender } = render(
      <ListField
        field={field}
        value={['First', 'Second', 'Third']}
        onChange={onChange}
      />,
      { container: appRoot }
    );

    const select = container.querySelector('select.ep-list');
    const moveUp = screen.getByRole('button', { name: 'Move up' });
    const moveDown = screen.getByRole('button', { name: 'Move down' });

    // Already at index 0: Move up is a no-op
    fireEvent.click(moveUp);
    expect(onChange).not.toHaveBeenCalled();

    // Move index 0 -> 1 -> 2 without manual selectedIndex override
    fireEvent.click(moveDown);
    expect(onChange).toHaveBeenLastCalledWith(['Second', 'First', 'Third']);
    rerender(
      <ListField
        field={field}
        value={['Second', 'First', 'Third']}
        onChange={onChange}
      />
    );
    expect(select.selectedIndex).toBe(1);

    fireEvent.click(moveDown);
    expect(onChange).toHaveBeenLastCalledWith(['Second', 'Third', 'First']);
    rerender(
      <ListField
        field={field}
        value={['Second', 'Third', 'First']}
        onChange={onChange}
      />
    );
    expect(select.selectedIndex).toBe(2);

    // Already at last index: Move down is a no-op
    onChange.mockClear();
    fireEvent.click(moveDown);
    expect(onChange).not.toHaveBeenCalled();

    // Move back up automatically from index 2 -> 1
    fireEvent.click(moveUp);
    expect(onChange).toHaveBeenLastCalledWith(['Second', 'First', 'Third']);
    rerender(
      <ListField
        field={field}
        value={['Second', 'First', 'Third']}
        onChange={onChange}
      />
    );
    expect(select.selectedIndex).toBe(1);

    // Empty list no-ops
    onChange.mockClear();
    rerender(<ListField field={field} value={[]} onChange={onChange} />);
    fireEvent.click(moveUp);
    fireEvent.click(moveDown);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('clamps selectedIndex when list shrinks externally so later additions do not jump forward', () => {
    const field = {
      label: 'Items',
      key: 'items',
      type: 'list',
    };

    const { container, rerender } = render(
      <ListField field={field} value={['A', 'B', 'C']} onChange={vi.fn()} />,
      { container: appRoot }
    );

    const select = container.querySelector('select.ep-list');
    fireEvent.change(select, { target: { value: '2' } });
    expect(select.selectedIndex).toBe(2);

    rerender(<ListField field={field} value={['A']} onChange={vi.fn()} />);
    expect(select.selectedIndex).toBe(0);

    rerender(
      <ListField field={field} value={['A', 'B', 'C']} onChange={vi.fn()} />
    );
    expect(select.selectedIndex).toBe(0);
  });

  it('passes modalCloseTimeoutMS to ReactModal for 0, custom, and default timeouts', () => {
    vi.useFakeTimers();
    let unmount;

    try {
      const rendered = render(
        <ListField
          field={{
            label: 'Items',
            key: 'items',
            type: 'list',
            modalCloseTimeoutMS: 0,
          }}
          value={['One']}
          onChange={vi.fn()}
        />,
        { container: appRoot }
      );
      unmount = rendered.unmount;

      // 0ms timeout closes immediately on Cancel
      fireEvent.click(screen.getByRole('button', { name: 'Add' }));
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

      // Custom 250ms timeout
      rendered.rerender(
        <ListField
          field={{
            label: 'Items',
            key: 'items',
            type: 'list',
            modalCloseTimeoutMS: 250,
          }}
          value={['One']}
          onChange={vi.fn()}
        />
      );
      fireEvent.click(screen.getByRole('button', { name: 'Add' }));
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
      act(() => {
        vi.advanceTimersByTime(200);
      });
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      act(() => {
        vi.advanceTimersByTime(50);
      });
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

      // Default 100ms timeout
      rendered.rerender(
        <ListField
          field={{ label: 'Items', key: 'items', type: 'list' }}
          value={['One']}
          onChange={vi.fn()}
        />
      );
      fireEvent.click(screen.getByRole('button', { name: 'Add' }));
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
      act(() => {
        vi.advanceTimersByTime(50);
      });
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      act(() => {
        vi.advanceTimersByTime(50);
      });
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    } finally {
      if (unmount) {
        unmount();
      }
      vi.useRealTimers();
    }
  });
});
