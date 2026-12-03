/**
 * Platform bridge. In the Windows desktop app, `window.desktop` is exposed by
 * electron/preload.cjs. In the browser it is undefined and we fall back to web APIs.
 */

export const desktop = typeof window !== 'undefined' ? window.desktop : undefined;
export const isDesktop = Boolean(desktop?.isDesktop);

/**
 * Copy a secret to the clipboard and clear it after `seconds` (if the clipboard still
 * holds the same value). Clearing is guaranteed on desktop; on the web it only happens
 * when the browser already granted clipboard-read permission.
 * @returns {Promise<boolean>} whether auto-clear is scheduled
 */
export async function copySecret(text, seconds = 30) {
    if (isDesktop) {
        await desktop.copySecret(text, seconds);
        return seconds > 0;
    }
    await navigator.clipboard.writeText(text);
    if (seconds <= 0) return false;
    try {
        const perm = await navigator.permissions.query({ name: 'clipboard-read' });
        if (perm.state !== 'granted') return false;
        setTimeout(async () => {
            try {
                if ((await navigator.clipboard.readText()) === text) await navigator.clipboard.writeText('');
            } catch { /* ignore */ }
        }, seconds * 1000);
        return true;
    } catch {
        return false;
    }
}

/** Copy non-secret text (usernames, URLs). */
export async function copyText(text) {
    if (isDesktop) return desktop.copySecret(text, 0);
    return navigator.clipboard.writeText(text);
}

/** Open an external http(s) link in the default browser. */
export function openExternal(url) {
    if (!/^https?:\/\//i.test(url)) return;
    window.open(url, '_blank', 'noopener,noreferrer');
}

/** Subscribe to OS lock / sleep events (desktop only). Returns an unsubscribe fn. */
export function onSystemLock(cb) {
    return isDesktop ? desktop.onSystemLock(cb) : () => {};
}

/** Desktop auto-update bridge, or null on the web. */
export const updates = isDesktop && desktop.updates ? desktop.updates : null;

/** Trigger a file download for generated content. */
export function downloadFile(filename, content, type = 'text/plain') {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const shortcutKey = navigator.platform?.toLowerCase().includes('mac') ? '⌘' : 'Ctrl';
