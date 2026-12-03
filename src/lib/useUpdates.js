import { useEffect, useState } from 'react';
import { updates } from './platform';

/**
 * Live auto-update state from the desktop app.
 * status: idle | checking | up-to-date | downloading | ready | error
 * `supported` is false on the web, in dev and in the portable exe.
 */
export function useUpdates() {
    const [state, setState] = useState({ status: 'idle', supported: Boolean(updates) });

    useEffect(() => {
        if (!updates) return undefined;
        let active = true;
        updates.getState().then(s => { if (active) setState(s); }).catch(() => {});
        const off = updates.onStatus(s => setState(prev => ({ ...prev, ...s })));
        return () => { active = false; off(); };
    }, []);

    const check = async () => {
        if (!updates) return;
        setState(prev => ({ ...prev, status: 'checking' }));
        try {
            const s = await updates.check();
            setState(prev => ({ ...prev, ...s }));
        } catch {
            setState(prev => ({ ...prev, status: 'error', message: 'Could not check for updates' }));
        }
    };

    const install = () => updates?.install();

    return { ...state, check, install };
}
