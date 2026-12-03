/**
 * Password utilities: strength scoring, unbiased generation and vault health analysis.
 */

const COMMON = [
    'password', '123456', '12345678', 'qwerty', 'letmein', 'welcome', 'admin',
    'iloveyou', 'monkey', 'dragon', 'football', 'abc123', '111111', 'passw0rd',
];

export const STRENGTH_LABELS = ['Very weak', 'Weak', 'Fair', 'Strong', 'Very strong'];

/**
 * Score a password from 0 (very weak) to 4 (very strong).
 * Heuristic: length + character variety, with penalties for common/repetitive patterns.
 */
export function scorePassword(pw = '') {
    if (!pw) return 0;
    const lower = pw.toLowerCase();
    if (COMMON.some(c => lower.includes(c)) || /^(.)\1+$/.test(pw)) return 0;

    const variety = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/].filter(r => r.test(pw)).length;
    let score = 0;
    if (pw.length >= 8) score++;
    if (pw.length >= 12) score++;
    if (pw.length >= 16) score++;
    if (variety >= 3) score++;
    if (variety <= 1 && pw.length < 16) score = Math.min(score, 1);
    if (pw.length < 8) score = 0;
    return Math.max(0, Math.min(4, score));
}

/** Uniform random integer in [0, max) using rejection sampling (no modulo bias). */
function randomInt(max) {
    const limit = Math.floor(0x100000000 / max) * max;
    const buf = new Uint32Array(1);
    let x;
    do {
        crypto.getRandomValues(buf);
        x = buf[0];
    } while (x >= limit);
    return x % max;
}

const SETS = {
    upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
    lower: 'abcdefghijklmnopqrstuvwxyz',
    digits: '0123456789',
    symbols: '!@#$%^&*()-_=+[]{};:,.?',
};
const AMBIGUOUS = /[O0Il1|]/g;

export const DEFAULT_GENERATOR_OPTIONS = {
    length: 20,
    upper: true,
    lower: true,
    digits: true,
    symbols: true,
    avoidAmbiguous: true,
};

/**
 * Generate a random password. Guarantees at least one character from every enabled set.
 */
export function generatePassword(options = DEFAULT_GENERATOR_OPTIONS) {
    const opts = { ...DEFAULT_GENERATOR_OPTIONS, ...options };
    const pools = Object.keys(SETS)
        .filter(k => opts[k])
        .map(k => (opts.avoidAmbiguous ? SETS[k].replace(AMBIGUOUS, '') : SETS[k]));
    if (pools.length === 0) return '';

    const all = pools.join('');
    const length = Math.max(opts.length, pools.length);
    const chars = pools.map(p => p[randomInt(p.length)]);
    while (chars.length < length) chars.push(all[randomInt(all.length)]);

    // Fisher–Yates shuffle
    for (let i = chars.length - 1; i > 0; i--) {
        const j = randomInt(i + 1);
        [chars[i], chars[j]] = [chars[j], chars[i]];
    }
    return chars.join('');
}

const ONE_YEAR_MS = 365 * 24 * 60 * 60 * 1000;

/**
 * Analyse vault entries for weak, reused and old passwords.
 * @returns {{ weak: Set<string>, reused: Map<string, number>, old: Set<string>, issueIds: Set<string> }}
 *   reused maps entry id -> number of OTHER entries sharing the same password.
 */
export function analyzeHealth(entries = []) {
    const weak = new Set();
    const old = new Set();
    const reused = new Map();
    const byPassword = new Map();
    const now = Date.now();

    for (const e of entries) {
        if (!e.password) continue;
        if (scorePassword(e.password) <= 1) weak.add(e.id);
        const changed = Date.parse(e.updatedAt || e.createdAt || '');
        if (!Number.isNaN(changed) && now - changed > ONE_YEAR_MS) old.add(e.id);
        if (!byPassword.has(e.password)) byPassword.set(e.password, []);
        byPassword.get(e.password).push(e.id);
    }
    for (const ids of byPassword.values()) {
        if (ids.length > 1) ids.forEach(id => reused.set(id, ids.length - 1));
    }
    const issueIds = new Set([...weak, ...old, ...reused.keys()]);
    return { weak, reused, old, issueIds };
}

/** Stable colour index (0-7) for an item's avatar. */
export function avatarIndex(name = '') {
    let h = 0;
    for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
    return h % 8;
}

/** Best-effort hostname from a URL-ish string. */
export function hostnameOf(url = '') {
    if (!url) return '';
    try {
        return new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(url) ? url : `https://${url}`).hostname;
    } catch {
        return url;
    }
}

/** Add https:// to bare domains so links open correctly. */
export function normalizeUrl(url = '') {
    const trimmed = url.trim();
    if (!trimmed) return '';
    return /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}
