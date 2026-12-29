'use strict';

const electron = require('electron');

const { app, BrowserWindow, ipcMain, webContents, dialog, safeStorage, shell } =
  electron;
const path = require('path');
const url = require('url');
const fs = require('fs');
const crypto = require('crypto');
const _ = require('lodash');
const { EventEmitter2 } = require('eventemitter2');

function cloneSerializableValue(value, seen = new WeakMap()) {
  if (value === null || typeof value !== 'object') {
    return typeof value === 'function' || typeof value === 'symbol'
      ? undefined
      : value;
  }

  if (seen.has(value)) {
    return seen.get(value);
  }

  if (value instanceof Date) {
    return new Date(value.getTime());
  }

  if (value instanceof RegExp) {
    return new RegExp(value.source, value.flags);
  }

  if (Array.isArray(value)) {
    const arr = [];
    seen.set(value, arr);
    for (const item of value) {
      arr.push(cloneSerializableValue(item, seen));
    }
    return arr;
  }

  const obj = {};
  seen.set(value, obj);
  for (const [key, entry] of Object.entries(value)) {
    if (typeof entry === 'function' || typeof entry === 'symbol') {
      continue;
    }

    obj[key] = cloneSerializableValue(entry, seen);
  }

  return obj;
}

function formatErrorMessage(error) {
  if (error && typeof error === 'object' && 'message' in error) {
    return String(error.message);
  }

  try {
    return String(error);
  } catch {
    return 'Unknown error';
  }
}

function stripHideFunction(
  entity,
  hideId,
  hideFunctions,
  { register = true, parentGroupId = null } = {}
) {
  if (!entity || typeof entity !== 'object') {
    return cloneSerializableValue(entity);
  }

  const copy = cloneSerializableValue(entity);
  delete copy.hideFunction;
  delete copy._hideFunctionId;

  if (register && typeof entity.hideFunction === 'function') {
    hideFunctions.set(hideId, {
      fn: entity.hideFunction,
      parentGroupId,
    });
    copy._hideFunctionId = hideId;
  }

  return copy;
}

function prepareSectionsForIpc(sections) {
  const hideFunctions = new Map();
  if (!Array.isArray(sections)) {
    return { hideFunctions, serializableSections: [] };
  }

  const serializableSections = sections.map((section, sectionIdx) => {
    if (!section || typeof section !== 'object') {
      return cloneSerializableValue(section);
    }

    const isSectionEnabled = section.enabled !== false;
    const sectionCopy = stripHideFunction(
      section,
      `section:${sectionIdx}`,
      hideFunctions,
      { register: isSectionEnabled }
    );

    if (section.form && typeof section.form === 'object') {
      const formCopy = cloneSerializableValue(section.form);
      if (Array.isArray(section.form.groups)) {
        formCopy.groups = section.form.groups.map((group, groupIdx) => {
          if (!group || typeof group !== 'object') {
            return cloneSerializableValue(group);
          }

          const groupHideId = `group:${sectionIdx}:${groupIdx}`;
          const groupCopy = stripHideFunction(
            group,
            groupHideId,
            hideFunctions,
            { register: isSectionEnabled }
          );

          if (Array.isArray(group.fields)) {
            groupCopy.fields = group.fields.map((field, fieldIdx) =>
              stripHideFunction(
                field,
                `field:${sectionIdx}:${groupIdx}:${fieldIdx}`,
                hideFunctions,
                {
                  register: isSectionEnabled,
                  parentGroupId: groupHideId,
                }
              )
            );
          }

          return groupCopy;
        });
      }

      sectionCopy.form = formCopy;
    }

    return sectionCopy;
  });

  return { hideFunctions, serializableSections };
}

function readJsonFileSync(filePath) {
  let content = fs.readFileSync(filePath, 'utf8');
  if (content.charCodeAt(0) === 0xfeff) {
    content = content.slice(1);
  }

  return JSON.parse(content);
}

async function renameWithRetry(from, to) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fs.promises.rename(from, to);
    } catch (error) {
      if (
        process.platform !== 'win32' ||
        attempt >= 5 ||
        !['EPERM', 'EACCES', 'EBUSY'].includes(error.code)
      ) {
        throw error;
      }

      await new Promise((resolve) => {
        setTimeout(resolve, 20 * 2 ** attempt);
      });
    }
  }
}

const MAX_CUSTOM_CSS_BYTES = 5 * 1024 * 1024;
const ALLOWED_EXTERNAL_PROTOCOLS = new Set(['http:', 'https:']);

