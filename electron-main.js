const { app, BrowserWindow, Menu, Tray, ipcMain, screen, session, dialog, nativeImage, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const windowStateKeeper = require('electron-window-state');
const { autoUpdater } = require('electron-updater');

Menu.setApplicationMenu(null);

const ICON_PATH = path.join(__dirname, 'build', 'icon.ico');

autoUpdater.autoDownload = true;
autoUpdater.autoInstallOnAppQuit = false;

// ----- Sicherheit (v6.21.0) -----
// Die Fenster zeigen nur Seiten des eigenen lokalen Servers. Alles andere wird
// geblockt: Navigation woandershin, neue Fenster, <webview>, Berechtigungen
// (Kamera, Mikro, Standort ...) und IPC-Nachrichten von fremden Seiten.
function isAppUrl(url) {
  try {
    const u = new URL(url);
    return u.protocol === 'http:' && (u.hostname === 'localhost' || u.hostname === '127.0.0.1') && serverPort && String(u.port) === String(serverPort);
  } catch (e) { return false; }
}
const ipcFromApp = event => Boolean(event && event.senderFrame && isAppUrl(event.senderFrame.url));
const ipcOn = ipcMain.on.bind(ipcMain);
const ipcHandle = ipcMain.handle.bind(ipcMain);
ipcMain.on = (channel, fn) => ipcOn(channel, (event, ...args) => { if (ipcFromApp(event)) return fn(event, ...args); });
ipcMain.handle = (channel, fn) => ipcHandle(channel, (event, ...args) => {
  if (!ipcFromApp(event)) throw new Error('Blocked');
  return fn(event, ...args);
});
app.on('web-contents-created', (event, contents) => {
  contents.on('will-navigate', (e, url) => { if (!isAppUrl(url)) e.preventDefault(); });
  contents.on('will-redirect', (e, url) => { if (!isAppUrl(url)) e.preventDefault(); });
  contents.on('will-attach-webview', e => e.preventDefault());
  contents.setWindowOpenHandler(() => ({ action: 'deny' }));
});
app.whenReady().then(() => {
  session.defaultSession.setPermissionRequestHandler((wc, permission, callback) => callback(false));
  session.defaultSession.setPermissionCheckHandler(() => false);
});

// Nur eine laufende Instanz gleichzeitig - wichtig jetzt, wo die App per
// Autostart UND manuell gestartet werden kann: ohne Sperre wuerde ein
// zweiter Prozess versuchen, denselben Server-Port zu belegen (EADDRINUSE).
// Ein zweiter Start-Versuch zeigt stattdessen einfach das Fenster der schon
// laufenden Instanz.
// v6.30.2: feste AppUserModelID. Ohne sie teilten sich installierte App und
// Test-Instanzen (electron.exe) Electrons Standard-ID - Windows hat dann fuer
// die Taskleiste das Electron-Icon gemerkt (weder Standard- noch
// ausgeruestetes Icon). Installiert = appId der Verknuepfungen (Taskleiste
// nimmt deren Icon), Test-Instanzen bekommen eine eigene ID.
if (process.platform === 'win32') {
  app.setAppUserModelId(app.isPackaged ? 'com.fabian.threetrickpony' : 'com.fabian.threetrickpony.dev');
}
const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
  return;
}

let updateWin = null;
let settingsWin = null;
let mainWin = null;
let tray = null;

// ----- App-Icon-Skins (v5.28.0): Fenster-/Taskleisten- und Tray-Icon live -----
// Ausgeruestetes Icon kommt aus dem Fortschritt (Server laeuft im selben
// Prozess); ohne Skin bzw. "Classic 3TP" bleibt es beim Original-Icon.
// Seit v5.32.0 auch Desktop-Verknuepfung, Startmenue und an die Taskleiste
// angeheftete Verknuepfung (Nutzer: neues Icon kam dort nicht an - eine
// angeheftete App zeigt in der Taskleiste das Icon ihrer Verknuepfung, nicht
// das des Fensters). Die exe selbst behaelt das Original.
function equippedIconFile() {
  let id = null;
  try { id = require('./server/lib/progression').getEquippedIcon(); } catch (e) { id = null; }
  const file = id && id !== 'icon-base-classic' ? path.join(__dirname, 'public', 'app-icons', `${id}.png`) : null;
  return file && fs.existsSync(file) ? { id, file } : null;
}
function currentAppIcon() {
  const eq = equippedIconFile();
  return eq ? nativeImage.createFromPath(eq.file) : nativeImage.createFromPath(ICON_PATH);
}

// .ico aus dem PNG bauen (ICO darf PNG-Daten direkt enthalten). Liegt in
// userData, weil der Installationsordner bei jedem Update ersetzt wird.
function icoFor(eq) {
  const dir = path.join(app.getPath('userData'), 'app-icons');
  const out = path.join(dir, `${eq.id}.ico`);
  if (fs.existsSync(out)) return out;
  const sizes = [256, 64, 48, 32, 16];
  const base = nativeImage.createFromPath(eq.file);
  const pngs = sizes.map(sz => base.resize({ width: sz, height: sz, quality: 'best' }).toPNG());
  const header = Buffer.alloc(6 + 16 * sizes.length);
  header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(sizes.length, 4);
  let offset = header.length;
  sizes.forEach((sz, i) => {
    const e = 6 + 16 * i;
    header.writeUInt8(sz >= 256 ? 0 : sz, e); header.writeUInt8(sz >= 256 ? 0 : sz, e + 1);
    header.writeUInt8(0, e + 2); header.writeUInt8(0, e + 3);
    header.writeUInt16LE(1, e + 4); header.writeUInt16LE(32, e + 6);
    header.writeUInt32LE(pngs[i].length, e + 8); header.writeUInt32LE(offset, e + 12);
    offset += pngs[i].length;
  });
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(out, Buffer.concat([header, ...pngs]));
  return out;
}

