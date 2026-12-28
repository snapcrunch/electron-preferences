// @vitest-environment jsdom
import ReactDOM from 'react-dom';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { screen, fireEvent, act } from '@testing-library/react';

describe('Renderer App (src/app/index.jsx)', () => {
  let selectSectionHandler;

  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers();
    selectSectionHandler = null;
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
      onSelectSection: vi.fn((handler) => {
        selectSectionHandler = handler;

        return () => {
          selectSectionHandler = null;
        };
      }),
    };
  });

  afterEach(() => {
    const appEl = document.querySelector('#window');
    if (appEl) {
      act(() => {
        // eslint-disable-next-line react/no-deprecated -- Tracked in #217
        ReactDOM.unmountComponentAtNode(appEl);
      });
    }
    if (vi.isFakeTimers()) {
      act(() => {
        vi.runOnlyPendingTimers();
      });
    }
    document.body.className = '';
    document.body.innerHTML = '';
    vi.useRealTimers();
    delete globalThis.api;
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

  it('switches sections via api.onSelectSection and ignores unknown or disabled section IDs', async () => {
    await import('../../src/app/index.jsx');

    expect(globalThis.api.onSelectSection).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('tab', { name: 'About' })).toHaveAttribute(
      'aria-selected',
      'true'
    );

    selectSectionHandler('notes');
    expect(screen.getByRole('tab', { name: 'Notes' })).toHaveAttribute(
      'aria-selected',
      'true'
    );
    expect(screen.getByLabelText('Note Title')).toBeInTheDocument();

    // Unknown or disabled section IDs are safely ignored
    selectSectionHandler('disabled-section');
    selectSectionHandler('does-not-exist');
    expect(screen.getByRole('tab', { name: 'Notes' })).toHaveAttribute(
      'aria-selected',
      'true'
    );
    expect(screen.getByLabelText('Note Title')).toBeInTheDocument();
  });

  it('ignores selectSection requests for sections hidden by hideFunction until visible', async () => {
    globalThis.api.getSections.mockReturnValue([
      {
        id: 'about',
        label: 'About',
        icon: 'single-01',
        form: {
          groups: [
            {
              label: 'Identity',
              fields: [{ label: 'First Name', key: 'firstName', type: 'text' }],
            },
          ],
        },
      },
      {
        id: 'secret',
        label: 'Secret',
        icon: 'lock',
        hideFunction: (prefs) => prefs.about?.firstName !== 'Unlock',
        form: {
          groups: [
            {
              label: 'Secret Group',
              fields: [{ label: 'Secret Key', key: 'secretKey', type: 'text' }],
            },
          ],
        },
      },
    ]);

    await import('../../src/app/index.jsx');

    selectSectionHandler('secret');
    expect(screen.getByRole('tab', { name: 'About' })).toHaveAttribute(
      'aria-selected',
      'true'
    );
    expect(screen.queryByLabelText('Secret Key')).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('First Name'), {
      target: { value: 'Unlock' },
    });

    selectSectionHandler('secret');
    expect(screen.getByRole('tab', { name: 'Secret' })).toHaveAttribute(
      'aria-selected',
      'true'
    );
    expect(screen.getByLabelText('Secret Key')).toBeInTheDocument();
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

  it('guards api.onSelectSection against main-process hiddenMap and refreshes closure-gated visibility', async () => {
    let featureUnlocked = false;
    globalThis.api.getSections.mockReturnValue([
      {
        id: 'about',
        label: 'About',
        icon: 'single-01',
        form: {
          groups: [
            {
              label: 'Identity',
              fields: [{ label: 'First Name', key: 'firstName', type: 'text' }],
            },
          ],
        },
      },
      {
        id: 'secret',
        label: 'Secret Tab',
        icon: 'lock',
        _hideFunctionId: 'section:1',
        form: {
          groups: [
            {
              label: 'Secret Group',
              fields: [{ label: 'Secret Key', key: 'secretKey', type: 'text' }],
            },
          ],
        },
      },
    ]);
    globalThis.api.evaluateHideFunctions = vi.fn(() => ({
      'section:1': !featureUnlocked,
    }));

    await import('../../src/app/index.jsx');

    // Ignored while hidden in main process
    selectSectionHandler('secret');
    expect(screen.getByRole('tab', { name: 'About' })).toHaveAttribute(
      'aria-selected',
      'true'
    );
    expect(screen.queryByLabelText('Secret Key')).not.toBeInTheDocument();

    // Main-process closure flips visibility without a field change
    featureUnlocked = true;
    selectSectionHandler('secret');
    expect(screen.getByRole('tab', { name: 'Secret Tab' })).toHaveAttribute(
      'aria-selected',
      'true'
    );
    expect(screen.getByLabelText('Secret Key')).toBeInTheDocument();
  });

  it('skips api.evaluateHideFunctions when no sections, groups, or fields define _hideFunctionId', async () => {
    globalThis.api.evaluateHideFunctions = vi.fn(() => ({}));

    await import('../../src/app/index.jsx');
    fireEvent.change(screen.getByLabelText('First Name'), {
      target: { value: 'Grace' },
    });

    expect(globalThis.api.evaluateHideFunctions).not.toHaveBeenCalled();
  });

  it('registers #window as ReactModal app element and opens list/secret modals without warnings (GH #221)', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      globalThis.api.getSections.mockReturnValue([
        {
          id: 'modals',
          label: 'Modals',
          icon: 'lock',
          form: {
            groups: [
              {
                label: 'Modal Fields',
                fields: [
                  { label: 'Foods', key: 'foods', type: 'list' },
                  { label: 'Token', key: 'token', type: 'secret' },
                ],
              },
            ],
          },
        },
      ]);
      globalThis.api.getPreferences.mockReturnValue({
        modals: { foods: ['Pizza'], token: '' },
      });

      await import('../../src/app/index.jsx');

      const unexpectedMountErrors = errorSpy.mock.calls.filter(
        (args) => !String(args[0] ?? '').includes('ReactDOM.render')
      );
      expect(unexpectedMountErrors).toEqual([]);
      errorSpy.mockClear();

      const appWindow = document.querySelector('#window');

      fireEvent.click(screen.getByRole('button', { name: 'Add' }));
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      expect(appWindow).toHaveAttribute('aria-hidden', 'true');
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
      act(() => {
        vi.advanceTimersByTime(100);
      });
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(appWindow).not.toHaveAttribute('aria-hidden');

      fireEvent.click(screen.getByRole('button', { name: 'Change' }));
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      expect(appWindow).toHaveAttribute('aria-hidden', 'true');
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
      act(() => {
        vi.advanceTimersByTime(100);
      });
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(appWindow).not.toHaveAttribute('aria-hidden');

      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
    }
  });
});
