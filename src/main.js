const { app, BrowserWindow, Menu, Tray, ipcMain, nativeImage, shell } = require('electron');
const path = require('node:path');

// The panel this app shows; MOONGO_PANEL_URL points it elsewhere for testing.
const PANEL_URL = process.env.MOONGO_PANEL_URL || 'https://moongo-panel.com.tr';
const PANEL_ORIGIN = new URL(PANEL_URL).origin;
const ICON = path.join(__dirname, '..', 'build', 'icon.png');

let mainWindow = null;
let tray = null;
let quitting = false;
let trayHintShown = false;

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => showWindow());
  app.whenReady().then(start);
}

function start() {
  // The installed Mac app carries its own icon; this also shows the Moongo logo when run unpackaged.
  if (process.platform === 'darwin' && app.dock) {
    try { app.dock.setIcon(nativeImage.createFromPath(ICON)); } catch { /* the bundle's icon stays */ }
  }
  // Windows needs no menu bar; on a Mac the Edit menu is what makes copy and paste work in the panel's fields.
  Menu.setApplicationMenu(process.platform === 'darwin'
    ? Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'viewMenu' }, { role: 'windowMenu' }])
    : null);
  createWindow();
  createTray();
  // Opens with Windows unless turned off from the tray, so receipts print after a restart too.
  if (app.isPackaged && !storedLoginChoice()) { setOpenAtLogin(true); rememberLoginChoice(); }
  if (app.isPackaged) checkForUpdates();
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    title: 'Moongo Restoran',
    icon: ICON,
    backgroundColor: '#f3f4f6',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      // Orders keep arriving while the window is minimised to the tray.
      backgroundThrottling: false,
    },
  });
  mainWindow.loadURL(PANEL_URL);

  // Only the panel opens inside the app; any other link goes to the normal browser.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isPanel(url)) return { action: 'allow' };
    if (/^https?:/i.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (isPanel(url)) return;
    event.preventDefault();
    if (/^https?:/i.test(url)) void shell.openExternal(url);
  });
  mainWindow.webContents.on('did-fail-load', (_event, code, _description, url) => {
    // No connection at start: try again shortly instead of leaving a blank window.
    if (code !== -3 && isPanel(url)) setTimeout(() => mainWindow && mainWindow.loadURL(PANEL_URL), 10_000);
  });

  // Closing hides to the tray: the panel has to stay open to print incoming orders.
  mainWindow.on('close', event => {
    if (quitting) return;
    event.preventDefault();
    mainWindow.hide();
    if (tray && !trayHintShown && process.platform === 'win32') {
      trayHintShown = true;
      tray.displayBalloon({ title: 'Moongo Restoran', content: 'Uygulama arka planda çalışmaya ve fiş yazdırmaya devam ediyor.' });
    }
  });
}

function createTray() {
  tray = new Tray(nativeImage.createFromPath(ICON).resize({ width: 16, height: 16 }));
  tray.setToolTip('Moongo Restoran');
  tray.on('click', showWindow);
  refreshTrayMenu();
}

function refreshTrayMenu() {
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Moongo Restoran’ı aç', click: showWindow },
    { label: 'Yenile', click: () => mainWindow && mainWindow.webContents.reload() },
    { type: 'separator' },
    {
      label: 'Windows açılınca başlat', type: 'checkbox', checked: app.getLoginItemSettings().openAtLogin,
      click: item => { setOpenAtLogin(item.checked); rememberLoginChoice(); },
    },
    { type: 'separator' },
    { label: `Sürüm ${app.getVersion()}`, enabled: false },
    { label: 'Çıkış', click: () => { quitting = true; app.quit(); } },
  ]));
}

