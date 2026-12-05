/**
 * PassManager — Electron main process.
 *
 * Security posture:
 * - Renderer runs sandboxed with contextIsolation and no Node.js.
 * - The built app is served from a custom privileged scheme (app://passmanager) so it gets a
 *   stable, secure origin (IndexedDB, WebCrypto and Firebase persistence work across restarts).
 * - Strict Content-Security-Policy; navigation away from the app and new windows are blocked;
 *   external http(s) links open in the user's default browser.
 * - Clipboard writes for secrets go through the main process and are auto-cleared.
 */
const { app, BrowserWindow, protocol, net, shell, ipcMain, clipboard, powerMonitor, Menu, nativeTheme, session } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');

const SCHEME = 'app';
const HOST = 'passmanager';
const APP_ORIGIN = `${SCHEME}://${HOST}`;
const DIST = path.join(__dirname, '..', 'dist');
const DEV_URL = process.env.ELECTRON_DEV_URL; // e.g. http://localhost:5173 when running `npm run electron:dev`

const CSP = [
    "default-src 'self'",
    // 'wasm-unsafe-eval' lets the KeePass importer compile its Argon2 WebAssembly module.
    // It allows WebAssembly compilation only; JavaScript eval() stays blocked.
    "script-src 'self' 'wasm-unsafe-eval'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "connect-src 'self' https://*.googleapis.com https://*.firebaseio.com wss://*.firebaseio.com https://*.firebaseapp.com",
    "frame-src https://*.firebaseapp.com",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
].join('; ');

protocol.registerSchemesAsPrivileged([
    { scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, codeCache: true } },
]);

// Only one copy of the app at a time.
if (!app.requestSingleInstanceLock()) {
    app.quit();
}

app.setAppUserModelId('com.jeevag.vaultkey');

let mainWindow = null;

function registerAppProtocol() {
    protocol.handle(SCHEME, async (request) => {
        const { pathname } = new URL(request.url);
        let filePath = path.normalize(path.join(DIST, decodeURIComponent(pathname)));
        // Block path traversal outside dist and fall back to index.html for client-side routes.
        if (!filePath.startsWith(DIST) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
            filePath = path.join(DIST, 'index.html');
        }
        const response = await net.fetch(pathToFileURL(filePath).toString());
        const headers = new Headers(response.headers);
        if (filePath.endsWith('.html')) {
            headers.set('Content-Security-Policy', CSP);
            headers.set('X-Content-Type-Options', 'nosniff');
            headers.set('Referrer-Policy', 'no-referrer');
        }
        return new Response(response.body, { status: response.status, headers });
    });
}

