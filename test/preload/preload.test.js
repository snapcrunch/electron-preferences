import { createRequire } from 'module';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  createElectronMock,
  installElectronMock,
} from '../helpers/electronMock.js';

const require = createRequire(import.meta.url);
const electronMock = createElectronMock();
installElectronMock(electronMock);

const preloadPath = require.resolve('../../preload.js');

describe('preload bridge (preload.js)', () => {
  let api;

  beforeEach(() => {
    electronMock.reset();
    delete require.cache[preloadPath];
    require(preloadPath);
    api = electronMock.exposedApis.api;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('exposes the expected window.api surface via contextBridge', () => {
    expect(electronMock.contextBridge.exposeInMainWorld).toHaveBeenCalledWith(
      'api',
      expect.any(Object)
    );
    expect(Object.keys(api).sort()).toEqual([
      'encrypt',
      'evaluateHideFunctions',
      'getConfig',
      'getDefaults',
      'getPreferences',
      'getSections',
      'onPreferencesUpdated',
      'onSelectSection',
      'sendButtonClick',
      'setPreferences',
      'showOpenDialog',
    ]);
  });

  it('returns plain sections from getSections() without calling eval and forwards evaluateHideFunctions()', () => {
    const evalSpy = vi.spyOn(globalThis, 'eval');
    const plainSections = [
      {
        id: 'advanced',
        label: 'Advanced',
        _hideFunctionId: 'section:0',
      },
    ];
    electronMock.ipcRenderer.sendSync
      .mockReturnValueOnce(plainSections)
      .mockReturnValueOnce({ 'section:0': true });

    const sections = api.getSections();
    expect(electronMock.ipcRenderer.sendSync).toHaveBeenNthCalledWith(
      1,
      'getSections'
    );
    expect(sections).toEqual(plainSections);
    expect(evalSpy).not.toHaveBeenCalled();

    const hiddenMap = api.evaluateHideFunctions({ hideAdvanced: true });
    expect(electronMock.ipcRenderer.sendSync).toHaveBeenNthCalledWith(
      2,
      'evaluateHideFunctions',
      { hideAdvanced: true }
    );
    expect(hiddenMap).toEqual({ 'section:0': true });
  });

  it('forwards sync and async IPC methods to the expected channels', () => {
    electronMock.ipcRenderer.sendSync
      .mockReturnValueOnce({ about: { name: 'Ada' } })
      .mockReturnValueOnce({ about: { name: '' } })
      .mockReturnValueOnce({ debounce: 150 })
      .mockReturnValueOnce(['/tmp/doc.txt'])
      .mockReturnValueOnce('ZW5jcnlwdGVk');

    expect(api.getPreferences()).toEqual({ about: { name: 'Ada' } });
    expect(api.getDefaults()).toEqual({ about: { name: '' } });
    expect(api.getConfig()).toEqual({ debounce: 150 });
    expect(api.showOpenDialog({ properties: ['openFile'] })).toEqual([
      '/tmp/doc.txt',
    ]);
    expect(api.encrypt('secret')).toBe('ZW5jcnlwdGVk');

    api.setPreferences({ about: { name: 'Grace' } });
    api.sendButtonClick('reset-btn');

    expect(electronMock.ipcRenderer.sendSync).toHaveBeenNthCalledWith(
      1,
      'getPreferences'
    );
    expect(electronMock.ipcRenderer.sendSync).toHaveBeenNthCalledWith(
      2,
      'getDefaults'
    );
    expect(electronMock.ipcRenderer.sendSync).toHaveBeenNthCalledWith(
      3,
      'getConfig'
    );
    expect(electronMock.ipcRenderer.sendSync).toHaveBeenNthCalledWith(
      4,
      'showOpenDialog',
      { properties: ['openFile'] }
    );
    expect(electronMock.ipcRenderer.sendSync).toHaveBeenNthCalledWith(
      5,
      'encrypt',
      'secret'
    );
    expect(electronMock.ipcRenderer.send).toHaveBeenCalledWith(
      'setPreferences',
      { about: { name: 'Grace' } }
    );
    expect(electronMock.ipcRenderer.send).toHaveBeenCalledWith(
      'sendButtonClick',
      'reset-btn'
    );
  });

  it('supports multiple onPreferencesUpdated subscribers, returns an idempotent unsubscribe callback, and safely ignores events when none are registered', () => {
    expect(() => {
      electronMock.ipcRenderer.emitFromMain('preferencesUpdated', { a: 1 });
    }).not.toThrow();

    const firstHandler = vi.fn();
    const secondHandler = vi.fn();
    const unsubscribeFirst = api.onPreferencesUpdated(firstHandler);
    const unsubscribeSecond = api.onPreferencesUpdated(secondHandler);

    electronMock.ipcRenderer.emitFromMain('preferencesUpdated', { a: 2 });
    expect(firstHandler).toHaveBeenCalledTimes(1);
    expect(firstHandler).toHaveBeenCalledWith({ a: 2 });
    expect(secondHandler).toHaveBeenCalledTimes(1);
    expect(secondHandler).toHaveBeenCalledWith({ a: 2 });

    // Unsubscribing first handler is idempotent and leaves second intact
    unsubscribeFirst();
    unsubscribeFirst();
    electronMock.ipcRenderer.emitFromMain('preferencesUpdated', { a: 3 });
    expect(firstHandler).toHaveBeenCalledTimes(1);
    expect(secondHandler).toHaveBeenCalledTimes(2);
    expect(secondHandler).toHaveBeenLastCalledWith({ a: 3 });

    unsubscribeSecond();
    electronMock.ipcRenderer.emitFromMain('preferencesUpdated', { a: 4 });
    expect(secondHandler).toHaveBeenCalledTimes(2);
  });

  it('ignores non-function inputs to onPreferencesUpdated without disturbing existing subscribers', () => {
    const handler = vi.fn();
    const unsubscribe = api.onPreferencesUpdated(handler);

    const noopNull = api.onPreferencesUpdated(null);
    const noopUndefined = api.onPreferencesUpdated(undefined);
    const noopString = api.onPreferencesUpdated('not-a-function');

    expect(() => {
      noopNull();
      noopUndefined();
      noopString();
    }).not.toThrow();

    electronMock.ipcRenderer.emitFromMain('preferencesUpdated', { ok: true });
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith({ ok: true });

    unsubscribe();
  });

  it('iterates a snapshot of onPreferencesUpdated subscribers when a callback unsubscribes', () => {
    let unsubscribeSecond;
    const secondHandler = vi.fn();
    let unsubscribeFirst;
    const firstHandler = vi.fn(() => {
      unsubscribeFirst();
      unsubscribeSecond();
    });

    unsubscribeFirst = api.onPreferencesUpdated(firstHandler);
    unsubscribeSecond = api.onPreferencesUpdated(secondHandler);

    electronMock.ipcRenderer.emitFromMain('preferencesUpdated', { step: 1 });
    expect(firstHandler).toHaveBeenCalledTimes(1);
    expect(secondHandler).toHaveBeenCalledTimes(1);

    electronMock.ipcRenderer.emitFromMain('preferencesUpdated', { step: 2 });
    expect(firstHandler).toHaveBeenCalledTimes(1);
    expect(secondHandler).toHaveBeenCalledTimes(1);
  });

  it('isolates errors thrown by an onPreferencesUpdated subscriber so other subscribers still run', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const boom = new Error('subscriber failure');
    const throwingHandler = vi.fn(() => {
      throw boom;
    });
    const healthyHandler = vi.fn();

    const unsubscribeThrowing = api.onPreferencesUpdated(throwingHandler);
    const unsubscribeHealthy = api.onPreferencesUpdated(healthyHandler);

    expect(() => {
      electronMock.ipcRenderer.emitFromMain('preferencesUpdated', { v: 1 });
    }).not.toThrow();

    expect(throwingHandler).toHaveBeenCalledTimes(1);
    expect(healthyHandler).toHaveBeenCalledTimes(1);
    expect(healthyHandler).toHaveBeenCalledWith({ v: 1 });
    expect(errorSpy).toHaveBeenCalledWith(
      'Error in onPreferencesUpdated handler:',
      boom
    );

    unsubscribeThrowing();
    unsubscribeHealthy();
  });

  it('buffers selectSection events arriving before onSelectSection registration and supports unsubscribing', () => {
    electronMock.ipcRenderer.emitFromMain('selectSection', 'notes');

    const handler = vi.fn();
    const unsubscribe = api.onSelectSection(handler);

    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith('notes');

    electronMock.ipcRenderer.emitFromMain('selectSection', 'about');
    expect(handler).toHaveBeenCalledTimes(2);
    expect(handler).toHaveBeenLastCalledWith('about');

    unsubscribe();
    electronMock.ipcRenderer.emitFromMain('selectSection', 'theme');
    expect(handler).toHaveBeenCalledTimes(2);

    // Buffered event while unsubscribed flushes to the next subscriber
    const nextHandler = vi.fn();
    const unsubscribeNext = api.onSelectSection(nextHandler);
    expect(nextHandler).toHaveBeenCalledTimes(1);
    expect(nextHandler).toHaveBeenCalledWith('theme');

    // Non-function input does not clobber the active subscriber
    const noopUnsubscribe = api.onSelectSection(null);
    expect(() => noopUnsubscribe()).not.toThrow();
    electronMock.ipcRenderer.emitFromMain('selectSection', 'notes');
    expect(nextHandler).toHaveBeenCalledTimes(2);
    expect(nextHandler).toHaveBeenLastCalledWith('notes');

    // Stale unsubscribe from an earlier handler does not remove the newer subscriber
    unsubscribe();
    electronMock.ipcRenderer.emitFromMain('selectSection', 'about');
    expect(nextHandler).toHaveBeenCalledTimes(3);

    unsubscribeNext();
  });
});
