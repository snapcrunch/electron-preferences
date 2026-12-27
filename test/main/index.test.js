import fs from 'fs';
import os from 'os';
import path from 'path';
import { createRequire } from 'module';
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

    it.fails(
      'returns a deep clone of all preferences when value() is called with no arguments (GH #226)',
      () => {
        const prefs = createPrefs();
        const all = prefs.value();

        expect(all).toEqual(prefs.preferences);
      }
    );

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
    it('serves config, defaults, preferences, and serialized sections over sync IPC', () => {
      const prefs = createPrefs();

      expect(electronMock.ipcMain.emitSync('getConfig')).toEqual(prefs.config);
      expect(electronMock.ipcMain.emitSync('getDefaults')).toEqual(
        prefs.defaults
      );
      expect(electronMock.ipcMain.emitSync('getPreferences')).toEqual(
        prefs.preferences
      );

      const serializedSections = electronMock.ipcMain.emitSync('getSections');
      expect(typeof serializedSections).toBe('string');
      expect(serializedSections).toContain('hideFunction');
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

    it('forwards sendButtonClick, showOpenDialog, restoreDefaults, resetToDefaults, encrypt, and decrypt IPC', () => {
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

      prefs.value('about.firstName', 'Modified');
      electronMock.ipcMain.emitAsync('restoreDefaults');
      expect(prefs.value('about.firstName')).toBe('Ada');

      prefs.value('about.firstName', 'ModifiedAgain');
      electronMock.ipcMain.emitAsync('resetToDefaults');
      expect(prefs.value('about.firstName')).toBe('Ada');

      const encrypted = electronMock.ipcMain.emitSync('encrypt', 'my-password');
      expect(electronMock.ipcMain.emitSync('decrypt', encrypted)).toBe(
        'my-password'
      );

      electronMock.safeStorage.isEncryptionAvailable.mockReturnValue(false);
      expect(electronMock.ipcMain.emitSync('encrypt', 'my-password')).toBe('');
      expect(electronMock.ipcMain.emitSync('decrypt', encrypted)).toBe('');
      expect(warnSpy).toHaveBeenCalledTimes(2);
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
    it('computes BrowserWindow options with overrides while enforcing contextIsolation: true', () => {
      const prefs = createPrefs({
        browserWindowOverrides: {
          title: 'Custom Title',
          width: 1000,
          webPreferences: {
            contextIsolation: false,
            spellcheck: false,
          },
        },
      });

      const opts = prefs.getBrowserWindowOptions();
      expect(opts.title).toBe('Custom Title');
      expect(opts.width).toBe(1000);
      expect(opts.webPreferences.contextIsolation).toBe(true);
      expect(opts.webPreferences.nodeIntegration).toBe(false);
      expect(opts.webPreferences.spellcheck).toBe(false);
      expect(opts.webPreferences.preload).toContain('preload.js');
    });

    it.fails(
      'preserves webPreferences.devTools when debug is falsy (GH #227)',
      () => {
        const prefs = createPrefs({
          debug: false,
          browserWindowOverrides: {
            webPreferences: {
              devTools: true,
            },
          },
        });

        expect(prefs.getBrowserWindowOptions().webPreferences.devTools).toBe(
          true
        );
      }
    );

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
  });
});
