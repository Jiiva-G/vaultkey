import { createContext, useContext, useEffect, useState, useCallback } from 'react';

/**
 * Non-sensitive UI preferences, persisted in localStorage (per device).
 */
const DEFAULTS = {
    theme: 'system',          // 'system' | 'light' | 'dark'
    autoLockMinutes: 15,      // 0 = never
    clipboardClearSeconds: 30, // 0 = never
};
const STORAGE_KEY = 'pm.settings';

function readSettings() {
    try {
        return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') };
    } catch {
        return { ...DEFAULTS };
    }
}

export function resolveTheme(theme) {
    if (theme === 'light' || theme === 'dark') return theme;
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

/** Apply the saved theme before React renders (avoids a flash). */
export function applyInitialTheme() {
    document.documentElement.dataset.theme = resolveTheme(readSettings().theme);
}

const SettingsContext = createContext(null);

export function useSettings() {
    return useContext(SettingsContext);
}

export function SettingsProvider({ children }) {
    const [settings, setSettings] = useState(readSettings);

    useEffect(() => {
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(settings)); } catch { /* ignore */ }
    }, [settings]);

    useEffect(() => {
        const apply = () => { document.documentElement.dataset.theme = resolveTheme(settings.theme); };
        apply();
        if (settings.theme !== 'system') return;
        const mq = window.matchMedia('(prefers-color-scheme: dark)');
        mq.addEventListener('change', apply);
        return () => mq.removeEventListener('change', apply);
    }, [settings.theme]);

    const updateSettings = useCallback(patch => setSettings(s => ({ ...s, ...patch })), []);

    return (
        <SettingsContext.Provider value={{ settings, updateSettings }}>
            {children}
        </SettingsContext.Provider>
    );
}