function showWindow() {
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

function isPanel(url) {
  try { return new URL(url).origin === PANEL_ORIGIN; } catch { return false; }
}

/** Printing is only for the panel's own page, never for anything else that got loaded. */
function fromPanel(event) {
  const frame = event.senderFrame;
  return !!frame && isPanel(frame.url);
}

ipcMain.on('moongo:version', event => { event.returnValue = app.getVersion(); });

ipcMain.handle('moongo:get-printers', async event => {
  if (!fromPanel(event)) return [];
  const printers = await event.sender.getPrintersAsync();
  return printers.map(printer => ({ name: printer.name, displayName: printer.displayName || printer.name, isDefault: !!printer.isDefault }));
});

ipcMain.handle('moongo:print-html', async (event, html, options) => {
  if (!fromPanel(event)) return { ok: false, error: 'Yazdırma bu sayfaya kapalı.' };
  // The roll width the restaurant typed in, whole millimetres between 40 and 120 (80 when missing).
  const typed = Math.round(Number(options && options.widthMm));
  const widthMm = Number.isFinite(typed) ? Math.min(120, Math.max(40, typed)) : 80;
  // A hidden window as wide as the paper, so the receipt is laid out exactly as it prints.
  const receipt = new BrowserWindow({
    show: false,
    width: Math.round(widthMm * 96 / 25.4),
    height: 600,
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false },
  });
  try {
    await receipt.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
    const heightPx = await receipt.webContents.executeJavaScript('Math.ceil(document.documentElement.scrollHeight)');
    const heightMicrons = Math.max(50_000, Math.ceil(heightPx * 25.4 / 96 * 1000) + 4_000);
    await new Promise((resolve, reject) => receipt.webContents.print({
      silent: true,
      printBackground: true,
      deviceName: options.printerName || undefined,
      margins: { marginType: 'none' },
      pageSize: { width: widthMm * 1000, height: heightMicrons },
    }, (success, reason) => (success ? resolve() : reject(new Error(reason || 'Yazıcı fişi kabul etmedi.')))));
    return { ok: true };
  } catch (error) {
    return { ok: false, error: printerError(error && error.message) };
  } finally {
    receipt.destroy();
  }
});

/** Chromium's print errors in words the counter staff understand. */
function printerError(reason) {
  const text = String(reason || '');
  if (/invalid devicename/i.test(text)) return 'Seçili yazıcı bulunamadı. Yazıcının açık ve bağlı olduğunu kontrol edin ya da Fiş yazdırma sayfasından yeniden seçin.';
  if (/no printers available/i.test(text)) return 'Bu bilgisayarda yazıcı yok. Fiş yazıcısını bağlayıp Fiş yazdırma sayfasından seçin.';
  if (/cancel/i.test(text)) return 'Yazdırma iptal edildi.';
  return text ? `Fiş yazdırılamadı: ${text}` : 'Fiş yazdırılamadı.';
}

function setOpenAtLogin(open) {
  app.setLoginItemSettings({ openAtLogin: open, path: process.execPath });
  if (tray) refreshTrayMenu();
}

const loginChoiceFile = () => path.join(app.getPath('userData'), 'login-choice');
function storedLoginChoice() { try { return require('node:fs').existsSync(loginChoiceFile()); } catch { return false; } }
function rememberLoginChoice() { try { require('node:fs').writeFileSync(loginChoiceFile(), '1'); } catch { /* not critical */ } }

function checkForUpdates() {
  try {
    const { autoUpdater } = require('electron-updater');
    autoUpdater.on('error', error => console.warn('Güncelleme denetlenemedi:', error && error.message));
    void autoUpdater.checkForUpdatesAndNotify();
    setInterval(() => void autoUpdater.checkForUpdatesAndNotify(), 6 * 60 * 60 * 1000);
  } catch (error) {
    console.warn('Güncelleme denetlenemedi:', error && error.message);
  }
}

app.on('before-quit', () => { quitting = true; });
app.on('window-all-closed', () => { /* stays in the tray */ });
// Mac: clicking the Dock icon brings the hidden window back.
app.on('activate', showWindow);
