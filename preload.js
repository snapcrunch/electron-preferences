'use strict';

const electron = require('electron');

const { contextBridge } = electron;
const { ipcRenderer } = electron;

const onPreferencesUpdatedHandlers = new Set();
let onSelectSectionHandler;
let pendingSection = null;

contextBridge.exposeInMainWorld('api', {
  getSections: () => ipcRenderer.sendSync('getSections'),
  evaluateHideFunctions: (preferences) =>
    ipcRenderer.sendSync('evaluateHideFunctions', preferences),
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
    if (typeof handler !== 'function') {
      return () => {};
    }

    onPreferencesUpdatedHandlers.add(handler);

    return () => {
      onPreferencesUpdatedHandlers.delete(handler);
    };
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
  for (const handler of [...onPreferencesUpdatedHandlers]) {
    try {
      handler(preferences);
    } catch (error) {
      console.error('Error in onPreferencesUpdated handler:', error);
    }
  }
});
ipcRenderer.on('selectSection', (e, section) => {
  if (typeof onSelectSectionHandler === 'function') {
    onSelectSectionHandler(section);
  } else {
    pendingSection = section;
  }
});