function parseAllowedExternalUrl(targetUrl) {
  if (typeof targetUrl !== 'string' || targetUrl.trim() === '') {
    return null;
  }

  let parsed;
  try {
    parsed = new URL(targetUrl);
  } catch {
    return null;
  }

  if (!ALLOWED_EXTERNAL_PROTOCOLS.has(parsed.protocol)) {
    return null;
  }

  return parsed;
}

function openExternalIfAllowed(targetUrl) {
  const parsed = parseAllowedExternalUrl(targetUrl);
  if (!parsed) {
    return;
  }

  try {
    Promise.resolve(shell.openExternal(parsed.href)).catch((error) => {
      console.error(
        `Could not open external URL (${parsed.origin}): ${formatErrorMessage(error)}`
      );
    });
  } catch (error) {
    console.error(
      `Could not open external URL (${parsed.origin}): ${formatErrorMessage(error)}`
    );
  }
}

function isWindowUsable(win) {
  return Boolean(
    win && !win.isDestroyed?.() && !win.webContents?.isDestroyed?.()
  );
}

function definedEntries(obj) {
  if (!_.isPlainObject(obj)) {
    return {};
  }

  return Object.fromEntries(
    Object.entries(obj).filter(
      ([key, value]) => key !== '__proto__' && value !== undefined
    )
  );
}

function isPathWithinDirectory(baseDir, targetPath) {
  const relative = path.relative(baseDir, targetPath);
  return (
    relative !== '' &&
    relative !== '..' &&
    !relative.startsWith(`..${path.sep}`) &&
    !path.isAbsolute(relative)
  );
}

async function readCustomCssFile(appPath, cssFile) {
  if (typeof appPath !== 'string' || appPath.trim() === '') {
    throw new Error('Application path must be a non-empty string.');
  }

  if (typeof cssFile !== 'string' || cssFile.trim() === '') {
    throw new Error('Custom CSS path must be a non-empty string.');
  }

  const resolvedAppPath = path.resolve(appPath);
  const resolvedCssPath = path.resolve(resolvedAppPath, cssFile);

  if (!isPathWithinDirectory(resolvedAppPath, resolvedCssPath)) {
    throw new Error(
      `Custom CSS path '${cssFile}' must stay within the application directory.`
    );
  }

  const [realAppPath, realCssPath] = await Promise.all([
    fs.promises.realpath(resolvedAppPath),
    fs.promises.realpath(resolvedCssPath),
  ]);

  if (!isPathWithinDirectory(realAppPath, realCssPath)) {
    throw new Error(
      `Custom CSS path '${cssFile}' resolves outside the application directory.`
    );
  }

  const stat = await fs.promises.stat(realCssPath);
  if (!stat.isFile()) {
    throw new Error(`Custom CSS path '${cssFile}' is not a regular file.`);
  }

  if (stat.size > MAX_CUSTOM_CSS_BYTES) {
    throw new Error(
      `Custom CSS file '${cssFile}' exceeds maximum allowed size (${MAX_CUSTOM_CSS_BYTES} bytes).`
    );
  }

  return fs.promises.readFile(realCssPath, 'utf8');
}

