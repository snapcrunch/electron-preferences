import fs from 'fs';
import os from 'os';
import path from 'path';
import { createRequire } from 'module';
import { describe, it, expect, vi, beforeEach, afterEach, afterAll } from 'vitest';
import { createElectronMock, installElectronMock } from '../helpers/electronMock.js';

const require = createRequire(import.meta.url);
const electronMock = createElectronMock();
installElectronMock(electronMock);

const ElectronPreferences = require('../../index.js');

describe('ElectronPreferences (main process)', () => {

	const tempDirs = [];
	let tempDir;
	let dataStore;

	beforeEach(() => {

		electronMock.reset();
		tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'electron-preferences-test-'));
		tempDirs.push(tempDir);
		dataStore = path.join(tempDir, 'preferences.json');

	});

	afterEach(() => {

		electronMock.reset();
		vi.restoreAllMocks();

	});

	afterAll(async () => {

		// Allow unawaited writeJsonFile calls from save() (GH #216) to settle before removing temp dirs
		await new Promise(resolve => {

			setTimeout(resolve, 50);

		});
		for (const dir of tempDirs) {

			fs.rmSync(dir, { recursive: true, force: true });

		}

	});

	function createPrefs(overrides = {}) {

		return new ElectronPreferences({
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
					hideFunction: prefs => !prefs.about?.firstName,
					form: {
						groups: [],
					},
				},
			],
			...overrides,
			...(overrides.config ? { config: { dataStore, ...overrides.config } } : {}),
		});

	}

	describe('constructor and initialization', () => {

		it('throws when dataStore is missing', () => {

			expect(() => new ElectronPreferences({})).toThrow('The \'dataStore\' option is required.');

		});

		it('supports legacy top-level dataStore and css options with deprecation warnings', () => {

			const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

			const prefs = new ElectronPreferences({
				dataStore,
				css: 'custom.css',
			});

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
						form: { groups: [ { label: 'G0', fields: [] }, { label: 'G1', fields: [] } ] },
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

			fs.writeFileSync(dataStore, JSON.stringify({
				about: { firstName: 'Grace' },
			}));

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
			const onLoad = vi.fn(loaded => {

				callOrder.push('onLoad');

				return { ...loaded, injected: true };

			});
			const afterLoad = vi.fn(instance => {

				callOrder.push('afterLoad');
				expect(instance.preferences.injected).toBe(true);
				expect(electronMock.ipcMain.listenerCount('getPreferences')).toBe(1);

			});

			const prefs = createPrefs({ onLoad, afterLoad });

			expect(onLoad).toHaveBeenCalledTimes(1);
			expect(afterLoad).toHaveBeenCalledWith(prefs);
			expect(callOrder).toEqual([ 'onLoad', 'afterLoad' ]);

		});

	});

	describe('value, resetToDefaults, broadcast, and decrypt', () => {

		it('reads nested values as deep clones and updates single or batched keys', async () => {

			const wc = { send: vi.fn() };
			electronMock.webContents.setAllWebContents([ wc ]);

			const prefs = createPrefs();

			const about = prefs.value('about');
			about.firstName = 'Mutated';
			expect(prefs.value('about.firstName')).toBe('Ada');

			prefs.value('about.firstName', 'Katherine');
			expect(prefs.value('about.firstName')).toBe('Katherine');
			expect(wc.send).toHaveBeenCalledWith('preferencesUpdated', prefs.preferences);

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

		it.fails('returns a deep clone of all preferences when value() is called with no arguments (GH #226)', () => {

			const prefs = createPrefs();
			const all = prefs.value();

			expect(all).toEqual(prefs.preferences);

		});

		it.fails('returns a Promise from save() (GH #216)', () => {

			const prefs = createPrefs();
			const result = prefs.save();

			expect(result).toBeInstanceOf(Promise);

		});

		it('restores defaults, saves, and broadcasts via resetToDefaults()', async () => {

			const wc = { send: vi.fn() };
			electronMock.webContents.setAllWebContents([ wc ]);

			const prefs = createPrefs();
			prefs.value('about.firstName', 'Changed');
			await vi.waitFor(() => {

				const saved = JSON.parse(fs.readFileSync(dataStore, 'utf8'));
				expect(saved.about.firstName).toBe('Changed');

			});
			wc.send.mockClear();

			prefs.resetToDefaults();

			expect(prefs.preferences).toEqual(prefs.defaults);
			expect(wc.send).toHaveBeenCalledWith('preferencesUpdated', prefs.defaults);

			await vi.waitFor(() => {

				const saved = JSON.parse(fs.readFileSync(dataStore, 'utf8'));
				expect(saved).toEqual(prefs.defaults);

			});

		});

		it('decrypts base64-encoded secrets via safeStorage and throws when unavailable', () => {

			const prefs = createPrefs();
			const encrypted = Buffer.from('encrypted:top-secret', 'utf8').toString('base64');

			expect(prefs.decrypt(encrypted)).toBe('top-secret');

			electronMock.safeStorage.isEncryptionAvailable.mockReturnValue(false);
			expect(() => prefs.decrypt(encrypted)).toThrow('safeStorage');

		});

	});

	describe('IPC handlers', () => {

		it('serves config, defaults, preferences, and serialized sections over sync IPC', () => {

			const prefs = createPrefs();

			expect(electronMock.ipcMain.emitSync('getConfig')).toEqual(prefs.config);
			expect(electronMock.ipcMain.emitSync('getDefaults')).toEqual(prefs.defaults);
			expect(electronMock.ipcMain.emitSync('getPreferences')).toEqual(prefs.preferences);

			const serializedSections = electronMock.ipcMain.emitSync('getSections');
			expect(typeof serializedSections).toBe('string');
			expect(serializedSections).toContain('hideFunction');

		});

		it('handles setPreferences by saving, broadcasting, emitting frozen save payload, and returning null', () => {

			const wc = { send: vi.fn() };
			electronMock.webContents.setAllWebContents([ wc ]);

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

			electronMock.dialog.showOpenDialogSync.mockReturnValue([ '/tmp/file.txt' ]);
			expect(electronMock.ipcMain.emitSync('showOpenDialog', { properties: [ 'openFile' ] }))
				.toEqual([ '/tmp/file.txt' ]);

			prefs.value('about.firstName', 'Modified');
			electronMock.ipcMain.emitAsync('restoreDefaults');
			expect(prefs.value('about.firstName')).toBe('Ada');

			prefs.value('about.firstName', 'ModifiedAgain');
			electronMock.ipcMain.emitAsync('resetToDefaults');
			expect(prefs.value('about.firstName')).toBe('Ada');

			const encrypted = electronMock.ipcMain.emitSync('encrypt', 'my-password');
			expect(electronMock.ipcMain.emitSync('decrypt', encrypted)).toBe('my-password');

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

		it.fails('preserves webPreferences.devTools when debug is falsy (GH #227)', () => {

			const prefs = createPrefs({
				debug: false,
				browserWindowOverrides: {
					webPreferences: {
						devTools: true,
					},
				},
			});

			expect(prefs.getBrowserWindowOptions().webPreferences.devTools).toBe(true);

		});

		it('creates window, applies menu, shows on ready-to-show, injects custom CSS & section tab on dom-ready, focuses on repeat show, and closes', async () => {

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
			expect(win.loadURL).toHaveBeenCalledWith(expect.stringContaining('build/index.html'));

			win.emit('ready-to-show');
			expect(win.show).toHaveBeenCalledTimes(1);

			win.webContents.emit('dom-ready');
			await vi.waitFor(() => {

				expect(win.webContents.executeJavaScript).toHaveBeenCalledTimes(2);

			});
			expect(win.webContents.executeJavaScript.mock.calls[0][0]).toContain('custom.css');
			expect(win.webContents.executeJavaScript.mock.calls[1][0]).toContain('tab-theme');

			// Calling show() again focuses existing window and switches tab
			const sameWin = prefs.show('about');
			expect(sameWin).toBe(win);
			expect(win.focus).toHaveBeenCalledTimes(1);
			expect(win.webContents.executeJavaScript).toHaveBeenLastCalledWith(expect.stringContaining('tab-about'));

			// Calling close() closes and clears prefsWindow; calling again is a safe no-op
			prefs.close();
			expect(win.close).toHaveBeenCalledTimes(1);
			expect(prefs.prefsWindow).toBeNull();
			expect(() => prefs.close()).not.toThrow();

		});

		it('sets custom menuBar when provided and warns on unknown section IDs', () => {

			const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
			const fakeMenu = { items: [] };
			const prefs = createPrefs({ menuBar: fakeMenu });

			const win = prefs.show('nonexistent-section');
			expect(win.setMenu).toHaveBeenCalledWith(fakeMenu);
			expect(win.removeMenu).not.toHaveBeenCalled();
			expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('nonexistent-section'));

		});

	});

});
