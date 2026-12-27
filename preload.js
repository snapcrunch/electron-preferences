'use strict';

const electron = require('electron');

const { contextBridge } = electron;
const { ipcRenderer } = electron;

let onPreferencesUpdatedHandler;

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
    onPreferencesUpdatedHandler = handler;
  },
});
ipcRenderer.on('preferencesUpdated', (e, preferences) => {
  typeof onPreferencesUpdatedHandler === 'function' &&
    onPreferencesUpdatedHandler(preferences);
});
