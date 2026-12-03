/**
 * Preload (sandboxed). Exposes a tiny, explicit API to the web app as `window.desktop`.
 */
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktop', {
    isDesktop: true,
    copySecret: (text, seconds) => ipcRenderer.invoke('clipboard:copy-secret', { text: String(text), seconds: Number(seconds) || 0 }),
    getVersion: () => ipcRenderer.invoke('app:version'),
    onSystemLock: (callback) => {
        const handler = () => callback();
        ipcRenderer.on('system:lock', handler);
        return () => ipcRenderer.removeListener('system:lock', handler);
    },
    updates: {
        getState: () => ipcRenderer.invoke('update:get-state'),
        check: () => ipcRenderer.invoke('update:check'),
        install: () => ipcRenderer.invoke('update:install'),
        onStatus: (callback) => {
            const handler = (_event, state) => callback(state);
            ipcRenderer.on('update:status', handler);
            return () => ipcRenderer.removeListener('update:status', handler);
        },
    },
});
