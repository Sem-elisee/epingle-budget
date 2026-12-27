const { contextBridge, ipcRenderer } = require('electron')

// Seules ces quatre actions sont accessibles à la page, toutes limitées au dossier des sauvegardes.
contextBridge.exposeInMainWorld('epingle', {
  saveBackup: (file, content) => ipcRenderer.invoke('backup:save', file, content),
  listBackups: () => ipcRenderer.invoke('backup:list'),
  readBackup: (file) => ipcRenderer.invoke('backup:read', file),
  openFolder: () => ipcRenderer.invoke('backup:open'),
})
