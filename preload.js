'use strict';

const electron = require('electron');

const { contextBridge } = electron;
const { ipcRenderer } = electron;

const deserializeJson = (serializedJavascript) =>
  eval('(' + serializedJavascript + ')'); //deserialize function for 'serialize-javascript' library
let onPreferencesUpdatedHandler;
let onSelectSectionHandler;
let pendingSection = null;

contextBridge.exposeInMainWorld('api', {
  getSections: () => deserializeJson(ipcRenderer.sendSync('getSections')),
  getPreferences: () => ipcRenderer.sendSync('getPreferences'),
  getDefaults: () => ipcRenderer.sendSync('getDefaults'),
  getConfig: () => ipcRenderer.sendSync('getConfig'),
  setPreferences: (preferences) =>
    ipcRenderer.send('setPreferences', preferences),
  showOpenDialog: (dialogOptions) =>
    ipcRenderer.sendSync('showOpenDialog', dialogOptions),
  sendButtonClick: (channel) => ipcRenderer.send('sendButtonClick', channel),
  encrypt: (secret) => ipcRenderer.sendSync('encrypt', secret),
  onPreferencesUpdated: (handler) => {
    onPreferencesUpdatedHandler = handler;
  },
  onSelectSection: (handler) => {
    if (typeof handler !== 'function') {
      return () => {};
    }

    onSelectSectionHandler = handler;
    if (pendingSection !== null) {
      const section = pendingSection;
      pendingSection = null;
      handler(section);
    }

    return () => {
      if (onSelectSectionHandler === handler) {
        onSelectSectionHandler = undefined;
      }
    };
  },
});
ipcRenderer.on('preferencesUpdated', (e, preferences) => {
  typeof onPreferencesUpdatedHandler === 'function' &&
    onPreferencesUpdatedHandler(preferences);
});
ipcRenderer.on('selectSection', (e, section) => {
  if (typeof onSelectSectionHandler === 'function') {
    onSelectSectionHandler(section);
  } else {
    pendingSection = section;
  }
});
