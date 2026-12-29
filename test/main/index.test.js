import fs from 'fs';
import os from 'os';
import path from 'path';
import { createRequire } from 'module';
import { JSDOM } from 'jsdom';
import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
  afterEach,
  afterAll,
} from 'vitest';
import {
  createElectronMock,
  installElectronMock,
} from '../helpers/electronMock.js';

const require = createRequire(import.meta.url);
const electronMock = createElectronMock();
installElectronMock(electronMock);

const ElectronPreferences = require('../../index.js');

describe('ElectronPreferences (main process)', () => {
  const tempDirs = [];
  const createdInstances = [];
  let tempDir;
  let dataStore;

  beforeEach(() => {
    electronMock.reset();
    tempDir = fs.mkdtempSync(
      path.join(os.tmpdir(), 'electron-preferences-test-')
    );
    tempDirs.push(tempDir);
    dataStore = path.join(tempDir, 'preferences.json');
  });

  afterEach(async () => {
    await Promise.all(
      createdInstances.splice(0).map((instance) => instance._writeQueue)
    );
    electronMock.reset();
    vi.restoreAllMocks();
  });

  afterAll(() => {
    for (const dir of tempDirs) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  function createPrefs(overrides = {}) {
    const instance = new ElectronPreferences({
      config: {
        dataStore,
        ...(overrides.config || {}),
      },
      defaults: {
        about: {
          firstName: 'Ada',
          lastName: 'Lovelace',
        },
        theme: {
          mode: 'system',
        },
      },
      sections: [
        {
          id: 'about',
          label: 'About',
          icon: 'single-01',
          form: {
            groups: [
              {
                label: 'General',
                fields: [
                  {
                    label: 'First Name',
                    key: 'firstName',
                    type: 'text',
                  },
                ],
              },
            ],
          },
        },
        {
          id: 'theme',
          label: 'Theme',
          icon: 'brightness-6',
          hideFunction: (prefs) => !prefs.about?.firstName,
          form: {
            groups: [],
          },
        },
      ],
      ...overrides,
      ...(overrides.config
        ? { config: { dataStore, ...overrides.config } }
        : {}),
    });
    createdInstances.push(instance);

    return instance;
  }

  describe('constructor and initialization', () => {
    it('throws when dataStore is missing', () => {
      expect(() => new ElectronPreferences({})).toThrow(
        "The 'dataStore' option is required."
      );
    });

    it('supports legacy top-level dataStore and css options with deprecation warnings', () => {
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

      const prefs = new ElectronPreferences({
        dataStore,
        css: 'custom.css',
      });
      createdInstances.push(prefs);

      expect(prefs.dataStore).toBe(dataStore);
      expect(prefs.config.css).toBe('custom.css');
      expect(warnSpy).toHaveBeenCalledTimes(2);
    });

    it('assigns deterministic group IDs and defaults missing form.groups', () => {
      const prefs = createPrefs({
        sections: [
          {
            id: 's0',
            label: 'Section 0',
            form: {
              groups: [
                { label: 'G0', fields: [] },
                { label: 'G1', fields: [] },
              ],
            },
          },
          {
            id: 's1',
            label: 'Section 1',
          },
        ],
      });

      expect(prefs.options.sections[0].form.groups[0].id).toBe('group00');
      expect(prefs.options.sections[0].form.groups[1].id).toBe('group01');
      expect(prefs.options.sections[1].form.groups).toEqual([]);
    });

    it('initializes from defaults and writes JSON to dataStore when file does not exist', async () => {
      const prefs = createPrefs();

      expect(prefs.preferences).toEqual({
        about: { firstName: 'Ada', lastName: 'Lovelace' },
        theme: { mode: 'system' },
      });

      await vi.waitFor(() => {
        expect(fs.existsSync(dataStore)).toBe(true);
        const saved = JSON.parse(fs.readFileSync(dataStore, 'utf8'));
        expect(saved).toEqual(prefs.preferences);
      });
    });

    it('merges missing default keys into existing saved preferences without overwriting user values', () => {
      fs.writeFileSync(
        dataStore,
        JSON.stringify({
          about: { firstName: 'Grace' },
        })
      );

      const prefs = createPrefs();

      expect(prefs.preferences).toEqual({
        about: { firstName: 'Grace', lastName: 'Lovelace' },
        theme: { mode: 'system' },
      });
    });

    it('loads existing preferences file with a UTF-8 BOM', () => {
      fs.writeFileSync(
        dataStore,
        `\uFEFF${JSON.stringify({
          about: { firstName: 'Grace' },
        })}`,
        'utf8'
      );

      const prefs = createPrefs();

      expect(prefs.preferences).toEqual({
        about: { firstName: 'Grace', lastName: 'Lovelace' },
        theme: { mode: 'system' },
      });
    });

    it('falls back to defaults and logs an error when dataStore contains invalid JSON', () => {
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      fs.writeFileSync(dataStore, '{ invalid json');

      const prefs = createPrefs();

      expect(errorSpy).toHaveBeenCalled();
      expect(prefs.preferences).toEqual({
        about: { firstName: 'Ada', lastName: 'Lovelace' },
        theme: { mode: 'system' },
      });
    });

    it('invokes onLoad before save and afterLoad after registering IPC handlers', () => {
      const callOrder = [];
      const onLoad = vi.fn((loaded) => {
        callOrder.push('onLoad');

        return { ...loaded, injected: true };
      });
      const afterLoad = vi.fn((instance) => {
        callOrder.push('afterLoad');
        expect(instance.preferences.injected).toBe(true);
        expect(electronMock.ipcMain.listenerCount('getPreferences')).toBe(1);
      });

      const prefs = createPrefs({ onLoad, afterLoad });

      expect(onLoad).toHaveBeenCalledTimes(1);
      expect(afterLoad).toHaveBeenCalledWith(prefs);
      expect(callOrder).toEqual(['onLoad', 'afterLoad']);
    });
  });

  describe('value, resetToDefaults, broadcast, and decrypt', () => {
    it('reads nested values as deep clones and updates single or batched keys', async () => {
      const wc = { send: vi.fn() };
      electronMock.webContents.setAllWebContents([wc]);

      const prefs = createPrefs();

      const about = prefs.value('about');
      about.firstName = 'Mutated';
      expect(prefs.value('about.firstName')).toBe('Ada');

      prefs.value('about.firstName', 'Katherine');
      expect(prefs.value('about.firstName')).toBe('Katherine');
      expect(wc.send).toHaveBeenCalledWith(
        'preferencesUpdated',
        prefs.preferences
      );

      prefs.value([
        { key: 'about.lastName', value: 'Johnson' },
        { key: 'theme.mode', value: 'dark' },
      ]);
      expect(prefs.value('about.lastName')).toBe('Johnson');
      expect(prefs.value('theme.mode')).toBe('dark');

      await vi.waitFor(() => {
        const saved = JSON.parse(fs.readFileSync(dataStore, 'utf8'));
        expect(saved.about.lastName).toBe('Johnson');
        expect(saved.theme.mode).toBe('dark');
      });
    });

    it('returns a deep clone of all preferences when value() is called with no arguments or undefined key, and preserves falsy writes (GH #226)', async () => {
      const wc = { send: vi.fn() };
      electronMock.webContents.setAllWebContents([wc]);

      const prefs = createPrefs();
      const saveSpy = vi.spyOn(prefs, 'save');

      const clones = [
        prefs.value(),
        prefs.value(undefined),
        prefs.value(undefined, 'ignored'),
      ];
      for (const all of clones) {
        expect(all).toEqual(prefs.preferences);
        expect(all).not.toBe(prefs.preferences);
        all.about.firstName = 'Mutated';
        expect(prefs.preferences.about.firstName).toBe('Ada');
      }

      expect(prefs.value('about.firstName', undefined)).toBe('Ada');
      expect(wc.send).not.toHaveBeenCalled();
      expect(saveSpy).not.toHaveBeenCalled();

      prefs.value('flags.enabled', false);
      prefs.value('flags.count', 0);
      prefs.value('flags.empty', '');
      prefs.value('flags.nullable', null);

      expect(prefs.value('flags.enabled')).toBe(false);
      expect(prefs.value('flags.count')).toBe(0);
      expect(prefs.value('flags.empty')).toBe('');
      expect(prefs.value('flags.nullable')).toBeNull();
      expect(wc.send).toHaveBeenCalledTimes(4);

      await vi.waitFor(() => {
        const saved = JSON.parse(fs.readFileSync(dataStore, 'utf8'));
        expect(saved.flags).toEqual({
          enabled: false,
          count: 0,
          empty: '',
          nullable: null,
        });
      });
    });

    it('returns a Promise from save() that persists formatted JSON atomically (GH #216)', async () => {
      const prefs = createPrefs();
      prefs.preferences.about.firstName = 'Margaret';

      const result = prefs.save();

      expect(result).toBeInstanceOf(Promise);
      await result;

      const raw = fs.readFileSync(dataStore, 'utf8');
      expect(raw).toBe(`${JSON.stringify(prefs.preferences, null, 4)}\n`);
      expect(fs.readdirSync(tempDir)).toEqual(['preferences.json']);
    });

    it('creates missing parent directories when saving to a nested dataStore path', async () => {
      const nestedDataStore = path.join(
        tempDir,
        'nested',
        'dir',
        'preferences.json'
      );
      const prefs = createPrefs({
        config: {
          dataStore: nestedDataStore,
        },
      });

      await prefs.save();

      expect(fs.existsSync(nestedDataStore)).toBe(true);
      expect(JSON.parse(fs.readFileSync(nestedDataStore, 'utf8'))).toEqual(
        prefs.preferences
      );
    });

    it('serializes rapid concurrent save() calls so the final state wins without leftover temp files', async () => {
      const prefs = createPrefs();
      await prefs._writeQueue;

      const realOpen = fs.promises.open.bind(fs.promises);
      let first = true;
      vi.spyOn(fs.promises, 'open').mockImplementation(async (...args) => {
        if (first) {
          first = false;
          await new Promise((resolve) => {
            setTimeout(resolve, 30);
          });
        }

        return realOpen(...args);
      });

      prefs.preferences = {
        ...prefs.preferences,
        about: { ...prefs.preferences.about, firstName: 'First' },
      };
      const p1 = prefs.save();

      prefs.preferences = {
        ...prefs.preferences,
        about: { ...prefs.preferences.about, firstName: 'Second' },
      };
      const p2 = prefs.save();

      await Promise.all([p1, p2]);

      const saved = JSON.parse(fs.readFileSync(dataStore, 'utf8'));
      expect(saved.about.firstName).toBe('Second');
      expect(fs.readdirSync(tempDir)).toEqual(['preferences.json']);
    });

    it('preserves symlinks by writing to the resolved real target path', async () => {
      const realTarget = path.join(tempDir, 'real-preferences.json');
      const symlinkPath = path.join(tempDir, 'linked-preferences.json');
      fs.writeFileSync(
        realTarget,
        JSON.stringify({
          about: { firstName: 'Initial' },
        })
      );
      fs.symlinkSync(realTarget, symlinkPath);

      const prefs = createPrefs({
        config: {
          dataStore: symlinkPath,
        },
      });
      await prefs._writeQueue;

      prefs.preferences = {
        ...prefs.preferences,
        about: { ...prefs.preferences.about, firstName: 'UpdatedViaSymlink' },
      };
      await prefs.save();

      expect(fs.lstatSync(symlinkPath).isSymbolicLink()).toBe(true);
      expect(
        JSON.parse(fs.readFileSync(realTarget, 'utf8')).about.firstName
      ).toBe('UpdatedViaSymlink');
    });

    it.skipIf(process.platform === 'win32')(
      'preserves existing file permissions and fsyncs before rename',
      async () => {
        fs.writeFileSync(
          dataStore,
          JSON.stringify({
            about: { firstName: 'Locked' },
          }),
          { mode: 0o600 }
        );
        fs.chmodSync(dataStore, 0o600);

        const prefs = createPrefs();
        await prefs._writeQueue;

        const realOpen = fs.promises.open.bind(fs.promises);
        let syncSpy;
        vi.spyOn(fs.promises, 'open').mockImplementation(async (...args) => {
          const handle = await realOpen(...args);
          syncSpy = vi.spyOn(handle, 'sync');

          return handle;
        });

        prefs.preferences = {
          ...prefs.preferences,
          about: { ...prefs.preferences.about, firstName: 'StillLocked' },
        };
        await prefs.save();

        expect(syncSpy).toHaveBeenCalledTimes(1);
        expect(fs.statSync(dataStore).mode % 0o1000).toBe(0o600);
      }
    );

    it('retries transient EPERM/EBUSY rename failures on win32', async () => {
      const prefs = createPrefs();
      await prefs._writeQueue;

      vi.spyOn(process, 'platform', 'get').mockReturnValue('win32');
      const realRename = fs.promises.rename.bind(fs.promises);
      let attempts = 0;
      const renameSpy = vi
        .spyOn(fs.promises, 'rename')
        .mockImplementation(async (...args) => {
          attempts++;
          if (attempts === 1) {
            const error = new Error('busy');
            error.code = 'EBUSY';
            throw error;
          }

          if (attempts === 2) {
            const error = new Error('perm');
            error.code = 'EPERM';
            throw error;
          }

          return realRename(...args);
        });

      prefs.preferences = {
        ...prefs.preferences,
        about: { ...prefs.preferences.about, firstName: 'Retried' },
      };
      await prefs.save();

      expect(renameSpy).toHaveBeenCalledTimes(3);
      expect(
        JSON.parse(fs.readFileSync(dataStore, 'utf8')).about.firstName
      ).toBe('Retried');
    });

    it('rejects save() on serialization or write failure and recovers for subsequent saves', async () => {
      const prefs = createPrefs();
      await prefs.save();

      const originalPreferences = prefs.preferences;
      prefs.preferences = undefined;
      await expect(prefs.save()).rejects.toThrow(TypeError);

      // Queue recovers for subsequent valid saves
      prefs.preferences = {
        ...originalPreferences,
        about: { ...originalPreferences.about, firstName: 'Recovered' },
      };
      await prefs.save();

      const saved = JSON.parse(fs.readFileSync(dataStore, 'utf8'));
      expect(saved.about.firstName).toBe('Recovered');

      // Write failure when target path is a directory cleans up temp files
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const dirTarget = path.join(tempDir, 'blocked-target');
      fs.mkdirSync(dirTarget);
      const failingPrefs = createPrefs({
        config: {
          dataStore: dirTarget,
        },
      });

      await expect(failingPrefs.save()).rejects.toThrow();
      expect(
        fs.readdirSync(tempDir).filter((name) => name.endsWith('.tmp'))
      ).toEqual([]);
      errorSpy.mockRestore();
    });

    it('restores defaults, saves, and broadcasts via resetToDefaults()', async () => {
      const wc = { send: vi.fn() };
      electronMock.webContents.setAllWebContents([wc]);

      const prefs = createPrefs();
      prefs.value('about.firstName', 'Changed');
      await vi.waitFor(() => {
        const saved = JSON.parse(fs.readFileSync(dataStore, 'utf8'));
        expect(saved.about.firstName).toBe('Changed');
      });
      wc.send.mockClear();

      prefs.resetToDefaults();

      expect(prefs.preferences).toEqual(prefs.defaults);
      expect(wc.send).toHaveBeenCalledWith(
        'preferencesUpdated',
        prefs.defaults
      );

      await vi.waitFor(() => {
        const saved = JSON.parse(fs.readFileSync(dataStore, 'utf8'));
        expect(saved).toEqual(prefs.defaults);
      });
    });

    it('decrypts base64-encoded secrets via safeStorage and throws when unavailable', () => {
      const prefs = createPrefs();
      const encrypted = Buffer.from('encrypted:top-secret', 'utf8').toString(
        'base64'
      );

      expect(prefs.decrypt(encrypted)).toBe('top-secret');

      electronMock.safeStorage.isEncryptionAvailable.mockReturnValue(false);
      expect(() => prefs.decrypt(encrypted)).toThrow('safeStorage');
    });
  });

  describe('IPC handlers', () => {
    it('serves config, defaults, preferences, and plain structured sections over sync IPC without functions', () => {
      const prefs = createPrefs();

      expect(electronMock.ipcMain.emitSync('getConfig')).toEqual(prefs.config);
      expect(electronMock.ipcMain.emitSync('getDefaults')).toEqual(
        prefs.defaults
      );
      expect(electronMock.ipcMain.emitSync('getPreferences')).toEqual(
        prefs.preferences
      );

      const sections = electronMock.ipcMain.emitSync('getSections');
      expect(() => structuredClone(sections)).not.toThrow();
      expect(Array.isArray(sections)).toBe(true);
      expect(sections).toHaveLength(2);
      expect(sections[0].id).toBe('about');
      expect(sections[0]._hideFunctionId).toBeUndefined();
      expect(sections[1].id).toBe('theme');
      expect(sections[1].hideFunction).toBeUndefined();
      expect(sections[1]._hideFunctionId).toBe('section:1');
      // Original options.sections retains its hideFunction in main process
      expect(typeof prefs.options.sections[1].hideFunction).toBe('function');
    });

    it('strips non-cloneable functions/symbols and forged _hideFunctionId while leaving options.sections unmutated', () => {
      const helperFn = () => 'helper';
      const customSymbol = Symbol('meta');
      const disabledSectionHideFn = vi.fn(() => {
        throw new Error('disabled section hideFunction must not run');
      });
      const disabledFieldHideFn = vi.fn(() => {
        throw new Error('disabled field hideFunction must not run');
      });

      const prefs = createPrefs({
        sections: [
          {
            id: 'general',
            label: 'General',
            _hideFunctionId: 'section:99',
            hideFunction: 'not-a-function',
            extraHelper: helperFn,
            extraSymbol: customSymbol,
            form: {
              formHelper: helperFn,
              groups: [
                {
                  label: 'Group',
                  _hideFunctionId: 'group:99:0',
                  groupHelper: helperFn,
                  fields: [
                    {
                      label: 'Name',
                      key: 'name',
                      type: 'text',
                      _hideFunctionId: 'field:99:0:0',
                      fieldHelper: helperFn,
                      nested: {
                        callback: helperFn,
                        sym: customSymbol,
                        keep: 'ok',
                      },
                    },
                  ],
                },
              ],
            },
          },
          {
            id: 'disabled',
            label: 'Disabled',
            enabled: false,
            hideFunction: disabledSectionHideFn,
            form: {
              groups: [
                {
                  label: 'Disabled Group',
                  fields: [
                    {
                      label: 'Disabled Field',
                      key: 'df',
                      type: 'text',
                      hideFunction: disabledFieldHideFn,
                    },
                  ],
                },
              ],
            },
          },
        ],
      });

      const sections = electronMock.ipcMain.emitSync('getSections');
      expect(() => structuredClone(sections)).not.toThrow();
      expect(sections[0]._hideFunctionId).toBeUndefined();
      expect(sections[0].hideFunction).toBeUndefined();
      expect(sections[0].extraHelper).toBeUndefined();
      expect(sections[0].extraSymbol).toBeUndefined();
      expect(sections[0].form.formHelper).toBeUndefined();
      expect(sections[0].form.groups[0]._hideFunctionId).toBeUndefined();
      expect(sections[0].form.groups[0].groupHelper).toBeUndefined();
      expect(
        sections[0].form.groups[0].fields[0]._hideFunctionId
      ).toBeUndefined();
      expect(sections[0].form.groups[0].fields[0].fieldHelper).toBeUndefined();
      expect(sections[0].form.groups[0].fields[0].nested).toEqual({
        keep: 'ok',
      });
      // Disabled section does not receive _hideFunctionId and callbacks are not registered
      expect(sections[1]._hideFunctionId).toBeUndefined();
      expect(
        sections[1].form.groups[0].fields[0]._hideFunctionId
      ).toBeUndefined();

      // Original options.sections stays intact
      expect(prefs.options.sections[0].extraHelper).toBe(helperFn);
      expect(
        prefs.options.sections[0].form.groups[0].fields[0].nested.callback
      ).toBe(helperFn);

      const hiddenMap = electronMock.ipcMain.emitSync('evaluateHideFunctions');
      expect(hiddenMap).toEqual({});
      expect(disabledSectionHideFn).not.toHaveBeenCalled();
      expect(disabledFieldHideFn).not.toHaveBeenCalled();
    });

    it('evaluates section, group, and field hideFunctions in main process with parent-group skipping, closures, and safe error handling', async () => {
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      let featureFlagEnabled = false;
      const secretFieldFn = vi.fn((p) => p.about?.firstName !== 'Ada');
      const brokenFieldFn = vi.fn(() => {
        throw new Error('broken hideFunction');
      });

      const prefs = createPrefs({
        sections: [
          {
            id: 'general',
            label: 'General',
            hideFunction: () => !featureFlagEnabled,
            form: {
              groups: [
                {
                  label: 'Conditional Group',
                  hideFunction: (p) => {
                    // Attempted mutation should not affect other hideFunctions or stored preferences
                    p.about.firstName = 'Mutated';
                    return p.general?.hideGroup === true;
                  },
                  fields: [
                    {
                      label: 'Secret Option',
                      key: 'secretOption',
                      type: 'text',
                      hideFunction: secretFieldFn,
                    },
                    {
                      label: 'Broken Field',
                      key: 'broken',
                      type: 'text',
                      hideFunction: brokenFieldFn,
                    },
                    {
                      label: 'Null Throw Field',
                      key: 'nullThrow',
                      type: 'text',
                      hideFunction: () => {
                        throw null;
                      },
                    },
                    {
                      label: 'Async Field',
                      key: 'asyncField',
                      type: 'text',
                      hideFunction: () =>
                        Promise.reject(new Error('async boom')),
                    },
                  ],
                },
              ],
            },
          },
        ],
      });

      const sections = electronMock.ipcMain.emitSync('getSections');
      expect(sections[0]._hideFunctionId).toBe('section:0');
      expect(sections[0].form.groups[0]._hideFunctionId).toBe('group:0:0');
      expect(sections[0].form.groups[0].fields[0]._hideFunctionId).toBe(
        'field:0:0:0'
      );
      expect(sections[0].form.groups[0].fields[1]._hideFunctionId).toBe(
        'field:0:0:1'
      );
      expect(sections[0].form.groups[0].fields[0].hideFunction).toBeUndefined();

      // When parent group is hidden, child field hideFunctions are skipped
      const firstEval = electronMock.ipcMain.emitSync('evaluateHideFunctions', {
        about: { firstName: 'Ada' },
        general: { hideGroup: true },
      });
      expect(firstEval).toEqual({
        'section:0': true,
        'group:0:0': true,
        'field:0:0:0': false,
        'field:0:0:1': false,
        'field:0:0:2': false,
        'field:0:0:3': false,
      });
      expect(prefs.value('about.firstName')).toBe('Ada');
      expect(secretFieldFn).not.toHaveBeenCalled();
      expect(brokenFieldFn).not.toHaveBeenCalled();
      expect(errorSpy).not.toHaveBeenCalled();

      // Closure variable change and visible group evaluate child fields safely
      featureFlagEnabled = true;
      errorSpy.mockClear();
      const secondEval = electronMock.ipcMain.emitSync(
        'evaluateHideFunctions',
        {
          about: { firstName: 'Grace' },
          general: { hideGroup: false },
        }
      );
      expect(secondEval).toEqual({
        'section:0': false,
        'group:0:0': false,
        'field:0:0:0': true,
        'field:0:0:1': false,
        'field:0:0:2': false,
        'field:0:0:3': false,
      });
      expect(secretFieldFn).toHaveBeenCalledTimes(1);
      expect(brokenFieldFn).toHaveBeenCalledTimes(1);

      // Flush microtask queue so the rejected async hideFunction is caught safely
      await new Promise((resolve) => {
        setTimeout(resolve, 0);
      });
      expect(errorSpy).toHaveBeenCalled();
      // Raw preferences payload is not dumped into main-process error logs
      for (const call of errorSpy.mock.calls) {
        expect(call.join(' ')).not.toContain('Grace');
      }

      // Omitting or passing non-plain-object prefs falls back to current stored preferences
      const fallbackEval = electronMock.ipcMain.emitSync(
        'evaluateHideFunctions'
      );
      expect(fallbackEval['field:0:0:0']).toBe(false);

      const arrayFallbackEval = electronMock.ipcMain.emitSync(
        'evaluateHideFunctions',
        ['not', 'plain']
      );
      expect(arrayFallbackEval['field:0:0:0']).toBe(false);
    });

    it('handles setPreferences by saving, broadcasting, emitting frozen save payload, and returning null', () => {
      const wc = { send: vi.fn() };
      electronMock.webContents.setAllWebContents([wc]);

      const prefs = createPrefs();
      const saveHandler = vi.fn();
      prefs.on('save', saveHandler);

      const updated = {
        about: { firstName: 'Alan', lastName: 'Turing' },
        theme: { mode: 'dark' },
      };
      const event = electronMock.ipcMain.emitAsync('setPreferences', updated);

      expect(event.returnValue).toBeNull();
      expect(prefs.preferences).toEqual(updated);
      expect(wc.send).toHaveBeenCalledWith('preferencesUpdated', updated);
      expect(saveHandler).toHaveBeenCalledTimes(1);
      const emitted = saveHandler.mock.calls[0][0];
      expect(emitted).toEqual(updated);
      expect(Object.isFrozen(emitted)).toBe(true);
    });

    it('forwards sendButtonClick, showOpenDialog, encrypt, and decrypt IPC', () => {
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const prefs = createPrefs();
      const clickHandler = vi.fn();
      prefs.on('click', clickHandler);

      electronMock.ipcMain.emitAsync('sendButtonClick', 'do-action');
      expect(clickHandler).toHaveBeenCalledWith('do-action');

      electronMock.dialog.showOpenDialogSync.mockReturnValue(['/tmp/file.txt']);
      expect(
        electronMock.ipcMain.emitSync('showOpenDialog', {
          properties: ['openFile'],
        })
      ).toEqual(['/tmp/file.txt']);

      const encrypted = electronMock.ipcMain.emitSync('encrypt', 'my-password');
      expect(electronMock.ipcMain.emitSync('decrypt', encrypted)).toBe(
        'my-password'
      );

      electronMock.safeStorage.isEncryptionAvailable.mockReturnValue(false);
      expect(electronMock.ipcMain.emitSync('encrypt', 'my-password')).toBe('');
      expect(electronMock.ipcMain.emitSync('decrypt', encrypted)).toBe('');
      expect(warnSpy).toHaveBeenCalledTimes(2);
    });

    it('handles resetToDefaults IPC without warning and deprecates restoreDefaults by delegating to resetToDefaults() (GH #223)', async () => {
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const wc = { send: vi.fn() };
      electronMock.webContents.setAllWebContents([wc]);

      const prefs = createPrefs();
      const resetSpy = vi.spyOn(prefs, 'resetToDefaults');

      prefs.value('about.firstName', 'Modified');
      await vi.waitFor(() => {
        const saved = JSON.parse(fs.readFileSync(dataStore, 'utf8'));
        expect(saved.about.firstName).toBe('Modified');
      });
      wc.send.mockClear();

      electronMock.ipcMain.emitAsync('resetToDefaults');

      expect(resetSpy).toHaveBeenCalledTimes(1);
      expect(warnSpy).not.toHaveBeenCalled();
      expect(prefs.preferences).toEqual(prefs.defaults);
      expect(wc.send).toHaveBeenCalledWith(
        'preferencesUpdated',
        prefs.defaults
      );
      await vi.waitFor(() => {
        const saved = JSON.parse(fs.readFileSync(dataStore, 'utf8'));
        expect(saved).toEqual(prefs.defaults);
      });

      resetSpy.mockClear();
      prefs.value('about.firstName', 'ModifiedAgain');
      await vi.waitFor(() => {
        const saved = JSON.parse(fs.readFileSync(dataStore, 'utf8'));
        expect(saved.about.firstName).toBe('ModifiedAgain');
      });
      wc.send.mockClear();

      electronMock.ipcMain.emitAsync('restoreDefaults');

      expect(warnSpy).toHaveBeenCalledTimes(1);
      expect(warnSpy).toHaveBeenCalledWith(
        "DEPRECATED: 'restoreDefaults' IPC channel has been deprecated and will be removed in a future version. Use 'resetToDefaults' instead."
      );
      expect(resetSpy).toHaveBeenCalledTimes(1);
      expect(prefs.preferences).toEqual(prefs.defaults);
      expect(wc.send).toHaveBeenCalledWith(
        'preferencesUpdated',
        prefs.defaults
      );
      await vi.waitFor(() => {
        const saved = JSON.parse(fs.readFileSync(dataStore, 'utf8'));
        expect(saved).toEqual(prefs.defaults);
      });
    });

    it('handles showPreferences and closePreferences IPC channels', () => {
      const prefs = createPrefs();

      electronMock.ipcMain.emitAsync('showPreferences', 'about');
      expect(electronMock.BrowserWindow).toHaveBeenCalledTimes(1);
      expect(prefs.prefsWindow).not.toBeNull();

      electronMock.ipcMain.emitAsync('closePreferences');
      expect(prefs.prefsWindow).toBeNull();
    });
  });

  describe('BrowserWindow management', () => {
    it('computes BrowserWindow options with overrides while enforcing security-critical webPreferences', () => {
      const insecureWebPreferences = {
        contextIsolation: false,
        nodeIntegration: true,
        nodeIntegrationInWorker: true,
        nodeIntegrationInSubFrames: true,
        sandbox: false,
        webviewTag: true,
        webSecurity: false,
        allowRunningInsecureContent: true,
        experimentalFeatures: true,
        plugins: true,
        enableRemoteModule: true,
        navigateOnDragDrop: true,
        enableBlinkFeatures: 'ExecCommandInJavaScript',
        additionalArguments: ['--custom-flag'],
        commandLineSwitches: ['--no-sandbox'],
        preload: '/tmp/custom-preload.js',
      };

      const prefs = createPrefs({
        webPreferences: insecureWebPreferences,
        browserWindowOverrides: {
          title: 'Custom Title',
          width: 1000,
          webPreferences: {
            ...insecureWebPreferences,
            spellcheck: false,
          },
        },
      });

      const opts = prefs.getBrowserWindowOptions();
      expect(opts.title).toBe('Custom Title');
      expect(opts.width).toBe(1000);
      expect(opts.webPreferences.spellcheck).toBe(false);

      const expectedLocked = {
        contextIsolation: true,
        nodeIntegration: false,
        nodeIntegrationInWorker: false,
        nodeIntegrationInSubFrames: false,
        sandbox: true,
        webviewTag: false,
        webSecurity: true,
        allowRunningInsecureContent: false,
        experimentalFeatures: false,
        plugins: false,
        enableRemoteModule: false,
        navigateOnDragDrop: false,
        preload: path.resolve(__dirname, '../../preload.js'),
      };

      expect(opts.webPreferences).toMatchObject(expectedLocked);
      expect(opts.webPreferences).not.toHaveProperty('enableBlinkFeatures');
      expect(opts.webPreferences).not.toHaveProperty('additionalArguments');
      expect(opts.webPreferences).not.toHaveProperty('commandLineSwitches');

      // Direct options.webPreferences without browserWindowOverrides also cannot weaken protections
      const directPrefs = createPrefs({
        webPreferences: insecureWebPreferences,
      });
      const directOpts = directPrefs.getBrowserWindowOptions();
      expect(directOpts.webPreferences).toMatchObject(expectedLocked);
      expect(directOpts.webPreferences).not.toHaveProperty(
        'enableBlinkFeatures'
      );
      expect(directOpts.webPreferences).not.toHaveProperty(
        'additionalArguments'
      );
      expect(directOpts.webPreferences).not.toHaveProperty(
        'commandLineSwitches'
      );
    });

    const devToolsCases = [
      {
        name: 'default when debug is omitted',
        overrides: {},
        expected: { devTools: false },
      },
      {
        name: 'debug: false with browserWindowOverrides devTools: true',
        overrides: {
          debug: false,
          browserWindowOverrides: { webPreferences: { devTools: true } },
        },
        expected: { devTools: true },
      },
      {
        name: 'debug: false with options.webPreferences devTools: true',
        overrides: {
          debug: false,
          webPreferences: { devTools: true },
        },
        expected: { devTools: true },
      },
      {
        name: 'debug: false with browserWindowOverrides omitting devTools',
        overrides: {
          debug: false,
          browserWindowOverrides: { webPreferences: { spellcheck: false } },
        },
        expected: { devTools: false, spellcheck: false },
      },
      {
        name: 'debug omitted with browserWindowOverrides omitting devTools',
        overrides: {
          browserWindowOverrides: { webPreferences: { spellcheck: false } },
        },
        expected: { devTools: false, spellcheck: false },
      },
      {
        name: 'debug: true forces devTools: true over devTools: false',
        overrides: {
          debug: true,
          browserWindowOverrides: { webPreferences: { devTools: false } },
        },
        expected: { devTools: true },
      },
      {
        name: 'debug: false with webPreferences and title-only override',
        overrides: {
          debug: false,
          webPreferences: { devTools: true },
          browserWindowOverrides: { title: 'Custom' },
        },
        expectedTitle: 'Custom',
        expected: { devTools: true },
      },
      {
        name: 'debug: false merges webPreferences and overrides',
        overrides: {
          debug: false,
          webPreferences: { devTools: true },
          browserWindowOverrides: { webPreferences: { spellcheck: false } },
        },
        expected: { devTools: true, spellcheck: false },
      },
      {
        name: 'debug: false lets overrides disable options devTools',
        overrides: {
          debug: false,
          webPreferences: { devTools: true },
          browserWindowOverrides: { webPreferences: { devTools: false } },
        },
        expected: { devTools: false },
      },
      {
        name: 'debug: false ignores undefined devTools in overrides',
        overrides: {
          debug: false,
          browserWindowOverrides: { webPreferences: { devTools: undefined } },
        },
        expected: { devTools: false },
      },
      {
        name: 'debug: false keeps options devTools over undefined override',
        overrides: {
          debug: false,
          webPreferences: { devTools: true },
          browserWindowOverrides: { webPreferences: { devTools: undefined } },
        },
        expected: { devTools: true },
      },
      {
        name: 'debug: false keeps devTools over undefined webPreferences',
        overrides: {
          debug: false,
          webPreferences: { devTools: true },
          browserWindowOverrides: { webPreferences: undefined },
        },
        expected: { devTools: true },
      },
      {
        name: 'truthy non-boolean debug: 1 forces devTools: true',
        overrides: {
          debug: 1,
          browserWindowOverrides: { webPreferences: { devTools: false } },
        },
        expected: { devTools: true },
      },
      {
        name: 'falsy non-boolean debug: 0 defaults to false',
        overrides: { debug: 0 },
        expected: { devTools: false },
      },
      {
        name: 'falsy non-boolean debug: 0 respects devTools: true override',
        overrides: {
          debug: 0,
          browserWindowOverrides: { webPreferences: { devTools: true } },
        },
        expected: { devTools: true },
      },
    ];

    it.each(devToolsCases)('merges webPreferences: $name (GH #227)', (c) => {
      const prefs = createPrefs(c.overrides);
      const opts = prefs.getBrowserWindowOptions();

      expect(opts.webPreferences).toMatchObject(c.expected);
      if (c.expectedTitle) {
        expect(opts.title).toBe(c.expectedTitle);
      }
    });

    it('ignores __proto__ keys in webPreferences so prototype properties cannot bypass security stripping (GH #227)', () => {
      const payload = JSON.parse(
        '{"__proto__":{"enableBlinkFeatures":"ExecCommandInJavaScript","additionalArguments":["--no-sandbox"],"commandLineSwitches":["--disable-web-security"]}}'
      );
      const prefs = createPrefs({
        browserWindowOverrides: {
          webPreferences: payload,
        },
      });
      const { webPreferences } = prefs.getBrowserWindowOptions();

      expect(Object.getPrototypeOf(webPreferences)).toBe(Object.prototype);
      expect(webPreferences.enableBlinkFeatures).toBeUndefined();
      expect(webPreferences.additionalArguments).toBeUndefined();
      expect(webPreferences.commandLineSwitches).toBeUndefined();
      expect(webPreferences.devTools).toBe(false);
    });

    const badWebPrefs = [
      { name: 'Buffer', value: Buffer.from('abc') },
      { name: 'Array', value: ['not', 'plain'] },
    ];

    it.each(badWebPrefs)('ignores $name webPreferences (GH #227)', (c) => {
      const prefs = createPrefs({
        browserWindowOverrides: {
          webPreferences: c.value,
        },
      });
      const { webPreferences } = prefs.getBrowserWindowOptions();

      expect(webPreferences.devTools).toBe(false);
      expect(webPreferences.contextIsolation).toBe(true);
      expect(webPreferences).not.toHaveProperty('0');
    });

    it('creates window, applies menu, shows on ready-to-show, loads custom CSS via insertCSS and selects section via IPC, focuses on repeat show, and closes', async () => {
      const customCssPath = path.join(tempDir, 'custom.css');
      fs.writeFileSync(customCssPath, 'body { color: red; }');
      electronMock.app.getAppPath.mockReturnValue(tempDir);

      const prefs = createPrefs({
        config: {
          dataStore,
          css: 'custom.css',
        },
      });

      const win = prefs.show('theme');
      expect(electronMock.BrowserWindow).toHaveBeenCalledTimes(1);
      expect(win.removeMenu).toHaveBeenCalledTimes(1);
      expect(win.loadURL).toHaveBeenCalledWith(
        expect.stringContaining('build/index.html')
      );

      win.emit('ready-to-show');
      expect(win.show).toHaveBeenCalledTimes(1);

      win.webContents.emit('dom-ready');
      await vi.waitFor(() => {
        expect(win.webContents.insertCSS).toHaveBeenCalledTimes(1);
      });
      expect(win.webContents.insertCSS).toHaveBeenCalledWith(
        'body { color: red; }'
      );
      expect(win.webContents.send).toHaveBeenCalledWith(
        'selectSection',
        'theme'
      );
      expect(win.webContents.executeJavaScript).not.toHaveBeenCalled();

      // Calling show() again focuses existing window and switches tab via IPC
      const sameWin = prefs.show('about');
      expect(sameWin).toBe(win);
      expect(win.focus).toHaveBeenCalledTimes(1);
      expect(win.webContents.send).toHaveBeenLastCalledWith(
        'selectSection',
        'about'
      );
      expect(win.webContents.executeJavaScript).not.toHaveBeenCalled();

      // Calling close() closes and clears prefsWindow; calling again is a safe no-op
      prefs.close();
      expect(win.close).toHaveBeenCalledTimes(1);
      expect(prefs.prefsWindow).toBeNull();
      expect(() => prefs.close()).not.toThrow();
    });

    it('delivers the latest section when show(section) is called again before dom-ready', async () => {
      const prefs = createPrefs();

      const win = prefs.show('theme');
      prefs.show('about');
      expect(win.webContents.send).not.toHaveBeenCalled();

      win.webContents.emit('dom-ready');
      expect(win.webContents.send).toHaveBeenCalledTimes(1);
      expect(win.webContents.send).toHaveBeenCalledWith(
        'selectSection',
        'about'
      );
      expect(win.webContents.executeJavaScript).not.toHaveBeenCalled();
    });

    it('sends special-character section IDs over IPC without calling executeJavaScript', () => {
      const maliciousId = 'about").click(); globalThis.__pwned = true; //';
      const prefs = createPrefs({
        sections: [
          {
            id: maliciousId,
            label: 'Special',
            icon: 'single-01',
            form: { groups: [] },
          },
        ],
      });

      const win = prefs.show(maliciousId);
      win.webContents.emit('dom-ready');

      expect(win.webContents.send).toHaveBeenCalledWith(
        'selectSection',
        maliciousId
      );
      expect(win.webContents.executeJavaScript).not.toHaveBeenCalled();

      prefs.show(maliciousId);
      expect(win.webContents.send).toHaveBeenCalledTimes(2);
      expect(win.webContents.executeJavaScript).not.toHaveBeenCalled();
    });

    it('rejects config.css paths that escape appPath via traversal, absolute paths, symlinks, or directories', async () => {
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const appDir = path.join(tempDir, 'app');
      const outsideDir = path.join(tempDir, 'outside');
      const subDir = path.join(appDir, 'styles');
      fs.mkdirSync(subDir, { recursive: true });
      fs.mkdirSync(outsideDir, { recursive: true });

      const outsideCss = path.join(outsideDir, 'secret.css');
      fs.writeFileSync(outsideCss, 'body { background: black; }');

      const symlinkCss = path.join(appDir, 'linked.css');
      fs.symlinkSync(outsideCss, symlinkCss);

      electronMock.app.getAppPath.mockReturnValue(appDir);

      const invalidCssPaths = [
        '../outside/secret.css',
        outsideCss,
        'linked.css',
        'styles',
        'missing.css',
      ];

      for (const css of invalidCssPaths) {
        errorSpy.mockClear();
        const prefs = createPrefs({
          config: {
            dataStore,
            css,
          },
        });

        const win = prefs.show();
        win.webContents.emit('dom-ready');

        await vi.waitFor(() => {
          expect(errorSpy).toHaveBeenCalledTimes(1);
        });
        expect(win.webContents.insertCSS).not.toHaveBeenCalled();
        expect(win.webContents.executeJavaScript).not.toHaveBeenCalled();
        prefs.close();
      }

      // Valid filename starting with '..' inside appDir is still permitted
      const doubleDotCss = path.join(appDir, '..custom.css');
      fs.writeFileSync(doubleDotCss, '.ok { color: green; }');
      errorSpy.mockClear();

      const validPrefs = createPrefs({
        config: {
          dataStore,
          css: '..custom.css',
        },
      });
      const validWin = validPrefs.show();
      validWin.webContents.emit('dom-ready');

      await vi.waitFor(() => {
        expect(validWin.webContents.insertCSS).toHaveBeenCalledWith(
          '.ok { color: green; }'
        );
      });
      expect(errorSpy).not.toHaveBeenCalled();
      validPrefs.close();
    });

    it('skips insertCSS if the window closes before custom CSS finishes loading', async () => {
      const customCssPath = path.join(tempDir, 'slow.css');
      fs.writeFileSync(customCssPath, 'body { color: blue; }');
      electronMock.app.getAppPath.mockReturnValue(tempDir);

      let releaseRead;
      const realReadFile = fs.promises.readFile.bind(fs.promises);
      vi.spyOn(fs.promises, 'readFile').mockImplementation(async (...args) => {
        await new Promise((resolve) => {
          releaseRead = resolve;
        });

        return realReadFile(...args);
      });

      const prefs = createPrefs({
        config: {
          dataStore,
          css: 'slow.css',
        },
      });

      const win = prefs.show();
      win.webContents.emit('dom-ready');

      await vi.waitFor(() => {
        expect(releaseRead).toBeTypeOf('function');
      });

      prefs.close();
      releaseRead();
      await new Promise((resolve) => {
        setTimeout(resolve, 10);
      });

      expect(win.webContents.insertCSS).not.toHaveBeenCalled();
    });

    it('handles reloads without dropping selectSection or injecting duplicate CSS', async () => {
      const customCssPath = path.join(tempDir, 'reload.css');
      fs.writeFileSync(customCssPath, 'body { color: purple; }');
      electronMock.app.getAppPath.mockReturnValue(tempDir);

      const pendingReads = [];
      const realReadFile = fs.promises.readFile.bind(fs.promises);
      vi.spyOn(fs.promises, 'readFile').mockImplementation(async (...args) => {
        await new Promise((resolve) => {
          pendingReads.push(resolve);
        });

        return realReadFile(...args);
      });

      const prefs = createPrefs({
        config: {
          dataStore,
          css: 'reload.css',
        },
      });

      const win = prefs.show('about');
      win.webContents.emit('dom-ready');
      await vi.waitFor(() => {
        expect(pendingReads).toHaveLength(1);
      });

      // Reload resets loaded state and invalidates in-flight CSS read
      win.webContents.emit('did-start-loading');
      prefs.show('theme');
      expect(win.webContents.send).toHaveBeenCalledTimes(1);

      win.webContents.emit('dom-ready');
      expect(win.webContents.send).toHaveBeenCalledTimes(2);
      expect(win.webContents.send).toHaveBeenLastCalledWith(
        'selectSection',
        'theme'
      );

      await vi.waitFor(() => {
        expect(pendingReads).toHaveLength(2);
      });

      // Resolve stale read first, then current read: only the current generation injects CSS
      pendingReads[0]();
      pendingReads[1]();
      await vi.waitFor(() => {
        expect(win.webContents.insertCSS).toHaveBeenCalledTimes(1);
      });
      prefs.close();
    });

    it('rejects oversized custom CSS files and skips destroyed webContents safely', async () => {
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const hugeCssPath = path.join(tempDir, 'huge.css');
      fs.writeFileSync(hugeCssPath, 'body {}');
      electronMock.app.getAppPath.mockReturnValue(tempDir);

      const realStat = fs.promises.stat.bind(fs.promises);
      vi.spyOn(fs.promises, 'stat').mockImplementation(async (target) => {
        const s = await realStat(target);
        return Object.assign(Object.create(Object.getPrototypeOf(s)), s, {
          size: 6 * 1024 * 1024,
        });
      });

      const prefs = createPrefs({
        config: {
          dataStore,
          css: 'huge.css',
        },
      });
      const win = prefs.show();
      win.webContents.emit('dom-ready');

      await vi.waitFor(() => {
        expect(errorSpy).toHaveBeenCalledWith(
          expect.stringContaining('exceeds maximum allowed size')
        );
      });
      expect(win.webContents.insertCSS).not.toHaveBeenCalled();

      // Destroyed webContents is skipped without throwing
      win.webContents.isDestroyed.mockReturnValue(true);
      win.webContents.emit('dom-ready');
      expect(win.webContents.send).not.toHaveBeenCalled();
      prefs.close();
    });

    it('sets custom menuBar when provided and warns on unknown or disabled section IDs', () => {
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const fakeMenu = { items: [] };
      const prefs = createPrefs({
        menuBar: fakeMenu,
        sections: [
          {
            id: 'about',
            label: 'About',
            form: { groups: [] },
          },
          {
            id: 'disabled-sec',
            label: 'Disabled',
            enabled: false,
            form: { groups: [] },
          },
        ],
      });

      const win = prefs.show('nonexistent-section');
      expect(win.setMenu).toHaveBeenCalledWith(fakeMenu);
      expect(win.removeMenu).not.toHaveBeenCalled();
      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining('nonexistent-section')
      );

      warnSpy.mockClear();
      prefs.show('disabled-sec');
      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining('disabled-sec')
      );
      win.webContents.emit('dom-ready');
      expect(win.webContents.send).not.toHaveBeenCalled();
      prefs.close();
    });

    it('blocks in-window navigation, subframe navigation, redirects, webviews, and popups while opening http/https links externally', async () => {
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const prefs = createPrefs();
      const win = prefs.show();

      const loadUrlOrder = win.loadURL.mock.invocationCallOrder[0];
      expect(win.webContents.setWindowOpenHandler).toHaveBeenCalledTimes(1);
      expect(
        win.webContents.setWindowOpenHandler.mock.invocationCallOrder[0]
      ).toBeLessThan(loadUrlOrder);

      for (const guardedEvent of [
        'will-navigate',
        'will-frame-navigate',
        'will-redirect',
        'will-attach-webview',
      ]) {
        const callIndex = win.webContents.on.mock.calls.findIndex(
          ([eventName]) => eventName === guardedEvent
        );
        expect(callIndex).toBeGreaterThanOrEqual(0);
        expect(
          win.webContents.on.mock.invocationCallOrder[callIndex]
        ).toBeLessThan(loadUrlOrder);
      }

      // Electron 22+ will-navigate event shape (event.url without deprecated 2nd arg)
      const httpsEvent = {
        preventDefault: vi.fn(),
        url: '  HTTPS://EXAMPLE.COM/docs?page=1  ',
      };
      win.webContents.emit('will-navigate', httpsEvent);
      expect(httpsEvent.preventDefault).toHaveBeenCalledTimes(1);
      expect(electronMock.shell.openExternal).toHaveBeenCalledTimes(1);
      expect(electronMock.shell.openExternal).toHaveBeenCalledWith(
        'https://example.com/docs?page=1'
      );

      // Legacy will-navigate shape with positional url argument
      const httpEvent = { preventDefault: vi.fn() };
      win.webContents.emit('will-navigate', httpEvent, 'http://example.org');
      expect(httpEvent.preventDefault).toHaveBeenCalledTimes(1);
      expect(electronMock.shell.openExternal).toHaveBeenLastCalledWith(
        'http://example.org/'
      );

      electronMock.shell.openExternal.mockClear();
      const disallowedUrls = [
        'file:///etc/passwd',
        'javascript:alert(1)',
        'data:text/html,<script>alert(1)</script>',
        'mailto:user@example.com',
        'smb://evil.example/share',
        'about:blank',
        '',
        '   ',
        'not a valid url',
        null,
        undefined,
      ];

      for (const blockedUrl of disallowedUrls) {
        const navEvent = { preventDefault: vi.fn(), url: blockedUrl };
        win.webContents.emit('will-navigate', navEvent, blockedUrl);
        expect(navEvent.preventDefault).toHaveBeenCalledTimes(1);

        const openResult = win.webContents.invokeWindowOpenHandler({
          url: blockedUrl,
        });
        expect(openResult).toEqual({ action: 'deny' });
      }
      expect(electronMock.shell.openExternal).not.toHaveBeenCalled();

      // Missing details object in setWindowOpenHandler still denies cleanly
      expect(win.webContents.invokeWindowOpenHandler(undefined)).toEqual({
        action: 'deny',
      });
      expect(electronMock.shell.openExternal).not.toHaveBeenCalled();

      // setWindowOpenHandler denies popup and delegates http:/https: externally
      const popupResult = win.webContents.invokeWindowOpenHandler({
        url: 'https://electronjs.org/docs',
      });
      expect(popupResult).toEqual({ action: 'deny' });
      expect(electronMock.shell.openExternal).toHaveBeenCalledTimes(1);
      expect(electronMock.shell.openExternal).toHaveBeenCalledWith(
        'https://electronjs.org/docs'
      );

      // will-frame-navigate blocks subframe navigations without calling openExternal,
      // and leaves main-frame navigations to will-navigate
      electronMock.shell.openExternal.mockClear();
      const subframeEvent = {
        preventDefault: vi.fn(),
        isMainFrame: false,
        url: 'https://example.com/iframe',
      };
      win.webContents.emit('will-frame-navigate', subframeEvent);
      expect(subframeEvent.preventDefault).toHaveBeenCalledTimes(1);
      expect(electronMock.shell.openExternal).not.toHaveBeenCalled();

      const mainFrameEvent = {
        preventDefault: vi.fn(),
        isMainFrame: true,
        url: 'https://example.com/main',
      };
      win.webContents.emit('will-frame-navigate', mainFrameEvent);
      expect(mainFrameEvent.preventDefault).not.toHaveBeenCalled();
      expect(electronMock.shell.openExternal).not.toHaveBeenCalled();

      // will-redirect and will-attach-webview are prevented without opening externally
      const redirectEvent = { preventDefault: vi.fn() };
      win.webContents.emit(
        'will-redirect',
        redirectEvent,
        'https://example.com/redirect'
      );
      expect(redirectEvent.preventDefault).toHaveBeenCalledTimes(1);
      expect(electronMock.shell.openExternal).not.toHaveBeenCalled();

      const webviewEvent = { preventDefault: vi.fn() };
      win.webContents.emit(
        'will-attach-webview',
        webviewEvent,
        {},
        { src: 'https://example.com' }
      );
      expect(webviewEvent.preventDefault).toHaveBeenCalledTimes(1);
      expect(electronMock.shell.openExternal).not.toHaveBeenCalled();

      // Async rejection and sync throw from shell.openExternal are caught without leaking credentials, path, or query
      electronMock.shell.openExternal.mockRejectedValueOnce(
        new Error('no browser')
      );
      win.webContents.invokeWindowOpenHandler({
        url: 'https://user:secret@example.com/private?token=abc123',
      });
      await vi.waitFor(() => {
        expect(errorSpy).toHaveBeenCalledTimes(1);
      });
      expect(errorSpy.mock.calls[0][0]).toContain('https://example.com');
      expect(errorSpy.mock.calls[0][0]).toContain('no browser');
      expect(errorSpy.mock.calls[0][0]).not.toContain('secret');
      expect(errorSpy.mock.calls[0][0]).not.toContain('/private');
      expect(errorSpy.mock.calls[0][0]).not.toContain('abc123');

      errorSpy.mockClear();
      electronMock.shell.openExternal.mockImplementationOnce(() => {
        throw new Error('sync open failure');
      });
      win.webContents.invokeWindowOpenHandler({
        url: 'https://example.net/path?key=hidden',
      });
      expect(errorSpy).toHaveBeenCalledTimes(1);
      expect(errorSpy.mock.calls[0][0]).toContain('https://example.net');
      expect(errorSpy.mock.calls[0][0]).toContain('sync open failure');
      expect(errorSpy.mock.calls[0][0]).not.toContain('/path');
      expect(errorSpy.mock.calls[0][0]).not.toContain('hidden');

      prefs.close();
    });

    it('declares a strict Content-Security-Policy meta tag in assets/index.html and non-eval webpack devtool', () => {
      const htmlPath = path.resolve(__dirname, '../../assets/index.html');
      const html = fs.readFileSync(htmlPath, 'utf8');
      const dom = new JSDOM(html);
      const cspMetas = dom.window.document.querySelectorAll(
        'meta[http-equiv="Content-Security-Policy" i]'
      );

      expect(cspMetas).toHaveLength(1);
      expect(dom.window.document.head.contains(cspMetas[0])).toBe(true);
      const csp = cspMetas[0].getAttribute('content') || '';
      const directives = {};
      for (const part of csp
        .split(';')
        .map((segment) => segment.trim())
        .filter(Boolean)) {
        const [rawName, ...values] = part.split(/\s+/);
        const name = rawName.toLowerCase();
        expect(Object.prototype.hasOwnProperty.call(directives, name)).toBe(
          false
        );
        directives[name] = values.join(' ');
      }

      expect(directives).toEqual({
        'default-src': "'none'",
        'script-src': "'self'",
        'style-src': "'self' 'unsafe-inline'",
        'img-src': "'self' data: https:",
        'font-src': "'self' data:",
        'worker-src': "'none'",
        'object-src': "'none'",
        'base-uri': "'none'",
        'form-action': "'none'",
      });

      const webpackConfigFactory = require('../../webpack.config.js');
      const defaultConfig = webpackConfigFactory();
      const nullArgvConfig = webpackConfigFactory({}, null);
      const prodConfig = webpackConfigFactory({}, { mode: 'production' });
      const devConfig = webpackConfigFactory({}, { mode: 'development' });

      expect(defaultConfig.mode).toBe('production');
      expect(defaultConfig.devtool).toBe(false);
      expect(nullArgvConfig.mode).toBe('production');
      expect(nullArgvConfig.devtool).toBe(false);
      expect(prodConfig.mode).toBe('production');
      expect(prodConfig.devtool).toBe(false);
      expect(devConfig.mode).toBe('development');
      expect(devConfig.devtool).toBe('cheap-module-source-map');
      expect(String(devConfig.devtool)).not.toContain('eval');
    });
  });
});
