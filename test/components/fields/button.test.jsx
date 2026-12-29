// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import ButtonField from '../../../src/app/components/main/components/group/components/fields/button/index.jsx';

describe('ButtonField', () => {
  beforeEach(() => {
    globalThis.api = {
      sendButtonClick: vi.fn(),
    };
  });

  afterEach(() => {
    delete globalThis.api;
  });

  it('renders label, custom buttonLabel, and help text, and sends button click via api', () => {
    const field = {
      label: 'Reset',
      key: 'reset-action',
      type: 'button',
      buttonLabel: 'Reset Now',
      help: 'Resets everything',
    };

    render(<ButtonField field={field} />);

    expect(screen.getByText('Reset')).toBeInTheDocument();
    expect(screen.getByText('Resets everything')).toBeInTheDocument();

    const button = screen.getByRole('button', { name: 'Reset Now' });
    fireEvent.click(button);

    expect(globalThis.api.sendButtonClick).toHaveBeenCalledWith('reset-action');
  });

  it('uses "Click Here" as default button label', () => {
    render(
      <ButtonField field={{ label: 'Action', key: 'act', type: 'button' }} />
    );
    expect(
      screen.getByRole('button', { name: 'Click Here' })
    ).toBeInTheDocument();
  });

  it('hides label when hideLabel is boolean true or legacy "true" and shows it otherwise (GH #219)', () => {
    const { rerender } = render(
      <ButtonField
        field={{
          label: 'Action Label',
          key: 'act',
          type: 'button',
          hideLabel: true,
        }}
      />
    );

    expect(screen.queryByText('Action Label')).not.toBeInTheDocument();

    rerender(
      <ButtonField
        field={{
          label: 'Action Label',
          key: 'act',
          type: 'button',
          hideLabel: 'true',
        }}
      />
    );
    expect(screen.queryByText('Action Label')).not.toBeInTheDocument();

    rerender(
      <ButtonField
        field={{
          label: 'Action Label',
          key: 'act',
          type: 'button',
          hideLabel: false,
        }}
      />
    );
    expect(screen.getByText('Action Label')).toBeInTheDocument();

    rerender(
      <ButtonField
        field={{
          label: 'Action Label',
          key: 'act',
          type: 'button',
          hideLabel: 'false',
        }}
      />
    );
    expect(screen.getByText('Action Label')).toBeInTheDocument();

    rerender(
      <ButtonField
        field={{
          label: 'Action Label',
          key: 'act',
          type: 'button',
        }}
      />
    );
    expect(screen.getByText('Action Label')).toBeInTheDocument();
  });
});
