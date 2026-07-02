import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('ephesianDesktop', {
  getSettings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (settings) => ipcRenderer.invoke('settings:save', settings),
  openUserDataFolder: () => ipcRenderer.invoke('settings:open-user-data'),
  closeSettings: () => ipcRenderer.invoke('settings:close'),
  getOfflineState: () => ipcRenderer.invoke('offline:get-state'),
  createLocalDocument: (title) => ipcRenderer.invoke('offline:create-local-document', title),
  updateLocalDocument: (document) => ipcRenderer.invoke('offline:update-local-document', document),
  openOnline: () => ipcRenderer.invoke('offline:open-online'),
  openRemoteDocument: (id) => ipcRenderer.invoke('offline:open-remote-document', id),
  cacheDocuments: (documents) => ipcRenderer.invoke('offline:cache-documents', documents),
  cacheDocument: (document, extra) => ipcRenderer.invoke('offline:cache-document', document, extra),
  markOfflineDocuments: (ids) => ipcRenderer.invoke('offline:mark-documents', ids)
});
