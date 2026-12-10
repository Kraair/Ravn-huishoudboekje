// Gives the page access to a folder picker, opening the data folder and reporting its language (for the menu). Nothing else.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktop', {
  pickFolder: () => ipcRenderer.invoke('pick-folder'),
  openDataFolder: () => ipcRenderer.invoke('open-data-folder'),
  setLanguage: lang => ipcRenderer.send('set-language', String(lang)),
});
