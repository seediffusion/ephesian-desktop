import { app, BrowserWindow, Menu, ipcMain, shell } from 'electron';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const DEFAULT_SERVER_URL = 'https://ephesian.seedy.cc';
const APP_DIR = path.dirname(fileURLToPath(import.meta.url));

let mainWindow = null;
let settingsWindow = null;
let serverOrigin = null;
let startUrl = null;

function configureAppPaths() {
  app.setName('Ephesian');
  app.setPath('userData', path.join(app.getPath('appData'), 'Ephesian'));
}

function normalizeServerUrl(value) {
  const raw = String(value || DEFAULT_SERVER_URL).trim();
  const withScheme = /^[a-z][a-z\d+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`;
  const url = new URL(withScheme);
  if (!/^https?:$/.test(url.protocol)) throw new Error('Use an http or https URL.');
  url.hash = '';
  return url.toString().replace(/\/$/, '');
}

function offlineUrl(reason = 'offline') {
  const url = new URL(pathToFileURL(path.join(APP_DIR, 'offline.html')).toString());
  url.searchParams.set('server', serverOrigin || DEFAULT_SERVER_URL);
  url.searchParams.set('reason', reason);
  return url.toString();
}

function isAppUrl(url) {
  try {
    return new URL(url).origin === serverOrigin;
  } catch {
    return false;
  }
}

function isTrustedSender(event) {
  try {
    const senderUrl = event.senderFrame?.url || event.sender?.getURL() || '';
    const parsed = new URL(senderUrl);
    return parsed.protocol === 'file:' || parsed.origin === serverOrigin;
  } catch {
    return false;
  }
}

function storePath() {
  return path.join(app.getPath('userData'), 'offline-state.json');
}

function settingsPath() {
  return path.join(app.getPath('userData'), 'settings.json');
}

async function readState() {
  try {
    return JSON.parse(await fs.readFile(storePath(), 'utf8'));
  } catch {
    return { documents: {}, localDocuments: {} };
  }
}

async function readSettings() {
  try {
    return JSON.parse(await fs.readFile(settingsPath(), 'utf8'));
  } catch {
    return { serverUrl: DEFAULT_SERVER_URL };
  }
}

async function writeSettings(settings) {
  const next = {
    serverUrl: normalizeServerUrl(settings?.serverUrl || DEFAULT_SERVER_URL)
  };
  await fs.mkdir(path.dirname(settingsPath()), { recursive: true });
  await fs.writeFile(settingsPath(), JSON.stringify(next, null, 2));
  return next;
}

async function effectiveServerUrl() {
  try {
    if (process.env.EPHESIAN_SERVER_URL) return normalizeServerUrl(process.env.EPHESIAN_SERVER_URL);
    const settings = await readSettings();
    return normalizeServerUrl(settings.serverUrl || DEFAULT_SERVER_URL);
  } catch {
    return DEFAULT_SERVER_URL;
  }
}

async function writeState(state) {
  await fs.mkdir(path.dirname(storePath()), { recursive: true });
  await fs.writeFile(storePath(), JSON.stringify(state, null, 2));
}

function toDocumentRecord(document, extra = {}) {
  const id = String(document?.id || '').trim();
  if (!id) return null;
  return {
    id,
    title: String(document.title || 'Untitled'),
    role: extra.role || document.share_role || document.role || '',
    isOwner: !!document.is_owner,
    updatedAt: Number(document.updated_at || document.updatedAt || Date.now()),
    lastSeenAt: Date.now(),
    availableOffline: !!extra.availableOffline
  };
}

async function mergeDocuments(documents = []) {
  const state = await readState();
  for (const document of documents) {
    const next = toDocumentRecord(document);
    if (!next) continue;
    state.documents[next.id] = {
      ...(state.documents[next.id] || {}),
      ...next,
      availableOffline: !!state.documents[next.id]?.availableOffline
    };
  }
  await writeState(state);
}

async function mergeDocument(document, extra = {}) {
  const next = toDocumentRecord(document, extra);
  if (!next) return;
  const state = await readState();
  state.documents[next.id] = {
    ...(state.documents[next.id] || {}),
    ...next,
    availableOffline: !!state.documents[next.id]?.availableOffline
  };
  await writeState(state);
}

async function markOfflineDocuments(ids = []) {
  const state = await readState();
  for (const rawId of ids) {
    const id = String(rawId || '').trim();
    if (!id) continue;
    state.documents[id] = {
      id,
      title: state.documents[id]?.title || 'Untitled',
      updatedAt: state.documents[id]?.updatedAt || Date.now(),
      lastSeenAt: state.documents[id]?.lastSeenAt || Date.now(),
      availableOffline: true,
      ...state.documents[id]
    };
    state.documents[id].availableOffline = true;
  }
  await writeState(state);
}

async function offlineState() {
  const state = await readState();
  const documents = Object.values(state.documents || {})
    .sort((a, b) => (b.updatedAt || b.lastSeenAt || 0) - (a.updatedAt || a.lastSeenAt || 0));
  const localDocuments = Object.values(state.localDocuments || {})
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  return { serverOrigin, documents, localDocuments };
}

async function createLocalDocument(title = 'Untitled') {
  const state = await readState();
  const now = Date.now();
  const id = `local_${crypto.randomUUID()}`;
  const document = {
    id,
    title: String(title || 'Untitled').slice(0, 200),
    html: '<p></p>',
    createdAt: now,
    updatedAt: now
  };
  state.localDocuments[id] = document;
  await writeState(state);
  return document;
}

async function updateLocalDocument(document) {
  const state = await readState();
  const id = String(document?.id || '');
  if (!id || !state.localDocuments[id]) return null;
  state.localDocuments[id] = {
    ...state.localDocuments[id],
    title: String(document.title || 'Untitled').slice(0, 200),
    html: String(document.html || '<p></p>'),
    updatedAt: Date.now()
  };
  await writeState(state);
  return state.localDocuments[id];
}

function installIpcHandlers() {
  ipcMain.handle('settings:get', async (event) => {
    if (!isTrustedSender(event)) return null;
    const settings = await readSettings();
    return {
      ...settings,
      defaultServerUrl: DEFAULT_SERVER_URL,
      envServerUrl: process.env.EPHESIAN_SERVER_URL || ''
    };
  });

  ipcMain.handle('settings:save', async (event, settings) => {
    if (!isTrustedSender(event)) return { ok: false };
    let saved;
    try {
      saved = await writeSettings(settings);
    } catch (err) {
      return { ok: false, error: err?.message || 'invalid_settings' };
    }
    if (!process.env.EPHESIAN_SERVER_URL) {
      startUrl = saved.serverUrl;
      serverOrigin = new URL(startUrl).origin;
      mainWindow?.loadURL(startUrl);
    }
    return {
      ok: true,
      settings: saved,
      ignoredBecauseEnvironmentOverride: !!process.env.EPHESIAN_SERVER_URL
    };
  });

  ipcMain.handle('settings:open-user-data', async (event) => {
    if (!isTrustedSender(event)) return;
    await shell.openPath(app.getPath('userData'));
  });

  ipcMain.handle('settings:close', async (event) => {
    if (!isTrustedSender(event)) return;
    BrowserWindow.fromWebContents(event.sender)?.close();
  });

  ipcMain.handle('offline:get-state', async (event) => {
    if (!isTrustedSender(event)) return null;
    return offlineState();
  });

  ipcMain.handle('offline:create-local-document', async (event, title) => {
    if (!isTrustedSender(event)) return null;
    return createLocalDocument(title);
  });

  ipcMain.handle('offline:update-local-document', async (event, document) => {
    if (!isTrustedSender(event)) return null;
    return updateLocalDocument(document);
  });

  ipcMain.handle('offline:cache-documents', async (event, documents) => {
    if (!isTrustedSender(event)) return;
    if (Array.isArray(documents)) await mergeDocuments(documents);
  });

  ipcMain.handle('offline:cache-document', async (event, document, extra) => {
    if (!isTrustedSender(event)) return;
    await mergeDocument(document, extra || {});
  });

  ipcMain.handle('offline:mark-documents', async (event, ids) => {
    if (!isTrustedSender(event)) return;
    if (Array.isArray(ids)) await markOfflineDocuments(ids);
  });

  ipcMain.handle('offline:open-online', async (event) => {
    if (!isTrustedSender(event)) return;
    mainWindow?.loadURL(startUrl);
  });

  ipcMain.handle('offline:open-remote-document', async (event, id) => {
    if (!isTrustedSender(event)) return { ok: false };
    const state = await readState();
    const document = state.documents?.[id];
    if (!document?.availableOffline) return { ok: false, reason: 'not_available_offline' };
    mainWindow?.loadURL(`${serverOrigin}/d/${encodeURIComponent(id)}`);
    return { ok: true };
  });
}

function openSettingsWindow() {
  if (settingsWindow && !settingsWindow.isDestroyed()) {
    settingsWindow.show();
    settingsWindow.focus();
    return;
  }

  settingsWindow = new BrowserWindow({
    parent: mainWindow || undefined,
    modal: !!mainWindow,
    width: 560,
    height: 420,
    minWidth: 480,
    minHeight: 360,
    title: 'Ephesian Settings',
    backgroundColor: '#f7f8fb',
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      preload: path.join(APP_DIR, 'preload.mjs')
    }
  });

  settingsWindow.once('ready-to-show', () => settingsWindow.show());
  settingsWindow.on('closed', () => { settingsWindow = null; });
  settingsWindow.loadURL(pathToFileURL(path.join(APP_DIR, 'settings.html')).toString());
}

function installMenu() {
  const template = [
    {
      label: 'File',
      submenu: [
        {
          label: 'Settings',
          accelerator: 'CmdOrCtrl+,',
          click: openSettingsWindow
        },
        { type: 'separator' },
        {
          label: process.platform === 'darwin' ? 'Close Window' : 'Exit',
          accelerator: process.platform === 'darwin' ? 'CmdOrCtrl+W' : 'Alt+F4',
          role: process.platform === 'darwin' ? 'close' : 'quit'
        }
      ]
    },
    {
      label: 'View',
      submenu: [
        { role: 'reload' },
        { role: 'forceReload' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' }
      ]
    },
    {
      label: 'Help',
      submenu: [
        {
          label: 'Open Ephesian Website',
          click: () => shell.openExternal(DEFAULT_SERVER_URL)
        }
      ]
    }
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function injectOfflineCollector() {
  if (!mainWindow || !isAppUrl(mainWindow.webContents.getURL())) return;
  mainWindow.webContents.executeJavaScript(`
    (() => {
      if (window.__ephesianDesktopOfflineCollector) return;
      window.__ephesianDesktopOfflineCollector = true;

      const sendDocuments = (documents) => {
        if (Array.isArray(documents) && window.ephesianDesktop?.cacheDocuments) {
          window.ephesianDesktop.cacheDocuments(documents);
        }
      };

      const sendDocument = (payload) => {
        if (payload?.document && window.ephesianDesktop?.cacheDocument) {
          window.ephesianDesktop.cacheDocument(payload.document, { role: payload.role || '' });
        }
      };

      const scanOfflineDatabases = async () => {
        if (!indexedDB.databases || !window.ephesianDesktop?.markOfflineDocuments) return;
        try {
          const databases = await indexedDB.databases();
          const ids = databases
            .map((db) => db && db.name)
            .filter((name) => typeof name === 'string' && name.startsWith('ephesian-'))
            .map((name) => name.slice('ephesian-'.length));
          if (ids.length) window.ephesianDesktop.markOfflineDocuments(ids);
        } catch {}
      };

      const originalFetch = window.fetch.bind(window);
      window.fetch = async (...args) => {
        const response = await originalFetch(...args);
        try {
          const requestUrl = new URL(args[0]?.url || args[0], window.location.href);
          if (requestUrl.origin === window.location.origin && response.ok) {
            if (requestUrl.pathname === '/api/documents') {
              response.clone().json().then((data) => sendDocuments(data.documents)).catch(() => {});
            } else if (/^\\/api\\/documents\\/[^/]+$/.test(requestUrl.pathname)) {
              response.clone().json().then(sendDocument).catch(() => {});
            }
          }
        } catch {}
        return response;
      };

      scanOfflineDatabases();
      setInterval(scanOfflineDatabases, 15000);
    })();
  `).catch(() => {});
}

async function createWindow() {
  startUrl = await effectiveServerUrl();
  serverOrigin = new URL(startUrl).origin;

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 920,
    minHeight: 640,
    title: 'Ephesian',
    backgroundColor: '#f7f8fb',
    show: false,
    autoHideMenuBar: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true,
      preload: path.join(APP_DIR, 'preload.mjs'),
      partition: 'persist:ephesian'
    }
  });

  mainWindow.once('ready-to-show', () => mainWindow.show());

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isAppUrl(url)) return { action: 'allow' };
    shell.openExternal(url).catch(() => {});
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (isAppUrl(url) || url.startsWith('file://')) return;
    event.preventDefault();
    shell.openExternal(url).catch(() => {});
  });

  mainWindow.webContents.on('did-finish-load', injectOfflineCollector);
  mainWindow.webContents.on('did-fail-load', (_event, _code, _description, failedUrl, isMainFrame) => {
    if (isMainFrame && isAppUrl(failedUrl)) mainWindow.loadURL(offlineUrl('network'));
  });

  mainWindow.loadURL(startUrl).catch(() => mainWindow.loadURL(offlineUrl('network')));
}

configureAppPaths();
installMenu();
app.commandLine.appendSwitch('disable-background-networking');
app.commandLine.appendSwitch('disable-component-update');
app.commandLine.appendSwitch('disable-domain-reliability');
app.commandLine.appendSwitch('disable-features', [
  'AutofillServerCommunication',
  'DialMediaRouteProvider',
  'InterestFeedContentSuggestions',
  'MediaRouter',
  'OptimizationHints',
  'Translate'
].join(','));
app.commandLine.appendSwitch('disable-sync');

installIpcHandlers();

app.whenReady().then(createWindow);

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