// Nur die eigenen Verknuepfungen (Name = productName, so legt sie der
// Installer an). Fremde .lnk werden bewusst NICHT gelesen: shell.
// readShortcutLink laesst Electron bei manchen Verknuepfungen hart abstuerzen
// (FATAL check.cc, z.B. bei VS Code). Im Dev-Modus nie (sonst wuerde die
// Test-Instanz die echten Verknuepfungen umschreiben).
function appShortcuts() {
  if (process.platform !== 'win32' || !app.isPackaged) return [];
  // Nur die installierte App (nicht z.B. eine gebaute Test-Kopie aus dist\) -
  // sonst biegt eine Test-Kopie die echten Verknuepfungen auf sich um.
  const exe = process.execPath.toLowerCase();
  const installDir = path.join(process.env.LOCALAPPDATA || '', 'Programs', 'three-trick-pony-desktop').toLowerCase();
  if (!process.env.LOCALAPPDATA || path.dirname(exe) !== installDir) return [];
  const roaming = app.getPath('appData');
  const name = 'Three-Trick-Pony.lnk';
  return [
    app.getPath('desktop'),
    path.join(roaming, 'Microsoft', 'Windows', 'Start Menu', 'Programs'),
    path.join(roaming, 'Microsoft', 'Internet Explorer', 'Quick Launch', 'User Pinned', 'TaskBar'),
    path.join(roaming, 'Microsoft', 'Internet Explorer', 'Quick Launch', 'User Pinned', 'StartMenu')
  ].map(dir => path.join(dir, name)).filter(f => {
    if (!fs.existsSync(f)) return false;
    // Die eigene Verknuepfung zu lesen ist sicher (nur fremde liessen
    // Electron abstuerzen) - sie muss auf genau diese exe zeigen.
    try { return (shell.readShortcutLink(f).target || '').toLowerCase() === exe; } catch (e) { return false; }
  });
}
// Zuletzt gesetztes Icon je Verknuepfung merken, damit nicht bei jedem Start
// neu geschrieben (und der Icon-Cache aufgefrischt) wird.
function updateShortcutIcons() {
  try {
    const eq = equippedIconFile();
    const icon = eq ? icoFor(eq) : process.execPath;
    const stateFile = path.join(app.getPath('userData'), 'shortcut-icons.json');
    let state = {};
    try { state = JSON.parse(fs.readFileSync(stateFile, 'utf-8')); } catch (e) {}
    let changed = false;
    appShortcuts().forEach(full => {
      let stamp = 0;
      try { stamp = fs.statSync(full).mtimeMs; } catch (e) {}
      const known = state[full];
      // Ein Update legt die Verknuepfung neu an -> anderer Zeitstempel -> neu setzen
      if (known && known.icon === icon && known.stamp === stamp) return;
      if (shell.writeShortcutLink(full, 'update', { icon, iconIndex: 0 })) {
        changed = true;
        try { state[full] = { icon, stamp: fs.statSync(full).mtimeMs }; } catch (e) {}
      }
    });
    if (changed) {
      fs.writeFileSync(stateFile, JSON.stringify(state));
      // Explorer-Icon-Cache auffrischen, sonst zeigt die Taskleiste noch das alte
      require('child_process').execFile('ie4uinit.exe', ['-show'], () => {});
    }
  } catch (e) {}
}
function applyAppIcon() {
  const img = currentAppIcon();
  BrowserWindow.getAllWindows().forEach(w => { if (!w.isDestroyed()) w.setIcon(img); });
  if (tray && !tray.isDestroyed()) tray.setImage(img.resize({ width: 32, height: 32, quality: 'best' }));
  updateShortcutIcons();
}
ipcMain.on('apply-app-icon', applyAppIcon);
let serverPort = null;

// Wird nur beim echten Beenden (Tray-Menu "Quit" oder der Beenden-Button in
// der App) auf true gesetzt - unterscheidet "Fenster-X gedrueckt" (soll nur
// verstecken) von einem tatsaechlich gewollten kompletten Beenden.
app.isQuitting = false;

function showMainWindow() {
  if (!mainWin || mainWin.isDestroyed()) {
    if (serverPort) createWindow(serverPort);
    return;
  }
  if (mainWin.isMinimized()) mainWin.restore();
  mainWin.show();
  mainWin.focus();
}

app.on('second-instance', () => showMainWindow());

function createTray() {
  tray = new Tray(currentAppIcon().resize({ width: 32, height: 32, quality: 'best' }));
  tray.setToolTip('Three-Trick-Pony');
  const contextMenu = Menu.buildFromTemplate([
    { label: 'Open', click: () => showMainWindow() },
    { type: 'separator' },
    { label: 'Quit', click: () => { app.isQuitting = true; app.quit(); } }
  ]);
  tray.setContextMenu(contextMenu);
  tray.on('click', () => showMainWindow());
}

ipcMain.on('app-quit', () => { app.isQuitting = true; app.quit(); });

// Muss mit denselben args geprueft werden, mit denen weiter unten
// registriert wird (--hidden) - sonst vergleicht Electron gegen die
// Standard-Args ([]) und findet den tatsaechlich registrierten Eintrag
// nie, selbst wenn "Start with Windows" laengst aktiv ist.
ipcMain.handle('get-start-with-windows', () => app.getLoginItemSettings({ args: ['--hidden'] }).openAtLogin);

