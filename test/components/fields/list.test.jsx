// @vitest-environment jsdom
import React from 'react';
import ReactModal from 'react-modal';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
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

  it('keeps the selection on an item that is there, without React warnings', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const onChange = vi.fn();
    const field = { label: 'Items', key: 'items', type: 'list' };

    const { container, rerender } = render(
      <ListField field={field} value={['A', 'B', 'A']} onChange={onChange} />,
      { container: appRoot }
    );
    const select = container.querySelector('select.ep-list');
    expect(select.selectedIndex).toBe(0);

    // The third item has the same text as the first one
    select.selectedIndex = 2;
    fireEvent.change(select);
    expect(select.selectedIndex).toBe(2);
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    expect(onChange).toHaveBeenLastCalledWith(['A', 'B']);

    // The last item is gone, so the one before it is selected and removed next
    rerender(
      <ListField field={field} value={['A', 'B']} onChange={onChange} />
    );
    expect(select.selectedIndex).toBe(1);
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    expect(onChange).toHaveBeenLastCalledWith(['A']);

    // `value` still has the wrong PropType (#229)
    const warnings = errorSpy.mock.calls.filter(
      (call) => !call.join(' ').includes('Failed %s type')
    );
    expect(warnings).toEqual([]);
    errorSpy.mockRestore();
  });
});
