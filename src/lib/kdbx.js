/**
 * KeePass (.kdbx) import.
 *
 * The file is decrypted in memory with the password (and optional key file) the user types
 * into the app. Nothing is written to disk and nothing is logged: callers get plain entry
 * objects for VaultContext.addEntries(), which encrypts them with the vault key like any
 * manually added item. Loaded lazily (see KdbxImport) so kdbxweb and the Argon2 WebAssembly
 * module are only downloaded when someone actually imports a KeePass file.
 */
import * as kdbxweb from 'kdbxweb';
import { argon2d, argon2id } from 'hash-wasm';

const ARGON2_ID = 2; // kdbxweb Argon2 type: 0 = Argon2d, 2 = Argon2id
const ARGON2_VERSION_13 = 0x13;
const STANDARD_FIELDS = new Set(['Title', 'UserName', 'Password', 'URL', 'Notes']);
export const MAX_KDBX_BYTES = 50 * 1024 * 1024;

let argon2Installed = false;

/** KDBX 4 files use Argon2; kdbxweb needs an implementation plugged in (hash-wasm, WebAssembly). */
export function ensureArgon2() {
    if (argon2Installed) return;
    kdbxweb.CryptoEngine.setArgon2Impl(async (password, salt, memory, iterations, length, parallelism, type, version) => {
        if (version !== ARGON2_VERSION_13) {
            throw new kdbxweb.KdbxError(kdbxweb.Consts.ErrorCodes.Unsupported, 'Argon2 v1.0');
        }
        const options = {
            password: new Uint8Array(password),
            salt: new Uint8Array(salt),
            iterations,
            parallelism,
            memorySize: memory, // kdbxweb passes KiB, which is what hash-wasm expects
            hashLength: length,
            outputType: 'binary',
        };
        const out = type === ARGON2_ID ? await argon2id(options) : await argon2d(options);
        return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength);
    });
    argon2Installed = true;
}

function fieldText(value) {
    if (value == null) return '';
    if (value instanceof kdbxweb.ProtectedValue) return value.getText();
    return String(value);
}

function siteFromUrl(url) {
    try {
        return new URL(url).hostname.replace(/^www\./, '');
    } catch {
        return '';
    }
}

/** Map one KeePass entry to a vault item. Custom fields are kept in the notes. */
function toVaultItem(entry, groupPath) {
    const get = name => fieldText(entry.fields.get(name));
    const url = get('URL').trim();
    const extras = [];
    for (const [name, value] of entry.fields) {
        if (STANDARD_FIELDS.has(name)) continue;
        const text = fieldText(value);
        if (text) extras.push(`${name}: ${text}`);
    }
    return {
        site: get('Title').trim() || siteFromUrl(url) || 'Imported item',
        username: get('UserName').trim(),
        password: get('Password'),
        url,
        notes: [get('Notes'), extras.join('\n')].filter(Boolean).join('\n\n'),
        category: groupPath.join(' / ') || 'General',
    };
}

function friendlyError(err) {
    const codes = kdbxweb.Consts.ErrorCodes;
    switch (err?.code) {
        case codes.InvalidKey:
            return new Error('Wrong password or key file. Check both and try again.');
        case codes.BadSignature:
        case codes.InvalidVersion:
            return new Error('This is not a KeePass (.kdbx) database.');
        case codes.FileCorrupt:
            return new Error('This KeePass file is damaged and could not be read.');
        case codes.Unsupported:
            return new Error('This KeePass file uses a feature that is not supported (for example a hardware key or an old Argon2 version).');
        default:
            return new Error('The KeePass file could not be opened.');
    }
}

/**
 * Decrypt a .kdbx file and map its entries to vault items.
 * Entries in the recycle bin and entries without a password are skipped and counted.
 * @param {ArrayBuffer} data      the .kdbx file contents
 * @param {string} password       the database's master password
 * @param {ArrayBuffer|null} keyFile  optional key file contents
 * @returns {Promise<{ entries: object[], total: number, groups: string[],
 *           skipped: { recycleBin: number, noPassword: number }, attachments: number }>}
 */
export async function readKdbx(data, password, keyFile = null) {
    if (!data || data.byteLength === 0) throw new Error('The file is empty.');
    if (data.byteLength > MAX_KDBX_BYTES) throw new Error('The file is too large to import (limit 50 MB).');
    ensureArgon2();

    let db;
    try {
        const credentials = new kdbxweb.Credentials(
            password ? kdbxweb.ProtectedValue.fromString(password) : null,
            keyFile,
        );
        db = await kdbxweb.Kdbx.load(data, credentials);
    } catch (err) {
        throw friendlyError(err);
    }

    const binUuid = db.meta.recycleBinEnabled ? db.meta.recycleBinUuid : null;
    const entries = [];
    const groups = new Set();
    const skipped = { recycleBin: 0, noPassword: 0 };
    let total = 0;
    let attachments = 0;

    const walk = (group, path, inBin) => {
        for (const entry of group.entries) {
            total++;
            if (inBin) { skipped.recycleBin++; continue; }
            const item = toVaultItem(entry, path);
            if (!item.password) { skipped.noPassword++; continue; }
            attachments += entry.binaries.size;
            groups.add(item.category);
            entries.push(item);
        }
        for (const sub of group.groups) {
            walk(sub, [...path, sub.name || 'Untitled'], inBin || Boolean(binUuid && sub.uuid.equals(binUuid)));
        }
    };
    // The root group is the database itself, so it is not part of the folder path.
    walk(db.getDefaultGroup(), [], false);

    return { entries, total, groups: [...groups].sort(), skipped, attachments };
}