ipcMain.on('set-start-with-windows', (event, enabled) => {
  // --hidden sorgt dafuer, dass die App bei einem per Autostart ausgeloesten
  // Start nicht sofort das Fenster aufreisst, sondern nur im Tray erscheint
  // (siehe createWindow weiter unten).
  app.setLoginItemSettings({ openAtLogin: Boolean(enabled), args: ['--hidden'] });
});

// Aktueller Update-Stand, unabhaengig davon ob das Update-Fenster gerade
// offen ist - wird gebraucht, damit (a) das kleine Update-Symbol im
// Hauptfenster den richtigen Zustand zeigt, auch nach einer Seiten-
// navigation (index.html <-> overview.html, frisch geladenes DOM/Skript),
// und (b) ein neu geoeffnetes Update-Fenster sofort den richtigen Stand
// zeigt statt bei 0% neu zu starten.
let updateState = 'none'; // 'none' | 'available' | 'downloading' | 'downloaded'
let updateProgressPercent = 0;

function notifyMainWindowUpdateStatus(state) {
  if (mainWin && !mainWin.isDestroyed()) {
    mainWin.webContents.send('main-update-status', state);
  }
  // Auch das Einstellungsfenster braucht den Stand, damit der "Check for
  // Updates"-Button dort live zu "Update Now" wechseln kann, sobald ein
  // Update gefunden wird - unabhaengig davon, wer den Check ausgeloest hat.
  if (settingsWin && !settingsWin.isDestroyed()) {
    settingsWin.webContents.send('main-update-status', state);
  }
}

function pushCurrentStateToUpdateWindow(win) {
  if (updateState === 'available' || updateState === 'downloading') {
    win.webContents.send('update-status', 'downloading', { percent: updateProgressPercent });
  } else if (updateState === 'downloaded') {
    win.webContents.send('update-status', 'ready');
  }
}

// Kindfenster mittig UEBER DEM APP-FENSTER statt mittig auf dem
// Hauptbildschirm (v6.25.0, Nutzer: "Settings kommt auf dem 1. Bildschirm,
// obwohl die App auf dem anderen ist"). Auf die Arbeitsflaeche des Monitors
// begrenzt, auf dem das App-Fenster ueberwiegend liegt, damit nichts ueber
// den Rand ragt. Ohne Hauptfenster: x/y undefined -> center: true.
function centerOnMain(width, height) {
  if (!mainWin || mainWin.isDestroyed()) return {};
  const b = mainWin.getBounds();
  const a = screen.getDisplayMatching(b).workArea;
  let x = Math.round(b.x + (b.width - width) / 2);
  let y = Math.round(b.y + (b.height - height) / 2);
  x = Math.min(Math.max(x, a.x), a.x + Math.max(0, a.width - width));
  y = Math.min(Math.max(y, a.y), a.y + Math.max(0, a.height - height));
  return { x, y };
}