class ElectronPreferences extends EventEmitter2 {
  constructor(options = {}) {
    super();

    _.defaultsDeep(options, {
      config: {
        debounce: 150,
      },
      sections: [],
      webPreferences: {
        devTools: false,
      },
    });

    this.options = options;

    // Legacy: Set config values
    if (options.css && !options.config.css) {
      console.warn(
        'DEPRECATED: css option has been deprecated and will be removed in a future version. It now lives under config.css.'
      );
      this.options.config.css = options.css;
    }

    if (options.dataStore && !options.config.dataStore) {
      console.warn(
        'DEPRECATED: dataStore option has been deprecated and will be removed in a future version. It now lives under config.dataStore.'
      );
      this.options.config.dataStore = options.dataStore;
    }

    for (const [sectionIdx, section] of options.sections.entries()) {
      _.defaultsDeep(section, {
        form: {
          groups: [],
        },
      });
      section.form.groups = section.form.groups.map((group, groupIdx) => {
        group.id = 'group' + sectionIdx + groupIdx;

        return group;
      });
    }

    const { hideFunctions, serializableSections } = prepareSectionsForIpc(
      options.sections
    );
    this._hideFunctions = hideFunctions;
    this._serializableSections = serializableSections;

    if (!this.dataStore) {
      throw new Error("The 'dataStore' option is required.");
    }

    // Load preferences file if exists
    try {
      if (fs.existsSync(this.dataStore)) {
        this.preferences = readJsonFileSync(this.dataStore);
      }
    } catch (error) {
      console.error(`Datastore error - ${error}`);
      this.preferences = null;
    }

    if (this.preferences) {
      // Set default preference values
      for (const prefDefault of _.keys(this.defaults)) {
        // PrefDefault is a group key

        if (prefDefault in this.preferences) {
          // Merge preferences with defaults (in case new preference was added, set it's default)
          this.preferences[prefDefault] = {
            ...this.defaults[prefDefault],
            ...this.preferences[prefDefault],
          };
        } else {
          // If group doesn't exist, copy all group defaults
          this.preferences[prefDefault] = this.defaults[prefDefault];
        }
      }
    } else {
      this.preferences = this.defaults;
    }

    if (_.isFunction(options.onLoad)) {
      this.preferences = options.onLoad(this.preferences);
    }

    this._writeQueue = Promise.resolve();
    this._isWindowLoaded = false;
    this._pendingSection = null;
    this._saveInBackground();

    ipcMain.on('showPreferences', (_, section) => {
      this.show(section);
    });

    ipcMain.on('closePreferences', (_) => {
      this.close();
    });

    ipcMain.on('getConfig', (event) => {
      event.returnValue = this.options.config;
    });

    ipcMain.on('getSections', (event) => {
      event.returnValue = _.cloneDeep(this._serializableSections);
    });

    ipcMain.on('evaluateHideFunctions', (event, prefs) => {
      const hiddenMap = {};
      const inputPrefs = _.isPlainObject(prefs) ? prefs : this.preferences;

      try {
        for (const [id, entry] of this._hideFunctions.entries()) {
          const { fn, parentGroupId } = entry;
          if (parentGroupId && hiddenMap[parentGroupId] === true) {
            hiddenMap[id] = false;
            continue;
          }

          try {
            const result = fn(_.cloneDeep(inputPrefs));
            if (
              result !== null &&
              (typeof result === 'object' || typeof result === 'function') &&
              typeof result.then === 'function'
            ) {
              console.error(
                `Async hideFunction is not supported for '${id}'. Return a synchronous boolean instead.`
              );
              Promise.resolve(result).catch((asyncError) => {
                console.error(
                  `Async hideFunction '${id}' rejected: ${formatErrorMessage(asyncError)}`,
                  asyncError
                );
              });
              hiddenMap[id] = false;
              continue;
            }

            hiddenMap[id] = Boolean(result);
          } catch (error) {
            console.error(
              `Seems like there's an error within your hideFunction '${id}'. Please investigate: ${formatErrorMessage(error)}`,
              error
            );
            hiddenMap[id] = false;
          }
        }
      } finally {
        event.returnValue = hiddenMap;
      }
    });

    ipcMain.on('restoreDefaults', (_) => {
      console.warn(
        "DEPRECATED: 'restoreDefaults' IPC channel has been deprecated and will be removed in a future version. Use 'resetToDefaults' instead."
      );
      this.resetToDefaults();
    });

    ipcMain.on('getDefaults', (event) => {
      event.returnValue = this.defaults;
    });

    ipcMain.on('getPreferences', (event) => {
      event.returnValue = this.preferences;
    });

    ipcMain.on('setPreferences', (event, value) => {
      this.preferences = value;
      this._saveInBackground();
      this.broadcast();
      this.emit('save', Object.freeze(_.cloneDeep(this.preferences)));
      event.returnValue = null;
    });

    ipcMain.on('showOpenDialog', (event, dialogOptions) => {
      event.returnValue = dialog.showOpenDialogSync(dialogOptions);
    });

    ipcMain.on('sendButtonClick', (_, message) => {
      // Main process
      this.emit('click', message);
    });

    ipcMain.on('resetToDefaults', (_) => {
      this.resetToDefaults();
    });

    ipcMain.on('encrypt', (event, secret) => {
      if (!safeStorage.isEncryptionAvailable()) {
        console.warn(
          "Cannot encrypt secret as electron's safeStorage isn't available"
        );
        event.returnValue = '';
        return;
      }

      event.returnValue = safeStorage.encryptString(secret).toString('base64');
    });

    ipcMain.on('decrypt', (event, encryptedSecret) => {
      if (!safeStorage.isEncryptionAvailable()) {
        console.warn(
          "Cannot decrypt encrypted secret as electron's safeStorage isn't available"
        );
        event.returnValue = '';
        return;
      }

      const encryptedBuffer = Buffer.from(encryptedSecret, 'base64');
      event.returnValue = safeStorage.decryptString(encryptedBuffer);
    });

    if (_.isFunction(options.afterLoad)) {
      options.afterLoad(this);
    }
  }

