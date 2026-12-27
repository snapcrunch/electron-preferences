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

  it.each([true, 'true'])('hides label when hideLabel is %o', (hideLabel) => {
    render(
      <ButtonField
        field={{ label: 'Hidden Label', key: 'act', type: 'button', hideLabel }}
      />
    );

    expect(screen.queryByText('Hidden Label')).not.toBeInTheDocument();
    expect(screen.getByRole('button')).toBeInTheDocument();
  });

  it.each([undefined, false, 'false'])(
    'shows label when hideLabel is %o',
    (hideLabel) => {
      render(
        <ButtonField
          field={{ label: 'My Label', key: 'act', type: 'button', hideLabel }}
        />
      );

      expect(screen.getByText('My Label')).toBeInTheDocument();
    }
  );
});
