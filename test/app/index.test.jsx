// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { screen, fireEvent } from '@testing-library/react';

describe('Renderer App (src/app/index.jsx)', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers();
    Element.prototype.scrollTo = vi.fn();
    document.body.innerHTML = '<div id="window"></div>';

    globalThis.api = {
      getSections: vi.fn(() => [
        {
          id: 'about',
          label: 'About',
          icon: 'single-01',
          form: {
            groups: [
              {
                label: 'Identity',
                fields: [
                  { label: 'First Name', key: 'firstName', type: 'text' },
                ],
              },
            ],
          },
        },
        {
          id: 'disabled-section',
          label: 'Disabled',
          icon: 'lock',
          enabled: false,
          form: { groups: [] },
        },
        {
          id: 'notes',
          label: 'Notes',
          icon: 'folder-15',
          form: {
            groups: [
              {
                label: 'Notes Group',
                fields: [{ label: 'Note Title', key: 'title', type: 'text' }],
              },
            ],
          },
        },
      ]),
      getPreferences: vi.fn(() => ({
        about: { firstName: 'Ada' },
      })),
      getConfig: vi.fn(() => ({
        debounce: 100,
      })),
      setPreferences: vi.fn(),
    };
  });

  afterEach(() => {
    vi.useRealTimers();
    delete globalThis.api;
    document.body.innerHTML = '';
  });

  it('mounts into #window, filters disabled sections, switches sections, and debounces preference saves', async () => {
    await import('../../src/app/index.jsx');

    expect(screen.getByRole('tab', { name: 'About' })).toHaveAttribute(
      'aria-selected',
      'true'
    );
    expect(screen.getByRole('tab', { name: 'Notes' })).toBeInTheDocument();
    expect(
      screen.queryByRole('tab', { name: 'Disabled' })
    ).not.toBeInTheDocument();

    const nameInput = screen.getByLabelText('First Name');
    expect(nameInput).toHaveValue('Ada');

    fireEvent.change(nameInput, { target: { value: 'Grace' } });
    expect(globalThis.api.setPreferences).not.toHaveBeenCalled();

    vi.advanceTimersByTime(100);
    expect(globalThis.api.setPreferences).toHaveBeenCalledTimes(1);
    expect(globalThis.api.setPreferences).toHaveBeenCalledWith({
      about: { firstName: 'Grace' },
      notes: {},
    });

    fireEvent.click(screen.getByRole('tab', { name: 'Notes' }));
    expect(screen.getByLabelText('Note Title')).toBeInTheDocument();
  });

  it('evaluates main-process hideFunctions via api.evaluateHideFunctions on mount and field changes', async () => {
    globalThis.api.getSections.mockReturnValue([
      {
        id: 'about',
        label: 'About',
        icon: 'single-01',
        form: {
          groups: [
            {
              label: 'Identity',
              fields: [
                { label: 'First Name', key: 'firstName', type: 'text' },
                {
                  label: 'Conditional Detail',
                  key: 'detail',
                  type: 'text',
                  _hideFunctionId: 'field:0:0:1',
                },
              ],
            },
            {
              label: 'Conditional Group',
              _hideFunctionId: 'group:0:1',
              fields: [
                { label: 'Group Detail', key: 'groupDetail', type: 'text' },
              ],
            },
          ],
        },
      },
      {
        id: 'secret',
        label: 'Secret Tab',
        icon: 'lock',
        _hideFunctionId: 'section:1',
        form: { groups: [] },
      },
    ]);
    globalThis.api.evaluateHideFunctions = vi.fn((prefs) => ({
      'field:0:0:1': prefs.about?.firstName !== 'Unlock',
      'group:0:1': prefs.about?.firstName !== 'Unlock',
      'section:1': prefs.about?.firstName !== 'Unlock',
    }));

    await import('../../src/app/index.jsx');

    expect(globalThis.api.evaluateHideFunctions).toHaveBeenCalledTimes(1);
    expect(
      screen.queryByLabelText('Conditional Detail')
    ).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Group Detail')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('tab', { name: 'Secret Tab' })
    ).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('First Name'), {
      target: { value: 'Unlock' },
    });

    expect(globalThis.api.evaluateHideFunctions).toHaveBeenCalledTimes(2);
    expect(screen.getByLabelText('Conditional Detail')).toBeInTheDocument();
    expect(screen.getByLabelText('Group Detail')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Secret Tab' })).toBeInTheDocument();
  });

  it('skips api.evaluateHideFunctions when no sections, groups, or fields define _hideFunctionId', async () => {
    globalThis.api.evaluateHideFunctions = vi.fn(() => ({}));

    await import('../../src/app/index.jsx');
    fireEvent.change(screen.getByLabelText('First Name'), {
      target: { value: 'Grace' },
    });

    expect(globalThis.api.evaluateHideFunctions).not.toHaveBeenCalled();
  });
});