  get dataStore() {
    return this.options.config.dataStore;
  }

  get browserWindowOverrides() {
    return this.options.browserWindowOverrides;
  }

  get config() {
    return this.options.config;
  }

  get defaults() {
    return _.cloneDeep(this.options.defaults || {});
  }

  get preferences() {
    return this._preferences;
  }

  set preferences(value) {
    this._preferences = value;
  }

  _saveInBackground() {
    this.save().catch((error) => {
      console.error(`Error saving preferences to ${this.dataStore}: ${error}`);
    });
  }

  save() {
    const { dataStore } = this;
    let json;

    try {
      const serialized = JSON.stringify(this.preferences, null, 4);
      if (serialized === undefined) {
        return Promise.reject(
          new TypeError('Expected preferences data to serialize.')
        );
      }

      json = `${serialized}\n`;
    } catch (error) {
      return Promise.reject(error);
    }

    const writeOperation = async () => {
      const target = await fs.promises
        .realpath(dataStore)
        .catch(() => dataStore);
      const dir = path.dirname(target);
      await fs.promises.mkdir(dir, { recursive: true });

      let mode;
      try {
        ({ mode } = await fs.promises.stat(target));
      } catch {}

      const tmpFile = path.join(
        dir,
        `.${path.basename(target)}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`
      );

      let handle;
      try {
        handle = await fs.promises.open(tmpFile, 'w', mode);
        await handle.writeFile(json, 'utf8');
        await handle.sync();
        await handle.close();
        handle = undefined;

        if (mode !== undefined) {
          await fs.promises.chmod(tmpFile, mode);
        }

        await renameWithRetry(tmpFile, target);
      } catch (error) {
        if (handle) {
          await handle.close().catch(() => {});
        }

        await fs.promises.unlink(tmpFile).catch(() => {});
        throw error;
      }
    };

    const currentWrite = (this._writeQueue || Promise.resolve()).then(
      writeOperation,
      writeOperation
    );
    this._writeQueue = currentWrite.catch(() => {});

    return currentWrite;
  }

  value(key, value) {
    // Place the key/value pair(s) into this.preferences var
    if (_.isArray(key)) {
      key.forEach(({ key, value }) => {
        _.set(this.preferences, key, value);
      });
      this._saveInBackground();
      this.broadcast();
    } else if (_.isUndefined(key)) {
      // Key is undefined
      return _.cloneDeep(this.preferences);
    } else if (!_.isUndefined(value)) {
      _.set(this.preferences, key, value);
      this._saveInBackground();
      this.broadcast();
    } else {
      // Value is undefined
      return _.cloneDeep(_.get(this.preferences, key));
    }
  }

  broadcast() {
    for (const wc of webContents.getAllWebContents()) {
      wc.send('preferencesUpdated', this.preferences);
    }
  }

  getBrowserWindowOptions() {
    let browserWindowOptions = {
      title: 'Preferences',
      width: 800,
      maxWidth: 800,
      height: 600,
      maxHeight: 600,
      resizable: false,
      acceptFirstMouse: true,
      maximizable: false,
      backgroundColor: '#E7E7E7',
      show: false,
    };

    const defaultWebPreferences = {
      devTools: Boolean(this.options.debug),
    };

    const unOverridableWebPreferences = {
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
      preload: path.join(__dirname, './preload.js'),
      ...(this.options.debug ? { devTools: true } : {}),
    };

    // User provided `browserWindow`, we load those
    if (this.options.browserWindowOverrides) {
      browserWindowOptions = Object.assign(
        browserWindowOptions,
        this.options.browserWindowOverrides
      );
    }

    // Object.assign is shallow, let's process browserWindow.webPreferences
    browserWindowOptions.webPreferences = Object.assign(
      defaultWebPreferences,
      definedEntries(this.options.webPreferences),
      definedEntries(this.options.browserWindowOverrides?.webPreferences),
      unOverridableWebPreferences
    );
    delete browserWindowOptions.webPreferences.enableBlinkFeatures;
    delete browserWindowOptions.webPreferences.additionalArguments;
    delete browserWindowOptions.webPreferences.commandLineSwitches;

    return browserWindowOptions;
  }

