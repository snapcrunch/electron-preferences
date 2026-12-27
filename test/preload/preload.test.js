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

  it('invokes registered onPreferencesUpdated handler and safely ignores events when none is registered', () => {
    expect(() => {
      electronMock.ipcRenderer.emitFromMain('preferencesUpdated', { a: 1 });
    }).not.toThrow();

    const handler = vi.fn();
    api.onPreferencesUpdated(handler);
    electronMock.ipcRenderer.emitFromMain('preferencesUpdated', { a: 2 });

    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith({ a: 2 });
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
