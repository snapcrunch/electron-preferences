import { EventEmitter } from 'events';
import { createRequire } from 'module';
import { vi } from 'vitest';

const require = createRequire(import.meta.url);

export function installElectronMock(electronMock) {
  const electronPath = require.resolve('electron');
  require.cache[electronPath] = {
    id: electronPath,
    filename: electronPath,
    loaded: true,
    exports: electronMock,
  };
}

export function createElectronMock() {
  const ipcMainEmitter = new EventEmitter();
  const ipcRendererEmitter = new EventEmitter();
  const browserWindowInstances = [];
  const exposedApis = {};
  let allWebContents = [];

  class MockWebContents extends EventEmitter {
    constructor(isDestroyedFn = () => false) {
      super();
      this._windowOpenHandler = null;
      this.on = vi.fn((event, listener) => super.on(event, listener));
      this.openDevTools = vi.fn();
      this.executeJavaScript = vi.fn().mockResolvedValue(0);
      this.insertCSS = vi.fn().mockResolvedValue('css-key');
      this.send = vi.fn();
      this.isDestroyed = vi.fn(() => isDestroyedFn());
      this.setWindowOpenHandler = vi.fn((handler) => {
        this._windowOpenHandler = handler;
      });
    }

    invokeWindowOpenHandler(details) {
      return this._windowOpenHandler?.(details);
    }
  }

  class MockBrowserWindow extends EventEmitter {
    constructor(options) {
      super();
      let destroyed = false;
      this.options = options;
      this.webContents = new MockWebContents(() => destroyed);
      this.setMenu = vi.fn();
      this.removeMenu = vi.fn();
      this.loadURL = vi.fn();
      this.show = vi.fn();
      this.focus = vi.fn();
      this.isDestroyed = vi.fn(() => destroyed);
      this.close = vi.fn(() => {
        destroyed = true;
        this.emit('closed');
      });

      browserWindowInstances.push(this);
    }
  }

  const BrowserWindow = vi.fn(function (options) {
    return new MockBrowserWindow(options);
  });

  const app = {
    getAppPath: vi.fn(() => '/mock/app'),
  };

  const ipcMain = {
    on: vi.fn((channel, listener) => {
      ipcMainEmitter.on(channel, listener);
    }),
    removeAllListeners: vi.fn((channel) => {
      ipcMainEmitter.removeAllListeners(channel);
    }),
    emitSync(channel, ...args) {
      const event = { returnValue: undefined };
      ipcMainEmitter.emit(channel, event, ...args);

      return event.returnValue;
    },
    emitAsync(channel, ...args) {
      const event = { returnValue: undefined };
      ipcMainEmitter.emit(channel, event, ...args);

      return event;
    },
    listenerCount(channel) {
      return ipcMainEmitter.listenerCount(channel);
    },
  };

  const ipcRenderer = {
    send: vi.fn(),
    sendSync: vi.fn(),
    on: vi.fn((channel, listener) => {
      ipcRendererEmitter.on(channel, listener);
    }),
    emitFromMain(channel, ...args) {
      ipcRendererEmitter.emit(channel, {}, ...args);
    },
  };

  const contextBridge = {
    exposeInMainWorld: vi.fn((key, api) => {
      exposedApis[key] = api;
    }),
  };

  const webContents = {
    getAllWebContents: vi.fn(() => allWebContents),
    setAllWebContents(list) {
      allWebContents = list;
    },
  };

  const dialog = {
    showOpenDialogSync: vi.fn(),
  };

  const safeStorage = {
    isEncryptionAvailable: vi.fn(() => true),
    encryptString: vi.fn((value) => Buffer.from(`encrypted:${value}`, 'utf8')),
    decryptString: vi.fn((buf) =>
      buf.toString('utf8').replace(/^encrypted:/, '')
    ),
  };

  const shell = {
    openExternal: vi.fn().mockResolvedValue(undefined),
  };

  function reset() {
    ipcMainEmitter.removeAllListeners();
    ipcRendererEmitter.removeAllListeners();
    browserWindowInstances.length = 0;
    allWebContents = [];
    for (const key of Object.keys(exposedApis)) {
      delete exposedApis[key];
    }

    BrowserWindow.mockClear();
    app.getAppPath.mockReset().mockReturnValue('/mock/app');
    ipcMain.on.mockClear();
    ipcMain.removeAllListeners.mockClear();
    ipcRenderer.send.mockReset();
    ipcRenderer.sendSync.mockReset();
    ipcRenderer.on.mockClear();
    contextBridge.exposeInMainWorld.mockClear();
    webContents.getAllWebContents
      .mockReset()
      .mockImplementation(() => allWebContents);
    dialog.showOpenDialogSync.mockReset();
    safeStorage.isEncryptionAvailable.mockReset().mockReturnValue(true);
    safeStorage.encryptString
      .mockReset()
      .mockImplementation((value) => Buffer.from(`encrypted:${value}`, 'utf8'));
    safeStorage.decryptString
      .mockReset()
      .mockImplementation((buf) =>
        buf.toString('utf8').replace(/^encrypted:/, '')
      );
    shell.openExternal.mockReset().mockResolvedValue(undefined);
  }

  return {
    app,
    BrowserWindow,
    ipcMain,
    ipcRenderer,
    contextBridge,
    webContents,
    dialog,
    safeStorage,
    shell,
    browserWindowInstances,
    exposedApis,
    reset,
  };
}
