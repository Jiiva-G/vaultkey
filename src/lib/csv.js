/**
 * Minimal RFC 4180 CSV parser + mapper for password exports from
 * Chrome / Edge / Firefox / Bitwarden / 1Password / this app.
 */

export function parseCSV(text) {
    const rows = [];
    let row = [];
    let field = '';
    let inQuotes = false;
    const s = text.replace(/^\uFEFF/, '');

    for (let i = 0; i < s.length; i++) {
        const c = s[i];
        if (inQuotes) {
            if (c === '"') {
                if (s[i + 1] === '"') { field += '"'; i++; }
                else inQuotes = false;
            } else {
                field += c;
            }
        } else if (c === '"') {
            inQuotes = true;
        } else if (c === ',') {
            row.push(field); field = '';
        } else if (c === '\n' || c === '\r') {
            if (c === '\r' && s[i + 1] === '\n') i++;
            row.push(field); field = '';
            if (row.some(v => v !== '')) rows.push(row);
            row = [];
        } else {
            field += c;
        }
    }
    row.push(field);
    if (row.some(v => v !== '')) rows.push(row);
    return rows;
}

const COLUMN_ALIASES = {
    site: ['name', 'title', 'site', 'website name', 'account'],
    url: ['url', 'login_uri', 'website', 'web site', 'uri', 'login url'],
    username: ['username', 'login_username', 'user', 'email', 'login', 'user name'],
    password: ['password', 'login_password', 'pass'],
    notes: ['notes', 'note', 'extra', 'comments'],
    category: ['category', 'folder', 'grouping', 'group', 'type'],
};

/**
 * Convert CSV text into entry objects ready for VaultContext.addEntries().
 * @returns {{ entries: object[], skipped: number }}
 */
export function csvToEntries(text) {
    const rows = parseCSV(text);
    if (rows.length < 2) throw new Error('The file has no password rows.');

    const header = rows[0].map(h => h.trim().toLowerCase());
    const index = {};
    for (const [key, aliases] of Object.entries(COLUMN_ALIASES)) {
        index[key] = header.findIndex(h => aliases.includes(h));
    }
    if (index.password === -1) {
        throw new Error('Could not find a "password" column. Export your passwords as CSV from your browser or password manager and try again.');
    }

    const entries = [];
    let skipped = 0;
    for (const r of rows.slice(1)) {
        const get = key => (index[key] >= 0 ? (r[index[key]] || '').trim() : '');
        const password = index.password >= 0 ? r[index.password] || '' : '';
        if (!password) { skipped++; continue; }
        const url = get('url');
        let site = get('site');
        if (!site && url) {
            try { site = new URL(url).hostname.replace(/^www\./, ''); } catch { site = url; }
        }
        entries.push({
            site: site || 'Imported item',
            url,
            username: get('username'),
            password,
            notes: get('notes'),
            category: get('category') || 'General',
        });
    }
    return { entries, skipped };
}

/** Escape a value for CSV output. */
export function csvCell(value = '') {
    return `"${String(value).replace(/"/g, '""')}"`;
}