  show(section) {
    if (typeof section !== 'undefined') {
      const sectionIds = this.options.sections
        .filter((item) => item.enabled !== false)
        .map((item) => item.id);
      if (!sectionIds.includes(section)) {
        let sectionLabel;
        try {
          sectionLabel = String(section);
        } catch {
          sectionLabel = '[unprintable]';
        }
        console.warn(
          `Could not find an enabled section with id '${sectionLabel}'. Ignoring the parameter`
        );
        section = undefined;
      }
    }

    if (this.prefsWindow && !isWindowUsable(this.prefsWindow)) {
      this.prefsWindow = null;
      this._isWindowLoaded = false;
      this._pendingSection = null;
    }

    if (this.prefsWindow) {
      this.prefsWindow.focus();

      if (this.options.debug) {
        this.prefsWindow.webContents.openDevTools();
      }

      if (section) {
        if (this._isWindowLoaded) {
          this.prefsWindow.webContents.send('selectSection', section);
        } else {
          this._pendingSection = section;
        }
      }

      return this.prefsWindow;
    }

    this._isWindowLoaded = false;
    this._pendingSection = section || null;

    const win = new BrowserWindow(this.getBrowserWindowOptions());
    this.prefsWindow = win;
    let loadGeneration = 0;

    if (this.options.menuBar) {
      win.setMenu(this.options.menuBar);
    } else {
      win.removeMenu();
    }

    win.webContents.setWindowOpenHandler((details) => {
      openExternalIfAllowed(details?.url);
      return { action: 'deny' };
    });

    win.webContents.on('will-navigate', (event, navigationUrl) => {
      event.preventDefault();
      const targetUrl =
        typeof event?.url === 'string' ? event.url : navigationUrl;
      openExternalIfAllowed(targetUrl);
    });

    win.webContents.on('will-frame-navigate', (event) => {
      if (!event?.isMainFrame) {
        event.preventDefault();
      }
    });

    win.webContents.on('will-redirect', (event) => {
      event.preventDefault();
    });

    win.webContents.on('will-attach-webview', (event) => {
      event.preventDefault();
    });

    win.loadURL(
      url.format({
        pathname: path.join(__dirname, 'build/index.html'),
        protocol: 'file:',
        slashes: true,
      })
    );

    win.once('ready-to-show', () => {
      // Show: false by default, then show when ready to prevent page "flicker"
      win.show();
    });

    win.webContents.on('did-start-loading', () => {
      loadGeneration += 1;
      if (win === this.prefsWindow) {
        this._isWindowLoaded = false;
      }
    });

    win.webContents.on('dom-ready', async () => {
      if (win !== this.prefsWindow || !isWindowUsable(win)) {
        return;
      }

      const generation = ++loadGeneration;
      this._isWindowLoaded = true;

      if (this._pendingSection) {
        const pendingSection = this._pendingSection;
        this._pendingSection = null;
        win.webContents.send('selectSection', pendingSection);
      }

      // Load custom css file
      const cssFile = this.config.css;
      if (cssFile) {
        try {
          const css = await readCustomCssFile(app.getAppPath(), cssFile);
          if (
            win !== this.prefsWindow ||
            generation !== loadGeneration ||
            !isWindowUsable(win)
          ) {
            return;
          }

          await win.webContents.insertCSS(css);
        } catch (error) {
          console.error(`Could not load css file ${cssFile}: ${error}`);
        }
      }
    });

    win.on('closed', () => {
      if (this.prefsWindow === win) {
        this.prefsWindow = null;
        this._isWindowLoaded = false;
        this._pendingSection = null;
      }
    });

    if (this.options.debug) {
      win.webContents.openDevTools();
    }

    return win;
  }

  close() {
    if (!this.prefsWindow) {
      return;
    }

    const win = this.prefsWindow;
    if (!win.isDestroyed?.()) {
      win.close();
    } else {
      this.prefsWindow = null;
      this._isWindowLoaded = false;
      this._pendingSection = null;
    }
  }

  resetToDefaults() {
    this._preferences = this.defaults;
    this._saveInBackground();
    this.broadcast();
  }

  decrypt(encryptedSecretString) {
    if (!safeStorage.isEncryptionAvailable()) {
      throw new Error(
        "Cannot decrypt as electron's safeStorage isn't available yet"
      );
    }

    const encryptedSecret = Buffer.from(encryptedSecretString, 'base64');

    return safeStorage.decryptString(encryptedSecret);
  }
}

module.exports = ElectronPreferences;