function isAppUrl(url) {
    return url.startsWith(`${APP_ORIGIN}/`) || (DEV_URL && url.startsWith(DEV_URL));
}

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1280,
        height: 820,
        minWidth: 420,
        minHeight: 560,
        show: false,
        title: 'PassManager',
        icon: path.join(__dirname, '..', 'build', 'icon.png'),
        backgroundColor: nativeTheme.shouldUseDarkColors ? '#0e1116' : '#f5f6f8',
        autoHideMenuBar: true,
        webPreferences: {
            preload: path.join(__dirname, 'preload.cjs'),
            contextIsolation: true,
            sandbox: true,
            nodeIntegration: false,
            webSecurity: true,
            spellcheck: false,
            devTools: !app.isPackaged,
        },
    });

    mainWindow.once('ready-to-show', () => mainWindow.show());

    // External links → default browser. Never open new Electron windows.
    mainWindow.webContents.setWindowOpenHandler(({ url }) => {
        if (/^https?:\/\//i.test(url)) shell.openExternal(url);
        return { action: 'deny' };
    });
    mainWindow.webContents.on('will-navigate', (event, url) => {
        if (!isAppUrl(url)) {
            event.preventDefault();
            if (/^https?:\/\//i.test(url)) shell.openExternal(url);
        }
    });

    mainWindow.loadURL(DEV_URL || `${APP_ORIGIN}/`);
}

// ---- IPC ----
const clipboardTimers = new Set();
// Note: clipboard calls are awaited because newer Electron versions return Promises.
ipcMain.handle('clipboard:copy-secret', async (_event, { text, seconds }) => {
    if (typeof text !== 'string') return false;
    await clipboard.writeText(text);
    const secs = Number(seconds) || 0;
    if (secs > 0) {
        const timer = setTimeout(async () => {
            clipboardTimers.delete(timer);
            try {
                // Only clear if the user hasn't copied something else since.
                if ((await clipboard.readText()) === text) await clipboard.clear();
            } catch { /* ignore */ }
        }, Math.min(secs, 600) * 1000);
        clipboardTimers.add(timer);
    }
    return true;
});
ipcMain.handle('app:version', () => app.getVersion());

// ---- Auto-update (installed builds only) ----
// Updates come from GitHub Releases (see "publish" in package.json). electron-updater
// verifies the download's SHA-512 against latest.yml before installing.
// The portable exe can't replace itself, so it never checks.
const UPDATE_CHECK_INTERVAL = 6 * 60 * 60 * 1000;
let updateState = { status: 'idle' };
let autoUpdater = null;

function setUpdateState(next) {
    updateState = next;
    BrowserWindow.getAllWindows().forEach(w => w.webContents.send('update:status', updateState));
}

function canAutoUpdate() {
    return app.isPackaged && !process.env.PORTABLE_EXECUTABLE_DIR;
}

function setupAutoUpdates() {
    if (!canAutoUpdate()) return;
    ({ autoUpdater } = require('electron-updater'));
    autoUpdater.autoDownload = true;
    autoUpdater.autoInstallOnAppQuit = true;

    autoUpdater.on('checking-for-update', () => setUpdateState({ status: 'checking' }));
    autoUpdater.on('update-not-available', () => setUpdateState({ status: 'up-to-date' }));
    autoUpdater.on('update-available', info => setUpdateState({ status: 'downloading', version: info.version, percent: 0 }));
    autoUpdater.on('download-progress', p => setUpdateState({ ...updateState, status: 'downloading', percent: Math.round(p.percent) }));
    autoUpdater.on('update-downloaded', info => setUpdateState({ status: 'ready', version: info.version }));
    autoUpdater.on('error', err => setUpdateState({ status: 'error', message: String(err?.message || err).split('\n')[0] }));

    const check = () => autoUpdater.checkForUpdates().catch(() => { /* reported via 'error' */ });
    setTimeout(check, 10 * 1000); // let the window load first
    setInterval(check, UPDATE_CHECK_INTERVAL);
}

ipcMain.handle('update:get-state', () => ({ ...updateState, supported: canAutoUpdate() }));
ipcMain.handle('update:check', async () => {
    if (!autoUpdater) return { ...updateState, supported: false };
    try { await autoUpdater.checkForUpdates(); } catch { /* reported via 'error' */ }
    return { ...updateState, supported: true };
});
ipcMain.handle('update:install', () => {
    // before-quit still runs, so any copied secret is cleared.
    if (autoUpdater && updateState.status === 'ready') autoUpdater.quitAndInstall();
});

// ---- Lifecycle ----
app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
});

app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    registerAppProtocol();

    // Deny every permission request (camera, mic, notifications, geolocation...) except clipboard writes.
    session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => {
        callback(permission === 'clipboard-sanitized-write');
    });

    // Lock the vault when Windows locks, sleeps or the user switches away.
    const lockAll = () => BrowserWindow.getAllWindows().forEach(w => w.webContents.send('system:lock'));
    powerMonitor.on('lock-screen', lockAll);
    powerMonitor.on('suspend', lockAll);

    createWindow();
    setupAutoUpdates();
});

app.on('web-contents-created', (_event, contents) => {
    contents.on('will-attach-webview', (event) => event.preventDefault());
});

app.on('before-quit', () => {
    // Don't leave a copied secret behind after the app exits.
    if (clipboardTimers.size) clipboard.clear();
});

app.on('window-all-closed', () => app.quit());
