// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';

describe('Renderer App (src/app/index.jsx)', () => {
  let selectSectionHandler;
  let preferencesUpdatedHandler;
  let unsubscribeSelectSectionSpy;
  let unsubscribePreferencesUpdatedSpy;
  let appModule;

  const mountApp = async () => {
    let mod;
    await act(async () => {
      mod = await import('../../src/app/index.jsx');
    });
    appModule = mod;
    return mod;
  };

  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers();
    selectSectionHandler = null;
    preferencesUpdatedHandler = null;
    unsubscribeSelectSectionSpy = vi.fn(() => {
      selectSectionHandler = null;
    });
    unsubscribePreferencesUpdatedSpy = vi.fn(() => {
      preferencesUpdatedHandler = null;
    });
    appModule = null;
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
        return unsubscribeSelectSectionSpy;
      }),
      onPreferencesUpdated: vi.fn((handler) => {
        preferencesUpdatedHandler = handler;
        return unsubscribePreferencesUpdatedSpy;
      }),
    };
  });

  afterEach(() => {
    if (appModule?.root) {
      act(() => {
        appModule.root.unmount();
      });
      appModule = null;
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
    await mountApp();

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

    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(globalThis.api.setPreferences).toHaveBeenCalledTimes(1);
    expect(globalThis.api.setPreferences).toHaveBeenCalledWith({
      about: { firstName: 'Grace' },
      notes: {},
    });

    fireEvent.click(screen.getByRole('tab', { name: 'Notes' }));
    expect(screen.getByLabelText('Note Title')).toBeInTheDocument();
  });

  it('updates preferences immutably without mutating getPreferences() output and preserves rapid sequential edits', async () => {
    const initialPrefs = {
      about: { firstName: 'Ada', lastName: 'Byron' },
    };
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
                { label: 'Last Name', key: 'lastName', type: 'text' },
              ],
            },
          ],
        },
      },
      {
        id: 'notes',
        label: 'Notes',
        icon: 'folder-15',
        form: { groups: [] },
      },
    ]);
    globalThis.api.getPreferences.mockReturnValue(initialPrefs);

    await mountApp();

    // Normalization must not mutate the object returned by api.getPreferences()
    expect(initialPrefs).toEqual({
      about: { firstName: 'Ada', lastName: 'Byron' },
    });

    fireEvent.change(screen.getByLabelText('First Name'), {
      target: { value: 'Grace' },
    });
    fireEvent.change(screen.getByLabelText('Last Name'), {
      target: { value: 'Hopper' },
    });

    expect(initialPrefs).toEqual({
      about: { firstName: 'Ada', lastName: 'Byron' },
    });
    expect(screen.getByLabelText('First Name')).toHaveValue('Grace');
    expect(screen.getByLabelText('Last Name')).toHaveValue('Hopper');

    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(globalThis.api.setPreferences).toHaveBeenCalledTimes(1);
    expect(globalThis.api.setPreferences).toHaveBeenCalledWith({
      about: { firstName: 'Grace', lastName: 'Hopper' },
      notes: {},
    });
  });

  it('live-syncs UI values and recomputes hiddenMap when onPreferencesUpdated fires from main', async () => {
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
                  label: 'Extra Info',
                  key: 'extra',
                  type: 'text',
                  _hideFunctionId: 'field:0:0:1',
                },
              ],
            },
          ],
        },
      },
    ]);
    globalThis.api.evaluateHideFunctions = vi.fn((prefs) => ({
      'field:0:0:1': prefs.about?.firstName !== 'Admin',
    }));

    await mountApp();

    expect(globalThis.api.onPreferencesUpdated).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText('First Name')).toHaveValue('Ada');
    expect(screen.queryByLabelText('Extra Info')).not.toBeInTheDocument();

    // Main-process preferences.value(...) update
    act(() => {
      preferencesUpdatedHandler({
        about: { firstName: 'Admin', extra: 'Unlocked' },
      });
    });

    expect(screen.getByLabelText('First Name')).toHaveValue('Admin');
    expect(screen.getByLabelText('Extra Info')).toHaveValue('Unlocked');

    // Main-process resetToDefaults() update
    act(() => {
      preferencesUpdatedHandler({
        about: { firstName: 'Default' },
      });
    });

    expect(screen.getByLabelText('First Name')).toHaveValue('Default');
    expect(screen.queryByLabelText('Extra Info')).not.toBeInTheDocument();
  });

  it('cancels a pending debounced save when an external onPreferencesUpdated arrives', async () => {
    await mountApp();

    fireEvent.change(screen.getByLabelText('First Name'), {
      target: { value: 'Unsaved Local Edit' },
    });
    expect(globalThis.api.setPreferences).not.toHaveBeenCalled();

    act(() => {
      preferencesUpdatedHandler({
        about: { firstName: 'Reset By Main' },
      });
    });

    expect(screen.getByLabelText('First Name')).toHaveValue('Reset By Main');

    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(globalThis.api.setPreferences).not.toHaveBeenCalled();
  });

  it('preserves newer local edits and pending debounced save when own-save preferencesUpdated echo arrives', async () => {
    await mountApp();

    const nameInput = screen.getByLabelText('First Name');
    fireEvent.change(nameInput, { target: { value: 'Grace' } });

    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(globalThis.api.setPreferences).toHaveBeenCalledTimes(1);
    expect(globalThis.api.setPreferences).toHaveBeenLastCalledWith({
      about: { firstName: 'Grace' },
      notes: {},
    });

    // User continues typing before main's preferencesUpdated echo arrives
    fireEvent.change(nameInput, { target: { value: 'Grace Hopper' } });
    expect(nameInput).toHaveValue('Grace Hopper');

    // Echo of the earlier save arrives from main
    act(() => {
      preferencesUpdatedHandler({
        about: { firstName: 'Grace' },
        notes: {},
      });
    });

    // Newer local keystrokes and pending save remain intact
    expect(nameInput).toHaveValue('Grace Hopper');

    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(globalThis.api.setPreferences).toHaveBeenCalledTimes(2);
    expect(globalThis.api.setPreferences).toHaveBeenLastCalledWith({
      about: { firstName: 'Grace Hopper' },
      notes: {},
    });
  });

  it('unsubscribes IPC listeners and cancels pending debounced saves on unmount', async () => {
    await mountApp();

    fireEvent.change(screen.getByLabelText('First Name'), {
      target: { value: 'Pending Before Unmount' },
    });

    act(() => {
      appModule.root.unmount();
    });
    appModule = null;

    expect(unsubscribeSelectSectionSpy).toHaveBeenCalledTimes(1);
    expect(unsubscribePreferencesUpdatedSpy).toHaveBeenCalledTimes(1);

    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(globalThis.api.setPreferences).not.toHaveBeenCalled();
  });

  it('switches sections via api.onSelectSection and ignores unknown or disabled section IDs', async () => {
    await mountApp();

    expect(globalThis.api.onSelectSection).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('tab', { name: 'About' })).toHaveAttribute(
      'aria-selected',
      'true'
    );

    act(() => {
      selectSectionHandler('notes');
    });
    expect(screen.getByRole('tab', { name: 'Notes' })).toHaveAttribute(
      'aria-selected',
      'true'
    );
    expect(screen.getByLabelText('Note Title')).toBeInTheDocument();

    // Unknown or disabled section IDs are safely ignored
    act(() => {
      selectSectionHandler('disabled-section');
      selectSectionHandler('does-not-exist');
    });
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

    await mountApp();

    act(() => {
      selectSectionHandler('secret');
    });
    expect(screen.getByRole('tab', { name: 'About' })).toHaveAttribute(
      'aria-selected',
      'true'
    );
    expect(screen.queryByLabelText('Secret Key')).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('First Name'), {
      target: { value: 'Unlock' },
    });

    act(() => {
      selectSectionHandler('secret');
    });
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

    await mountApp();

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

    await mountApp();

    // Ignored while hidden in main process
    act(() => {
      selectSectionHandler('secret');
    });
    expect(screen.getByRole('tab', { name: 'About' })).toHaveAttribute(
      'aria-selected',
      'true'
    );
    expect(screen.queryByLabelText('Secret Key')).not.toBeInTheDocument();

    // Main-process closure flips visibility without a field change
    featureUnlocked = true;
    act(() => {
      selectSectionHandler('secret');
    });
    expect(screen.getByRole('tab', { name: 'Secret Tab' })).toHaveAttribute(
      'aria-selected',
      'true'
    );
    expect(screen.getByLabelText('Secret Key')).toBeInTheDocument();

    // If a subsequent selectSection refresh hides the currently active section, fall back to a visible one
    featureUnlocked = false;
    act(() => {
      selectSectionHandler('does-not-exist');
    });
    expect(
      screen.queryByRole('tab', { name: 'Secret Tab' })
    ).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'About' })).toHaveAttribute(
      'aria-selected',
      'true'
    );
    expect(screen.getByLabelText('First Name')).toBeInTheDocument();
  });

  it('falls back to the first visible section when sections[0] is hidden on mount', async () => {
    globalThis.api.getSections.mockReturnValue([
      {
        id: 'hidden-first',
        label: 'Hidden First',
        icon: 'lock',
        _hideFunctionId: 'section:0',
        form: {
          groups: [
            {
              label: 'Hidden Group',
              fields: [{ label: 'Hidden Field', key: 'hidden', type: 'text' }],
            },
          ],
        },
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
    ]);
    globalThis.api.evaluateHideFunctions = vi.fn(() => ({
      'section:0': true,
    }));

    await mountApp();

    expect(
      screen.queryByRole('tab', { name: 'Hidden First' })
    ).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Notes' })).toHaveAttribute(
      'aria-selected',
      'true'
    );
    expect(screen.getByLabelText('Note Title')).toBeInTheDocument();
  });

  it('falls back to the first visible section when the active section becomes hidden by a field change or onPreferencesUpdated', async () => {
    globalThis.api.getSections.mockReturnValue([
      {
        id: 'about',
        label: 'About',
        icon: 'single-01',
        _hideFunctionId: 'section:0',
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
        id: 'notes',
        label: 'Notes',
        icon: 'folder-15',
        _hideFunctionId: 'section:1',
        form: {
          groups: [
            {
              label: 'Notes Group',
              fields: [{ label: 'Note Title', key: 'title', type: 'text' }],
            },
          ],
        },
      },
    ]);
    globalThis.api.evaluateHideFunctions = vi.fn((prefs) => ({
      'section:0': prefs.about?.firstName === 'HideAbout',
      'section:1': prefs.notes?.title === 'HideNotes',
    }));

    await mountApp();

    expect(screen.getByRole('tab', { name: 'About' })).toHaveAttribute(
      'aria-selected',
      'true'
    );

    // Hide active section via field change -> falls back to Notes
    fireEvent.change(screen.getByLabelText('First Name'), {
      target: { value: 'HideAbout' },
    });
    expect(
      screen.queryByRole('tab', { name: 'About' })
    ).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Notes' })).toHaveAttribute(
      'aria-selected',
      'true'
    );
    expect(screen.getByLabelText('Note Title')).toBeInTheDocument();

    // Hide Notes and unhide About via onPreferencesUpdated -> falls back to About
    act(() => {
      preferencesUpdatedHandler({
        about: { firstName: 'Ada' },
        notes: { title: 'HideNotes' },
      });
    });
    expect(
      screen.queryByRole('tab', { name: 'Notes' })
    ).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'About' })).toHaveAttribute(
      'aria-selected',
      'true'
    );
    expect(screen.getByLabelText('First Name')).toHaveValue('Ada');
  });

  it('renders safely with zero visible sections and recovers when a section becomes visible via onPreferencesUpdated', async () => {
    // Case 1: Empty sections list
    globalThis.api.getSections.mockReturnValue([]);
    await mountApp();

    expect(screen.queryAllByRole('tab')).toHaveLength(0);
    expect(screen.getByRole('tabpanel')).toBeEmptyDOMElement();

    act(() => {
      appModule.root.unmount();
    });
    appModule = null;

    // Case 2: All sections initially hidden, then one becomes visible
    vi.resetModules();
    globalThis.api.getSections.mockReturnValue([
      {
        id: 'secret',
        label: 'Secret',
        icon: 'lock',
        _hideFunctionId: 'section:0',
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
    globalThis.api.evaluateHideFunctions = vi.fn((prefs) => ({
      'section:0': prefs.secret?.enabled !== true,
    }));

    await mountApp();

    expect(screen.queryAllByRole('tab')).toHaveLength(0);
    expect(screen.getByRole('tabpanel')).toBeEmptyDOMElement();

    act(() => {
      preferencesUpdatedHandler({
        secret: { enabled: true, secretKey: 'xyz' },
      });
    });

    expect(screen.getByRole('tab', { name: 'Secret' })).toHaveAttribute(
      'aria-selected',
      'true'
    );
    expect(screen.getByLabelText('Secret Key')).toHaveValue('xyz');
  });

  it('supports debounce delay of 0 without falling back to the 150ms default', async () => {
    globalThis.api.getConfig.mockReturnValue({ debounce: 0 });

    await mountApp();

    fireEvent.change(screen.getByLabelText('First Name'), {
      target: { value: 'Instant' },
    });
    expect(globalThis.api.setPreferences).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(0);
    });
    expect(globalThis.api.setPreferences).toHaveBeenCalledTimes(1);
    expect(globalThis.api.setPreferences).toHaveBeenCalledWith({
      about: { firstName: 'Instant' },
      notes: {},
    });
  });

  it.each([
    ['missing', {}],
    ['null', { debounce: null }],
    ['negative', { debounce: -50 }],
    ['NaN', { debounce: Number.NaN }],
    ['Infinity', { debounce: Number.POSITIVE_INFINITY }],
    ['non-number', { debounce: '50' }],
  ])('defaults %s debounce to 150ms', async (_label, configOverride) => {
    globalThis.api.getConfig.mockReturnValue(configOverride);

    await mountApp();

    fireEvent.change(screen.getByLabelText('First Name'), {
      target: { value: 'DefaultDelay' },
    });

    act(() => {
      vi.advanceTimersByTime(149);
    });
    expect(globalThis.api.setPreferences).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(globalThis.api.setPreferences).toHaveBeenCalledTimes(1);
  });

  it('skips api.evaluateHideFunctions when no sections, groups, or fields define _hideFunctionId', async () => {
    globalThis.api.evaluateHideFunctions = vi.fn(() => ({}));

    await mountApp();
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

      await mountApp();

      expect(errorSpy).not.toHaveBeenCalled();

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

  it('tracks multiple in-flight saves in FIFO order so earlier echoes preserve pending local edits', async () => {
    await mountApp();

    const nameInput = screen.getByLabelText('First Name');

    // Save 1
    fireEvent.change(nameInput, { target: { value: 'Save 1' } });
    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(globalThis.api.setPreferences).toHaveBeenCalledTimes(1);
    expect(globalThis.api.setPreferences).toHaveBeenLastCalledWith({
      about: { firstName: 'Save 1' },
      notes: {},
    });

    // Save 2 before echo 1 arrives
    fireEvent.change(nameInput, { target: { value: 'Save 2' } });
    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(globalThis.api.setPreferences).toHaveBeenCalledTimes(2);
    expect(globalThis.api.setPreferences).toHaveBeenLastCalledWith({
      about: { firstName: 'Save 2' },
      notes: {},
    });

    // Pending local edit 3 (debounced, not yet sent)
    fireEvent.change(nameInput, { target: { value: 'Edit 3' } });
    expect(nameInput).toHaveValue('Edit 3');

    // Echo 1 arrives: shifts Save 1, preserves Edit 3 and its pending timer
    act(() => {
      preferencesUpdatedHandler({
        about: { firstName: 'Save 1' },
        notes: {},
      });
    });
    expect(nameInput).toHaveValue('Edit 3');

    // Echo 2 arrives: shifts Save 2, still preserves Edit 3 and its pending timer
    act(() => {
      preferencesUpdatedHandler({
        about: { firstName: 'Save 2' },
        notes: {},
      });
    });
    expect(nameInput).toHaveValue('Edit 3');

    // Pending Edit 3 flushes after debounce delay
    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(globalThis.api.setPreferences).toHaveBeenCalledTimes(3);
    expect(globalThis.api.setPreferences).toHaveBeenLastCalledWith({
      about: { firstName: 'Edit 3' },
      notes: {},
    });
  });

  it('skips redundant evaluateHideFunctions IPC when an idle own-save echo arrives', async () => {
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
                  label: 'Extra Info',
                  key: 'extra',
                  type: 'text',
                  _hideFunctionId: 'field:0:0:1',
                },
              ],
            },
          ],
        },
      },
    ]);
    globalThis.api.evaluateHideFunctions = vi.fn((prefs) => ({
      'field:0:0:1': prefs.about?.firstName !== 'Admin',
    }));

    await mountApp();
    expect(globalThis.api.evaluateHideFunctions).toHaveBeenCalledTimes(1);

    fireEvent.change(screen.getByLabelText('First Name'), {
      target: { value: 'Admin' },
    });
    expect(globalThis.api.evaluateHideFunctions).toHaveBeenCalledTimes(2);
    expect(screen.getByLabelText('Extra Info')).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(globalThis.api.setPreferences).toHaveBeenCalledTimes(1);

    // Idle own-save echo arrives with no pending local edits
    act(() => {
      preferencesUpdatedHandler({
        about: { firstName: 'Admin' },
      });
    });

    expect(globalThis.api.evaluateHideFunctions).toHaveBeenCalledTimes(2);
    expect(screen.getByLabelText('First Name')).toHaveValue('Admin');
    expect(screen.getByLabelText('Extra Info')).toBeInTheDocument();
  });

  it('saves preferences normally for a section whose id is "abort"', async () => {
    globalThis.api.getSections.mockReturnValue([
      {
        id: 'abort',
        label: 'Abort',
        icon: 'lock',
        form: {
          groups: [
            {
              label: 'Abort Settings',
              fields: [{ label: 'Reason', key: 'reason', type: 'text' }],
            },
          ],
        },
      },
    ]);
    globalThis.api.getPreferences.mockReturnValue({
      abort: { reason: 'Initial' },
    });

    await mountApp();

    const reasonInput = screen.getByLabelText('Reason');
    expect(reasonInput).toHaveValue('Initial');

    fireEvent.change(reasonInput, { target: { value: 'Updated' } });
    act(() => {
      vi.advanceTimersByTime(100);
    });

    expect(globalThis.api.setPreferences).toHaveBeenCalledTimes(1);
    expect(globalThis.api.setPreferences).toHaveBeenCalledWith({
      abort: { reason: 'Updated' },
    });
  });

  it('evaluates hiddenMap against latest batched preferences when preferencesUpdated and selectSection run in the same batch', async () => {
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
    globalThis.api.evaluateHideFunctions = vi.fn((prefs) => ({
      'section:1': prefs.about?.firstName !== 'Unlock',
    }));

    await mountApp();

    expect(
      screen.queryByRole('tab', { name: 'Secret' })
    ).not.toBeInTheDocument();

    act(() => {
      preferencesUpdatedHandler({
        about: { firstName: 'Unlock' },
        secret: { secretKey: 'open-sesame' },
      });
      selectSectionHandler('secret');
    });

    expect(screen.getByRole('tab', { name: 'Secret' })).toHaveAttribute(
      'aria-selected',
      'true'
    );
    expect(screen.getByLabelText('Secret Key')).toHaveValue('open-sesame');
    expect(globalThis.api.evaluateHideFunctions).toHaveBeenLastCalledWith({
      about: { firstName: 'Unlock' },
      secret: { secretKey: 'open-sesame' },
    });
  });

  it('does not schedule a stale debounced save when onFieldChange and external onPreferencesUpdated are batched together', async () => {
    document.body.innerHTML = '';
    const { App } = await import('../../src/app/index.jsx');
    const appRef = React.createRef();
    const { unmount } = render(<App ref={appRef} />);

    try {
      expect(screen.getByLabelText('First Name')).toHaveValue('Ada');

      act(() => {
        appRef.current.onFieldChange('firstName', 'Stale Local Edit');
        preferencesUpdatedHandler({
          about: { firstName: 'External Winner' },
          notes: {},
        });
      });

      expect(screen.getByLabelText('First Name')).toHaveValue(
        'External Winner'
      );

      act(() => {
        vi.advanceTimersByTime(200);
      });
      expect(globalThis.api.setPreferences).not.toHaveBeenCalled();
    } finally {
      unmount();
    }
  });

  it('reconciles preferences and hiddenMap on mount if preferences changed before subscribing, and applies buffered selectSection against reconciled state', async () => {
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
    globalThis.api.getPreferences
      .mockReturnValueOnce({
        about: { firstName: 'Ada' },
      })
      .mockReturnValue({
        about: { firstName: 'Unlocked' },
        secret: { secretKey: 'from-race' },
      });
    globalThis.api.evaluateHideFunctions = vi.fn((prefs) => ({
      'section:1': prefs.about?.firstName !== 'Unlocked',
    }));
    globalThis.api.onSelectSection.mockImplementation((handler) => {
      selectSectionHandler = handler;
      handler('secret');
      return unsubscribeSelectSectionSpy;
    });

    await mountApp();

    expect(globalThis.api.getPreferences).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('tab', { name: 'Secret' })).toHaveAttribute(
      'aria-selected',
      'true'
    );
    expect(screen.getByLabelText('Secret Key')).toHaveValue('from-race');

    fireEvent.click(screen.getByRole('tab', { name: 'About' }));
    expect(screen.getByLabelText('First Name')).toHaveValue('Unlocked');
  });

  it('normalizes malformed getPreferences() and onPreferencesUpdated() payloads without throwing', async () => {
    globalThis.api.getPreferences.mockReturnValue({ about: 'corrupt' });

    await mountApp();

    expect(screen.getByLabelText('First Name')).toHaveValue('');

    act(() => {
      preferencesUpdatedHandler({ about: { firstName: 'Ada' } });
    });
    expect(screen.getByLabelText('First Name')).toHaveValue('Ada');

    for (const payload of [
      null,
      undefined,
      { about: null },
      { about: 'corrupt' },
    ]) {
      expect(() => {
        act(() => {
          preferencesUpdatedHandler(payload);
        });
      }).not.toThrow();
      expect(screen.getByLabelText('First Name')).toHaveValue('');
    }

    fireEvent.change(screen.getByLabelText('First Name'), {
      target: { value: 'Recovered' },
    });
    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(globalThis.api.setPreferences).toHaveBeenCalledWith({
      about: { firstName: 'Recovered' },
      notes: {},
    });

    act(() => {
      appModule.root.unmount();
    });
    appModule = null;

    vi.resetModules();
    globalThis.api.getPreferences.mockReturnValue(null);
    await mountApp();

    expect(screen.getByLabelText('First Name')).toHaveValue('');
  });

  it('ignores preferencesUpdated and selectSection callbacks invoked after unmount', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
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
                ],
              },
            ],
          },
        },
        {
          id: 'secret',
          label: 'Secret',
          icon: 'lock',
          _hideFunctionId: 'section:1',
          form: { groups: [] },
        },
      ]);
      globalThis.api.evaluateHideFunctions = vi.fn(() => ({
        'section:1': false,
      }));

      await mountApp();

      const capturedPreferencesUpdated = preferencesUpdatedHandler;
      const capturedSelectSection = selectSectionHandler;
      const evalCallsBeforeUnmount =
        globalThis.api.evaluateHideFunctions.mock.calls.length;

      act(() => {
        appModule.root.unmount();
      });
      appModule = null;

      act(() => {
        capturedPreferencesUpdated({
          about: { firstName: 'After Unmount' },
        });
        capturedSelectSection('secret');
      });

      expect(globalThis.api.evaluateHideFunctions).toHaveBeenCalledTimes(
        evalCallsBeforeUnmount
      );
      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
    }
  });

  it('does not poison in-flight save echo matching when api.setPreferences throws synchronously', async () => {
    globalThis.api.setPreferences.mockImplementationOnce(() => {
      throw new Error('IPC failed');
    });

    await mountApp();

    const nameInput = screen.getByLabelText('First Name');

    // Save 1 fails synchronously in api.setPreferences
    fireEvent.change(nameInput, { target: { value: 'Failed Save' } });
    expect(() => {
      act(() => {
        vi.advanceTimersByTime(100);
      });
    }).toThrow('IPC failed');

    // Save 2 succeeds
    fireEvent.change(nameInput, { target: { value: 'Save 2' } });
    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(globalThis.api.setPreferences).toHaveBeenCalledTimes(2);
    expect(globalThis.api.setPreferences).toHaveBeenLastCalledWith({
      about: { firstName: 'Save 2' },
      notes: {},
    });

    // Pending local edit 3 before echo of Save 2 arrives
    fireEvent.change(nameInput, { target: { value: 'Edit 3' } });
    expect(nameInput).toHaveValue('Edit 3');

    // Echo of Save 2 matches FIFO head cleanly (not poisoned by Failed Save)
    act(() => {
      preferencesUpdatedHandler({
        about: { firstName: 'Save 2' },
        notes: {},
      });
    });

    // Newer local edit and its pending save remain intact
    expect(nameInput).toHaveValue('Edit 3');

    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(globalThis.api.setPreferences).toHaveBeenCalledTimes(3);
    expect(globalThis.api.setPreferences).toHaveBeenLastCalledWith({
      about: { firstName: 'Edit 3' },
      notes: {},
    });
  });

  it('saves normally without queuing stale in-flight entries when api.onPreferencesUpdated is unavailable', async () => {
    delete globalThis.api.onPreferencesUpdated;
    document.body.innerHTML = '';

    const { App } = await import('../../src/app/index.jsx');
    const appRef = React.createRef();
    const { unmount } = render(<App ref={appRef} />);

    try {
      const nameInput = screen.getByLabelText('First Name');

      fireEvent.change(nameInput, { target: { value: 'Grace' } });
      act(() => {
        vi.advanceTimersByTime(100);
      });

      expect(globalThis.api.setPreferences).toHaveBeenCalledTimes(1);
      expect(globalThis.api.setPreferences).toHaveBeenCalledWith({
        about: { firstName: 'Grace' },
        notes: {},
      });
      expect(appRef.current._inFlightSaves).toHaveLength(0);

      fireEvent.change(nameInput, { target: { value: 'Grace Hopper' } });
      act(() => {
        vi.advanceTimersByTime(100);
      });

      expect(globalThis.api.setPreferences).toHaveBeenCalledTimes(2);
      expect(globalThis.api.setPreferences).toHaveBeenLastCalledWith({
        about: { firstName: 'Grace Hopper' },
        notes: {},
      });
      expect(appRef.current._inFlightSaves).toHaveLength(0);
    } finally {
      unmount();
    }
  });

  it('normalizes and updates a section with id "__proto__" without mutating prototypes', async () => {
    globalThis.api.getSections.mockReturnValue([
      {
        id: '__proto__',
        label: 'Proto',
        icon: 'lock',
        form: {
          groups: [
            {
              label: 'Proto Group',
              fields: [{ label: 'Proto Value', key: 'value', type: 'text' }],
            },
          ],
        },
      },
    ]);
    globalThis.api.getPreferences.mockReturnValue({});
    document.body.innerHTML = '';

    const { App } = await import('../../src/app/index.jsx');
    const appRef = React.createRef();
    const { unmount } = render(<App ref={appRef} />);

    try {
      const hasOwn = Object.prototype.hasOwnProperty;
      const initialPrefs = appRef.current.state.preferences;
      expect(Object.getPrototypeOf(initialPrefs)).toBe(Object.prototype);
      expect(hasOwn.call(initialPrefs, '__proto__')).toBe(true);
      expect(initialPrefs['__proto__']).toEqual({});

      const protoInput = screen.getByLabelText('Proto Value');
      expect(protoInput).toHaveValue('');

      fireEvent.change(protoInput, { target: { value: 'safe' } });
      act(() => {
        vi.advanceTimersByTime(100);
      });

      expect(globalThis.api.setPreferences).toHaveBeenCalledTimes(1);
      const savedPrefs = globalThis.api.setPreferences.mock.calls[0][0];
      expect(Object.getPrototypeOf(savedPrefs)).toBe(Object.prototype);
      expect(hasOwn.call(savedPrefs, '__proto__')).toBe(true);
      expect(savedPrefs['__proto__']).toEqual({ value: 'safe' });
      expect(Object.prototype.value).toBeUndefined();
    } finally {
      unmount();
    }
  });

  it('writes to the originating section when a section switch and onFieldChange are batched together', async () => {
    document.body.innerHTML = '';
    const { App } = await import('../../src/app/index.jsx');
    const appRef = React.createRef();
    const { unmount } = render(<App ref={appRef} />);

    try {
      expect(screen.getByRole('tab', { name: 'About' })).toHaveAttribute(
        'aria-selected',
        'true'
      );

      act(() => {
        appRef.current.onSelectSection('notes');
        appRef.current.onFieldChange('firstName', 'Grace', 'about');
      });

      expect(screen.getByRole('tab', { name: 'Notes' })).toHaveAttribute(
        'aria-selected',
        'true'
      );
      expect(screen.getByLabelText('Note Title')).toHaveValue('');

      act(() => {
        vi.advanceTimersByTime(100);
      });

      expect(globalThis.api.setPreferences).toHaveBeenCalledTimes(1);
      expect(globalThis.api.setPreferences).toHaveBeenCalledWith({
        about: { firstName: 'Grace' },
        notes: {},
      });

      act(() => {
        appRef.current.onFieldChange('ignored', 'value', 'nonexistent');
      });
      act(() => {
        vi.advanceTimersByTime(100);
      });
      expect(globalThis.api.setPreferences).toHaveBeenCalledTimes(1);

      fireEvent.click(screen.getByRole('tab', { name: 'About' }));
      expect(screen.getByLabelText('First Name')).toHaveValue('Grace');
    } finally {
      unmount();
    }
  });
});
