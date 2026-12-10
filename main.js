// Huishoudboekje – desktop app (Electron).
// Starts the local server on 127.0.0.1 with a random port and blocks all other network traffic.
const { app, BrowserWindow, dialog, ipcMain, shell, Menu, session, nativeTheme } = require('electron');
const path = require('node:path');
const { createApp } = require('./server');

// Menu texts come from the same translation files as the app.
global.HB_LOCALES = {};
for (const lang of ['en', 'nl']) require(`./public/locales/${lang}.js`);
let lang = 'en';
const t = key => key.split('.').reduce((o, k) => (o == null ? o : o[k]), HB_LOCALES[lang]) ?? key;

// Privacy: turn off all Chromium background traffic (component updates, metrics, pings, spell-check downloads).
for (const sw of ['disable-component-update', 'disable-background-networking', 'disable-domain-reliability', 'no-pings',
  'disable-sync', 'disable-breakpad', 'disable-crash-reporter', 'no-default-browser-check', 'disable-client-side-phishing-detection']) app.commandLine.appendSwitch(sw);
app.commandLine.appendSwitch('disable-features', 'SpellcheckService,MediaRouter,OptimizationHints,AutofillServerCommunication,SpareRendererForSitePerProcess,CertificateTransparencyComponentUpdater,InterestFeedContentSuggestions,Translate');

if (!app.requestSingleInstanceLock()) app.quit();

let win = null, srv = null, port = 0;
const base = () => `http://127.0.0.1:${port}/`;

function createWindow() {
  win = new BrowserWindow({
    width: 1280, height: 880, minWidth: 380, minHeight: 500,
    title: 'Huishoudboekje',
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#141513' : '#f5f4f0',
    autoHideMenuBar: true,
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false,
    },
  });
  win.loadURL(base());
  // No new windows and no navigation away from the app.
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(base())) e.preventDefault(); });

  // On close: save pending changes and make a backup.
  let closing = false;
  win.on('close', async e => {
    if (closing) return;
    e.preventDefault();
    closing = true;
    try { await win.webContents.executeJavaScript('typeof flush==="function"?flush():null'); } catch (err) {}
    try { srv && srv.backupOnExit(); } catch (err) {}
    win.destroy();
  });
  win.on('closed', () => { win = null; });
}

function buildMenu() {
  const isMac = process.platform === 'darwin';
  return Menu.buildFromTemplate([
    ...(isMac ? [{ label: app.name, submenu: [
      { role: 'about', label: t('menu.about') }, { type: 'separator' },
      { role: 'hide', label: t('menu.hide') }, { role: 'hideOthers', label: t('menu.hide_others') }, { role: 'unhide', label: t('menu.show_all') },
      { type: 'separator' }, { role: 'quit', label: t('menu.quit_app') }] }] : []),
    { label: t('menu.file'), submenu: [
      { label: t('menu.print'), accelerator: 'CmdOrCtrl+P', click: () => win && win.webContents.executeJavaScript('window.print()') },
      { label: t('menu.open_data'), click: () => shell.openPath(app.getPath('userData')) },
      { type: 'separator' },
      isMac ? { role: 'close', label: t('menu.close') } : { role: 'quit', label: t('menu.quit') }] },
    { label: t('menu.edit'), submenu: [
      { role: 'undo', label: t('menu.undo') }, { role: 'redo', label: t('menu.redo') }, { type: 'separator' },
      { role: 'cut', label: t('menu.cut') }, { role: 'copy', label: t('menu.copy') }, { role: 'paste', label: t('menu.paste') }, { role: 'selectAll', label: t('menu.select_all') }] },
    { label: t('menu.view'), submenu: [
      { role: 'reload', label: t('menu.reload') }, { role: 'toggleDevTools', label: t('menu.devtools') }, { type: 'separator' },
      { role: 'resetZoom', label: t('menu.reset_zoom') }, { role: 'zoomIn', label: t('menu.zoom_in') }, { role: 'zoomOut', label: t('menu.zoom_out') },
      { type: 'separator' }, { role: 'togglefullscreen', label: t('menu.fullscreen') }] },
  ]);
}

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });

app.whenReady().then(async () => {
  // Same default as the app itself: Dutch for Dutch systems, otherwise English. The page reports the chosen language.
  lang = app.getLocale().toLowerCase().startsWith('nl') ? 'nl' : 'en';

  // Privacy: only the app's own local server is reachable; all other traffic is blocked.
  const allowed = url => url.startsWith(base()) || /^(devtools|blob|data|chrome-extension):/.test(url);
  session.defaultSession.webRequest.onBeforeRequest((d, cb) => cb({ cancel: !allowed(d.url) }));
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb) => cb(false));
  session.defaultSession.setSpellCheckerEnabled(false);
  session.defaultSession.setSpellCheckerDictionaryDownloadURL('http://127.0.0.1:9/'); // never fetch dictionaries from the internet

  try {
    srv = createApp({ dataDir: path.join(app.getPath('userData'), 'data') });
    port = await srv.listen();
  } catch (e) {
    dialog.showErrorBox(t('menu.error_title'), String(e && e.message || e));
    app.quit();
    return;
  }

  ipcMain.handle('pick-folder', async () => {
    const r = await dialog.showOpenDialog(win, { title: t('menu.choose_backup_folder'), buttonLabel: t('menu.use_folder'), properties: ['openDirectory', 'createDirectory'] });
    return r.canceled ? null : r.filePaths[0];
  });
  ipcMain.handle('open-data-folder', () => shell.openPath(app.getPath('userData')));
  ipcMain.on('set-language', (e, l) => {
    if (!HB_LOCALES[l] || l === lang) return;
    lang = l;
    Menu.setApplicationMenu(buildMenu());
  });

  Menu.setApplicationMenu(buildMenu());
  createWindow();
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) createWindow(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('will-quit', () => { if (srv) { srv.close(); srv = null; } });