function showUpdateWindow() {
  if (updateWin) { updateWin.focus(); return updateWin; }

  const width = 380;
  const height = 230;
  // "center: true" zentriert nur relativ zum BILDSCHIRM, nicht zum
  // uebergebenen "parent" - selbst mit parent:mainWin gesetzt (explizite
  // Nutzeranfrage 2026-09-30: soll zur App zentriert sein, nicht zum
  // Bildschirm). Deshalb x/y hier selbst aus den Hauptfenster-Bounds
  // berechnen; nur falls das Hauptfenster ausnahmsweise nicht verfuegbar
  // ist, faellt es auf die alte Bildschirm-Zentrierung zurueck.
  const { x, y } = centerOnMain(width, height);

  updateWin = new BrowserWindow({
    width,
    height,
    x,
    y,
    resizable: false,
    minimizable: false,
    maximizable: false,
    center: x === undefined,
    parent: mainWin || undefined,
    frame: false,
    show: false,
    title: 'Three-Trick-Pony Update',
    icon: currentAppIcon(),
    webPreferences: {
      preload: path.join(__dirname, 'build', 'update-preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  updateWin.once('ready-to-show', () => updateWin.show());
  updateWin.webContents.once('did-finish-load', () => pushCurrentStateToUpdateWindow(updateWin));
  // Ueber den lokalen Server (nicht loadFile) geladen, damit die Seite
  // dieselbe Origin wie das Hauptfenster hat und sich so das gewaehlte
  // Farbtheme (localStorage + theme.js) automatisch mit teilt/synchronisiert.
  updateWin.loadURL(`http://localhost:${serverPort}/update-window.html`);
  updateWin.on('closed', () => { updateWin = null; });
  return updateWin;
}

// Fenstergroesse nach Neustart/Update (v6.16.2, Nutzer: "nach jedem Update
// wird das Fenster wieder klein"): electron-window-state verwirft die
// gespeicherte Groesse komplett, sobald das Fenster auch nur 1 px ueber einen
// Monitor ragt (strikte Pruefung, haeufig bei mehreren Monitoren/Skalierung)
// und setzt die Standardgroesse. Vorher reparieren: auf den Monitor mit der
// groessten Ueberlappung schieben und nur wenn noetig auf dessen
// Arbeitsflaeche begrenzen - danach besteht die Datei die Pruefung.
function repairSavedWindowState() {
  const file = path.join(app.getPath('userData'), 'window-state.json');
  let st;
  try { st = JSON.parse(fs.readFileSync(file, 'utf-8')); } catch (e) { return; }
  if (!st || ![st.x, st.y, st.width, st.height].every(Number.isInteger) || st.width <= 0 || st.height <= 0) return;
  const overlap = d => {
    const a = d.workArea;
    const w = Math.min(st.x + st.width, a.x + a.width) - Math.max(st.x, a.x);
    const h = Math.min(st.y + st.height, a.y + a.height) - Math.max(st.y, a.y);
    return w > 0 && h > 0 ? w * h : 0;
  };
  const best = screen.getAllDisplays().map(d => ({ d, o: overlap(d) })).sort((p, q) => q.o - p.o)[0];
  if (!best || !best.o) return; // nirgends sichtbar -> Standard ist richtig
  const a = best.d.workArea;
  const width = Math.min(st.width, a.width), height = Math.min(st.height, a.height);
  const x = Math.min(Math.max(st.x, a.x), a.x + a.width - width);
  const y = Math.min(Math.max(st.y, a.y), a.y + a.height - height);
  if (x === st.x && y === st.y && width === st.width && height === st.height && JSON.stringify(st.displayBounds) === JSON.stringify(best.d.bounds)) return;
  try { fs.writeFileSync(file, JSON.stringify({ ...st, x, y, width, height, displayBounds: best.d.bounds })); } catch (e) {}
}

// app.isQuitting muss VOR quitAndInstall() gesetzt werden - sonst greift
// der "X schliesst nur in den Tray"-Handler (win.on('close', ...) weiter
// unten) und verhindert/verzoegert den normalen Fenster-Close, wodurch
// electron-window-state seinen finalen Save-on-close nie sauber ausfuehrt
// und Groesse/Position nach einem Update-Neustart verloren gehen/zuruecksetzen
// koennen. Gleiches Muster wie beim Quit-Button/IPC weiter oben.
ipcMain.on('update-restart-now', () => {
  app.isQuitting = true;
  autoUpdater.quitAndInstall();
});
ipcMain.on('update-later', () => { if (updateWin) updateWin.close(); });
// Das kleine Update-Symbol im Hauptfenster oeffnet das eigentliche
// Update-Fenster erst bei Klick - siehe autoUpdater-Events weiter unten,
// die das Fenster nicht mehr automatisch aufreissen.
ipcMain.on('open-update-window', () => showUpdateWindow());
ipcMain.handle('get-update-state', () => updateState);
// Fuer das "What's New"-Panel (public/changelog.js), um zu wissen, ab
// welcher Version alles "neu seit dem letzten Update" ist.
ipcMain.handle('get-app-version', () => app.getVersion());

// Manueller "Check for Updates"-Button im Einstellungsfenster - merkt sich,
// welches Fenster den Check angefordert hat, um genau dorthin (und nur
// dorthin) eine Antwort zu schicken, sobald das Ergebnis feststeht (die
// autoUpdater-Events feuern global, nicht pro Anfrage).
let manualCheckWin = null;

function replyManualCheck(status, extra) {
  if (manualCheckWin && !manualCheckWin.isDestroyed()) {
    manualCheckWin.webContents.send('manual-update-check-status', status, extra);
  }
  manualCheckWin = null;
}

ipcMain.on('check-for-updates-now', (event) => {
  manualCheckWin = BrowserWindow.fromWebContents(event.sender);
  if (!app.isPackaged) {
    replyManualCheck('dev-mode');
    return;
  }
  if (manualCheckWin && !manualCheckWin.isDestroyed()) {
    manualCheckWin.webContents.send('manual-update-check-status', 'checking');
  }
  checkForUpdates();
});

function showSettingsWindow() {
  if (settingsWin) { settingsWin.focus(); return settingsWin; }
  const { x, y } = centerOnMain(460, 750);
  settingsWin = new BrowserWindow({
    width: 460,
    height: 750,
    x,
    y,
    resizable: false,
    minimizable: false,
    maximizable: false,
    center: x === undefined,
    parent: mainWin || undefined,
    title: 'Settings',
    icon: currentAppIcon(),
    webPreferences: {
      preload: path.join(__dirname, 'build', 'settings-preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  settingsWin.loadURL(`http://localhost:${serverPort}/settings.html`);
  settingsWin.on('closed', () => { settingsWin = null; });
  return settingsWin;
}

ipcMain.on('open-settings', () => showSettingsWindow());
ipcMain.on('settings-close', () => { if (settingsWin) settingsWin.close(); });

// "Werkseinstellungen zurücksetzen" - loescht alles, was diese Installation
// selbst angesammelt hat (Challenge-Status/Champion-Pool/Theme/etc. aus
// localStorage, persistierter Achievement-Fortschritt, LP-Verlaufshistorie,
// der Riot-Match-Cache), so dass die App danach wie eine frische Installation
// wirkt. Der Riot API Key ist bewusst ausgenommen (liegt separat in
// TTP_USER_DATA_DIR, siehe server/lib/envStore.js) - explizit vom Nutzer so
// gewuenscht, damit man nicht jedes Mal den Key neu eingeben muss.
function wipeDir(dirPath) {
  fs.rmSync(dirPath, { recursive: true, force: true });
  fs.mkdirSync(dirPath, { recursive: true });
}

// ----- Backup (v5.26.0, Nutzerwunsch): alles lokal Gespeicherte in EINE Datei -----
// Inhalt: ttp-data (Pass/Coins/Cosmetics, Challenge History, LP-Verlauf,
// Trophaeen) + die ttp_-Eintraege aus localStorage (Setup, Theme ...), die der
// Settings-Renderer mitschickt. NICHT drin: Riot-API-Key (Geheimnis) und
// ttp-cache (laedt sich neu).
const BACKUP_KIND = 'three-trick-pony-backup';
function collectFiles(dir, base = dir, out = {}) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) collectFiles(full, base, out);
    else out[path.relative(base, full).split(path.sep).join('/')] = fs.readFileSync(full, 'utf-8');
  }
  return out;
}
function buildBackup(localData) {
  const { DATA_DIR } = require('./server/lib/dataPaths');
  return { kind: BACKUP_KIND, version: 1, appVersion: app.getVersion(), createdAt: new Date().toISOString(), localStorage: localData || {}, files: collectFiles(DATA_DIR) };
}
ipcMain.handle('backup-export', async (event, localData) => {
  const backup = buildBackup(localData);
  const day = new Date().toISOString().slice(0, 10);
  const { canceled, filePath } = await dialog.showSaveDialog(BrowserWindow.fromWebContents(event.sender), {
    title: 'Save backup',
    defaultPath: path.join(app.getPath('documents'), `Three-Trick-Pony-Backup-${day}.json`),
    filters: [{ name: 'Three-Trick-Pony backup', extensions: ['json'] }]
  });
  if (canceled || !filePath) return { ok: false, canceled: true };
  fs.writeFileSync(filePath, JSON.stringify(backup));
  return { ok: true, filePath };
});
ipcMain.handle('backup-import', async (event, currentLocalData) => {
  const { canceled, filePaths } = await dialog.showOpenDialog(BrowserWindow.fromWebContents(event.sender), {
    title: 'Load backup',
    defaultPath: app.getPath('documents'),
    filters: [{ name: 'Three-Trick-Pony backup', extensions: ['json'] }],
    properties: ['openFile']
  });
  if (canceled || !filePaths || !filePaths[0]) return { ok: false, canceled: true };
  let backup;
  try { backup = JSON.parse(fs.readFileSync(filePaths[0], 'utf-8')); } catch (e) { return { ok: false, error: 'This file could not be read.' }; }
  if (!backup || backup.kind !== BACKUP_KIND || typeof backup.files !== 'object') return { ok: false, error: 'This is not a Three-Trick-Pony backup.' };
  // Nur saubere relative Pfade innerhalb von ttp-data zulassen
  const entries = Object.entries(backup.files);
  if (entries.some(([rel, content]) => typeof content !== 'string' || !rel || path.isAbsolute(rel) || rel.split(/[\/]/).includes('..'))) {
    return { ok: false, error: 'This backup file is damaged.' };
  }
  // Sicherheitskopie des aktuellen Stands, bevor er ersetzt wird
  const safetyDir = path.join(app.getPath('userData'), 'ttp-backups');
  fs.mkdirSync(safetyDir, { recursive: true });
  const safetyFile = path.join(safetyDir, `before-load-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
  fs.writeFileSync(safetyFile, JSON.stringify(buildBackup(currentLocalData)));
  const { DATA_DIR } = require('./server/lib/dataPaths');
  wipeDir(DATA_DIR);
  for (const [rel, content] of entries) {
    const target = path.join(DATA_DIR, ...rel.split('/'));
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content);
  }
  return { ok: true, localStorage: backup.localStorage || {}, createdAt: backup.createdAt, safetyFile };
});
ipcMain.on('reload-main-window', () => {
  if (mainWin && !mainWin.isDestroyed()) mainWin.loadURL(`http://localhost:${serverPort}/overview.html`);
});

ipcMain.handle('factory-reset', async () => {
  // Seit v4.27.0 update-fest unter userData (siehe server/lib/dataPaths.js);
  // die alten Orte im Installationsordner werden sicherheitshalber mit
  // geleert, damit dort nichts fuer eine spaetere Migration liegen bleibt.
  // Online-Profil bleibt erhalten (nach dem Anmelden ist alles wieder da) -
  // hier nur abmelden, lokal wird alles geloescht.
  try { await require('./server/lib/cloud').signOut(); } catch (e) {}
  const { DATA_DIR, CACHE_DIR, LEGACY_DATA_DIR, LEGACY_CACHE_DIR } = require('./server/lib/dataPaths');
  for (const dir of new Set([DATA_DIR, CACHE_DIR, LEGACY_DATA_DIR, LEGACY_CACHE_DIR])) wipeDir(dir);

  app.setLoginItemSettings({ openAtLogin: false, args: ['--hidden'] });

  await session.defaultSession.clearStorageData({
    origin: `http://localhost:${serverPort}`,
    storages: ['localstorage']
  });

  if (settingsWin && !settingsWin.isDestroyed()) settingsWin.close();
  if (mainWin && !mainWin.isDestroyed()) {
    mainWin.loadURL(`http://localhost:${serverPort}/index.html`);
  }

  return { ok: true };
});

ipcMain.handle('settings-get-window-info', () => {
  if (!mainWin) return { width: 1400, height: 960, screenWidth: 1920, screenHeight: 1080 };
  const bounds = mainWin.getBounds();
  const display = screen.getDisplayMatching(bounds);
  const [minWidth, minHeight] = mainWin.getMinimumSize();
  return {
    width: bounds.width,
    height: bounds.height,
    minWidth,
    minHeight,
    screenWidth: display.workArea.width,
    screenHeight: display.workArea.height
  };
});

ipcMain.on('settings-set-window-size', (event, { width, height }) => {
  if (!mainWin) return;
  const w = Math.round(Number(width));
  const h = Math.round(Number(height));
  if (w > 0 && h > 0) mainWin.setSize(w, h);
});

// Electron/Chromium-Eigenheit: nach einem nativen window.confirm()/alert()
// verliert das BrowserWindow manchmal den echten OS-Tastaturfokus - Text-
// Eingabefelder reagieren dann nicht mehr, bis das Fenster ihn explizit
// zurueckbekommt. window.focus() im Renderer reicht dafuer nicht zuverlaessig;
// win.blur()+win.focus() auf Electron-Ebene schon.
ipcMain.on('restore-window-focus', (event) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (win) {
    win.blur();
    win.focus();
  }
});

// Kein automatisches Aufreissen des Update-Fensters mehr (war bei einem im
// Hintergrund laufenden periodischen Check zu aufdringlich) - stattdessen
// nur ein kleines Symbol im Hauptfenster (siehe public/update-indicator.js),
// das der Nutzer anklicken kann, wann es ihm passt. Heruntergeladen wird
// trotzdem sofort im Hintergrund (autoDownload = true oben).
autoUpdater.on('update-available', () => {
  updateState = 'available';
  notifyMainWindowUpdateStatus('available');
  replyManualCheck('available');
});

autoUpdater.on('update-not-available', () => {
  replyManualCheck('not-available');
});

autoUpdater.on('download-progress', (progress) => {
  updateState = 'downloading';
  updateProgressPercent = progress.percent;
  if (updateWin) updateWin.webContents.send('update-status', 'downloading', { percent: progress.percent });
});

autoUpdater.on('update-downloaded', () => {
  updateState = 'downloaded';
  notifyMainWindowUpdateStatus('downloaded');
  if (updateWin) updateWin.webContents.send('update-status', 'ready');
});

autoUpdater.on('error', (err) => {
  // Kein Internet, GitHub nicht erreichbar etc. - App soll trotzdem normal
  // weiterlaufen, nur im Log sichtbar sein, kein Fenster fuer den Nutzer.
  console.error('Auto-update check failed:', err.message);
  if (updateWin) { updateWin.close(); }
  replyManualCheck('error', err.message);
});

function checkForUpdates() {
  if (!app.isPackaged) return; // im Dev-Modus (npm start) gibt es nichts zu pruefen
  autoUpdater.checkForUpdates().catch(err => {
    console.error('Auto-update check failed:', err.message);
  });
}

// Zusaetzlich zum Check beim Start: alle paar Stunden erneut pruefen, damit
// ein Update auch bemerkt wird, wenn die App tagelang durchlaeuft (PC nur im
// Standby statt neu gestartet). Kein sekuendliches/minuetliches Pollen -
// und sobald einmal ein Update bekannt ist, wird nicht weiter nachgefragt
// (bis zum naechsten echten App-Neustart), da sich der Stand bis zum
// Neustart/Installieren ohnehin nicht mehr aendert.
const PERIODIC_UPDATE_CHECK_MS = 4 * 60 * 60 * 1000; // alle 4 Stunden
function periodicCheckForUpdates() {
  if (updateState !== 'none') return;
  checkForUpdates();
}

// Hintergrund-Aktualisierung von Stats/LP alle 15 Minuten - laeuft im
// Hauptprozess, damit es KEINEN Unterschied macht ob das Fenster gerade
// offen, versteckt (Tray) oder auf einer anderen Seite (index.html statt
// overview.html) ist. localStorage liegt zwar im Renderer, ist aber
// Origin- nicht Seiten-gebunden, deshalb funktioniert das Auslesen ueber
// executeJavaScript unabhaengig davon, welche der beiden Seiten gerade
// geladen ist. Die eigentliche Datenabfrage laeuft direkt gegen den lokalen
// Server (Node-fetch), ganz ohne dass irgendeine Seite sichtbar sein muss -
// das aktualisiert einfach den Server-seitigen Match-Cache/Rank-Verlauf,
// den die UI beim naechsten Anzeigen dann vorfindet.
let backgroundRefreshInProgress = false;

// v6.3.0: Quelle ist der Server (Challenge pro Summoner, challengeRuns.js);
// der localStorage des Fensters nur noch als Rueckfall ohne verknuepften Summoner.
async function readChallengeState() {
  try {
    const r = await fetch(`http://localhost:${serverPort}/api/challenge/active`);
    const d = await r.json();
    if (d.puuid) {
      if (!d.run) return { since: '' };
      return {
        puuid: d.puuid,
        since: d.run.since,
        summoner: '',
        champsRaw: JSON.stringify(d.run.champions || []),
        role: d.run.mainRole || '',
        secondRole: d.run.secondRole || '',
        challengeLevel: d.run.level || '',
        lpGoalTier: d.run.lpGoalTier || '',
        lpGoalDivision: d.run.lpGoalDivision || '',
        lpGoalLp: String(d.run.lpGoalLp || 0)
      };
    }
  } catch (e) {}
  return readChallengeStateFromRenderer();
}

async function readChallengeStateFromRenderer() {
  if (!mainWin || mainWin.isDestroyed()) return null;
  try {
    const raw = await mainWin.webContents.executeJavaScript(`
      JSON.stringify({
        since: localStorage.getItem('ttp_challenge_start') || '',
        summoner: localStorage.getItem('ttp_summoner_name') || '',
        champsRaw: localStorage.getItem('ttp_selected_champs') || '[]',
        role: localStorage.getItem('ttp_pool_role') || '',
        secondRole: localStorage.getItem('ttp_pool_second_role') || '',
        challengeLevel: localStorage.getItem('ttp_challenge_level') || '',
        lpGoalTier: localStorage.getItem('ttp_lp_goal_tier') || '',
        lpGoalDivision: localStorage.getItem('ttp_lp_goal_division') || '',
        lpGoalLp: localStorage.getItem('ttp_lp_goal_lp') || ''
      })
    `);
    return JSON.parse(raw);
  } catch (e) {
    return null;
  }
}

async function backgroundStatsRefresh() {
  if (backgroundRefreshInProgress || !serverPort) return;

  // v6.0: Account-XP gibt es auch ohne Challenge (Server kennt den aktiven Summoner)
  try { await fetch(`http://localhost:${serverPort}/api/account-xp/scan`, { method: 'POST' }); } catch (e) {}

  const state = await readChallengeState();
  if (!state || !state.since) return; // keine laufende Challenge - nichts weiter zu tun

  const summonerParts = (state.summoner || '').trim().split('#');
  if (!state.puuid && (summonerParts.length !== 2 || !summonerParts[0] || !summonerParts[1])) return;

  let champs;
  try { champs = JSON.parse(state.champsRaw); } catch (e) { champs = []; }
  const champsWithKeys = Array.isArray(champs)
    ? champs.map(c => ({ key: c.key, role: c.role || '' })).filter(c => c.key)
    : [];
  if (champsWithKeys.length === 0) return;

  backgroundRefreshInProgress = true;
  try {
    const base = `http://localhost:${serverPort}`;
    let accountData = { puuid: state.puuid };
    if (!state.puuid) {
      const accountParams = new URLSearchParams({ gameName: summonerParts[0], tagLine: summonerParts[1] });
      const accountRes = await fetch(`${base}/api/account?${accountParams}`);
      accountData = await accountRes.json();
      if (!accountRes.ok) return;
    }

    const startRes = await fetch(`${base}/api/summary-batch/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        puuid: accountData.puuid,
        champions: champsWithKeys,
        since: state.since,
        mainRole: state.role,
        secondRole: state.secondRole
      })
    });
    const startData = await startRes.json();
    if (!startRes.ok) return;

    // Auf denselben Job warten wie beim manuellen Laden (overview.html
    // pollJobUntilDone), nur ohne UI - mit Sicherheitsnetz gegen eine
    // theoretische Endlosschleife, falls der Job nie fertig wird.
    for (let attempt = 0; attempt < 200; attempt++) {
      const statusRes = await fetch(`${base}/api/summary-batch/status/${startData.jobId}`);
      const status = await statusRes.json();
      if (!statusRes.ok || status.status === 'error' || status.status === 'done') break;
      await new Promise(r => setTimeout(r, 600));
    }

    // Achievements laufen mit demselben Rhythmus mit - noetig, damit die
    // neue "vorlaeufig -> final bei Goal Reached" Logik (siehe
    // achievements.js/achievementState.js) auch dann greift, wenn gerade
    // niemand die Trophies-Seite offen hat. Ohne Rolle gibt es keine
    // rollenspezifischen Trophies, aber die 16 universellen (inkl. der
    // Ø-Trophy Consistency) laufen trotzdem mit.
    if (state.role) {
      const startAchievementsRes = await fetch(`${base}/api/achievements/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          puuid: accountData.puuid,
          champions: champsWithKeys,
          since: state.since,
          role: state.role,
          challengeLevel: state.challengeLevel,
          lpGoal: { tier: state.lpGoalTier, division: state.lpGoalDivision, lp: state.lpGoalLp }
        })
      });
      const startAchievementsData = await startAchievementsRes.json();
      if (startAchievementsRes.ok) {
        for (let attempt = 0; attempt < 200; attempt++) {
          const statusRes = await fetch(`${base}/api/achievements/status/${startAchievementsData.jobId}`);
          const status = await statusRes.json();
          if (!statusRes.ok || status.status === 'error' || status.status === 'done') break;
          await new Promise(r => setTimeout(r, 600));
        }
      }
    }
  } catch (e) {
    console.error('Background stats refresh failed:', e.message);
  } finally {
    backgroundRefreshInProgress = false;
  }
}

// (v6.11.0) Jede volle Minute statt jede Viertelstunde - bereits geladene
// Matches liegen im Cache, ein Lauf ohne neues Spiel kostet nur ~5 Abfragen.
const STATS_REFRESH_MS = 60 * 1000;
// Fester Zufalls-Versatz je App-Start (0-59 s), damit bei vielen Nutzern auf
// einem Key nicht alle exakt zur vollen Minute gleichzeitig abfragen
const STATS_REFRESH_OFFSET_MS = Math.floor(Math.random() * STATS_REFRESH_MS);
let statsRefreshTimeoutId = null;

// Zentral im Hauptprozess, unabhaengig von jeder einzelnen Seite; danach
// bekommen die offenen Seiten Bescheid ('stats-refreshed') und laden neu.
function scheduleNextBackgroundStatsRefresh() {
  if (statsRefreshTimeoutId) clearTimeout(statsRefreshTimeoutId);
  const delay = STATS_REFRESH_MS - ((Date.now() - STATS_REFRESH_OFFSET_MS) % STATS_REFRESH_MS);
  statsRefreshTimeoutId = setTimeout(async () => {
    await backgroundStatsRefresh();
    if (mainWin && !mainWin.isDestroyed()) mainWin.webContents.send('stats-refreshed');
    scheduleNextBackgroundStatsRefresh();
  }, delay);
}

function createWindow(port) {
  // Beim allerersten Start (keine gespeicherte Groesse/Position) ist die
  // Standardgroesse 70% Breite x 80% Hoehe der Bildschirmarbeitsflaeche statt
  // fixer Pixelwerte - so passt es auch auf kleineren/groesseren Monitoren.
  //
  // Ultrawide-Ausnahme: 70% Breite eines 21:9/32:9-Monitors waere absurd
  // breit fuer eine App wie diese. Deshalb wird die Breite zusaetzlich auf
  // ein maximales Seitenverhaeltnis (relativ zur bereits berechneten Hoehe)
  // gedeckelt - auf einem normalen 16:9-Monitor greift dieser Deckel nicht
  // (70% Breite ist dort ohnehin schmaler als das Cap), auf einem Ultrawide-
  // Monitor verhindert er ein unnatuerlich breites Fenster.
  const MAX_ASPECT_RATIO = 16 / 9;
  const { width: screenWidth, height: screenHeight } = screen.getPrimaryDisplay().workAreaSize;
  const defaultHeight = Math.round(screenHeight * 0.8);
  const uncappedWidth = Math.round(screenWidth * 0.7);
  const defaultWidth = Math.min(uncappedWidth, Math.round(defaultHeight * MAX_ASPECT_RATIO));

  // Merkt sich Groesse/Position im userData-Ordner und stellt sie beim
  // naechsten Start wieder her - nur beim allerersten Start (keine
  // gespeicherte Position) wird das Fenster stattdessen zentriert geoeffnet.
  repairSavedWindowState();
  const winState = windowStateKeeper({ defaultWidth, defaultHeight });
  const isFirstRun = winState.x === undefined;

  const windowTitle = `Three-Trick-Pony ${app.getVersion()}`;

  // Beim Windows-Autostart (--hidden, siehe set-start-with-windows) soll die
  // App nur im Tray erscheinen, nicht sofort das Fenster aufreissen.
  const startHidden = process.argv.includes('--hidden');

  const win = new BrowserWindow({
    x: winState.x,
    y: winState.y,
    width: winState.width,
    height: winState.height,
    // Mindestgroesse (Nutzerwunsch v5.20.0): darunter ueberlappen Navigation
    // und Setup-Knopf - auf sehr kleinen Bildschirmen auf deren Flaeche begrenzt
    minWidth: Math.min(1120, screenWidth),
    minHeight: Math.min(700, screenHeight),
    show: !startHidden,
    title: windowTitle,
    autoHideMenuBar: true,
    icon: currentAppIcon(),
    webPreferences: {
      preload: path.join(__dirname, 'build', 'main-preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  // Die geladene Seite hat einen eigenen <title> ("League of Legends"), der
  // sonst den hier gesetzten Fenstertitel ueberschreiben wuerde.
  win.on('page-title-updated', (event) => {
    event.preventDefault();
    win.setTitle(windowTitle);
  });

  // Fenster-X schliesst nicht wirklich - die App laeuft im Tray weiter, bis
  // ueber den Beenden-Button in der App oder das Tray-Menu "Quit" wirklich
  // beendet wird (app.isQuitting). So bleibt der Hintergrund-Scheduler
  // (Stats/LP alle 15min, Update-Check alle 4h) durchgehend aktiv.
  win.on('close', (event) => {
    if (!app.isQuitting) {
      event.preventDefault();
      win.hide();
    }
  });

  winState.manage(win);
  if (isFirstRun) win.center();
  // Monitore mit unterschiedlicher Skalierung: Electron rechnet die Groesse
  // beim Erzeugen mit der Skalierung des Hauptmonitors und verschiebt dann -
  // einmal explizit setzen, damit exakt die gespeicherte Groesse ankommt
  else if (Number.isInteger(winState.x) && Number.isInteger(winState.y)) {
    win.setBounds({ x: winState.x, y: winState.y, width: winState.width, height: winState.height });
  }

  win.loadURL(`http://localhost:${port}`);
  win.on('closed', () => { if (mainWin === win) mainWin = null; });
  mainWin = win;
  return win;
}

app.whenReady().then(() => {
  // Sagt dem Server, wo er den Riot API Key update-fest speichern soll
  // (ausserhalb des Installationsordners, der bei jedem Auto-Update
  // komplett neu geschrieben wird - siehe server/lib/envStore.js).
  process.env.TTP_USER_DATA_DIR = app.getPath('userData');
  // (v6.10.1) Sicherheitsnetz: Testinstanzen laufen immer mit eigenem --user-data-dir.
  // Dann NIE in die Cloud schreiben - sonst ueberschreibt der freigeschaltete Test-Stand
  // das echte Konto (passiert am 2026-11-10, als TTP_TEST_NO_PUSH beim Start fehlte)
  if (app.commandLine.hasSwitch('user-data-dir') || process.argv.some(a => a.startsWith('--user-data-dir'))) {
    process.env.TTP_TEST_NO_PUSH = '1';
  }

  // Startet den Express-Server im selben Prozess (kein sichtbares Fenster,
  // keine .bat mehr noetig) und oeffnet das App-Fenster erst, wenn er bereit ist.
  const { ready, PORT } = require('./server/server.js');
  serverPort = PORT;
  ready.then(() => {
    const win = createWindow(PORT);
    createTray();
    // Ein Update legt die Verknuepfungen neu an (Original-Icon) - wieder angleichen
    updateShortcutIcons();
    // Update-Check erst NACH dem Hauptfenster starten, damit ein evtl.
    // vorhandenes Update-Fenster nie das allererste sichtbare Fenster des
    // Prozesses ist.
    win.webContents.once('did-finish-load', () => checkForUpdates());
    setInterval(periodicCheckForUpdates, PERIODIC_UPDATE_CHECK_MS);
    scheduleNextBackgroundStatsRefresh();
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow(PORT);
    else showMainWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
