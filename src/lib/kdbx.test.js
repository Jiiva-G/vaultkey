import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import * as kdbxweb from 'kdbxweb';
import { readKdbx, ensureArgon2 } from './kdbx';

// Everything here is generated in memory with made-up data; no real database is used
// and no .kdbx file is written to disk.
const TEST_PASSWORD = 'correct horse battery staple (test only)';

function addEntry(db, group, fields) {
    const entry = db.createEntry(group);
    for (const [name, value] of Object.entries(fields)) {
        const protect = name === 'Password' || name === 'TOTP';
        entry.fields.set(name, protect ? kdbxweb.ProtectedValue.fromString(value) : value);
    }
    return entry;
}

/** Build a small KDBX 4 database the way Passbolt/KeePassXC would lay it out. */
async function makeTestDb({ kdf = kdbxweb.Consts.KdfId.Argon2id, password = TEST_PASSWORD, keyFile = null } = {}) {
    ensureArgon2();
    const credentials = new kdbxweb.Credentials(password ? kdbxweb.ProtectedValue.fromString(password) : null, keyFile);
    const db = kdbxweb.Kdbx.create(credentials, 'Passbolt export');
    db.setKdf(kdf);
    const root = db.getDefaultGroup();

    addEntry(db, root, { Title: 'GitHub', UserName: 'alice', Password: 'gh-Pa55!', URL: 'https://github.com/login', Notes: 'personal account' });

    const work = db.createGroup(root, 'Work');
    const infra = db.createGroup(work, 'Infra');
    addEntry(db, infra, { Title: '', UserName: 'ops', Password: 'infra-secret', URL: 'https://www.example.com/admin', TOTP: 'otpauth://totp/test?secret=JBSWY3DPEHPK3PXP' });
    addEntry(db, work, { Title: 'Shared note', Notes: 'no password here' });

    const binned = addEntry(db, work, { Title: 'Old login', UserName: 'bob', Password: 'deleted-one' });
    db.createRecycleBin();
    db.remove(binned);

    return db.save();
}

describe('readKdbx', () => {
    let data;
    beforeAll(async () => { data = await makeTestDb(); });
    afterEach(() => vi.restoreAllMocks());

    it('maps entries, folders and custom fields to vault items', async () => {
        const res = await readKdbx(data, TEST_PASSWORD);
        expect(res.total).toBe(4);
        expect(res.skipped).toEqual({ recycleBin: 1, noPassword: 1 });
        expect(res.groups).toEqual(['General', 'Work / Infra']);
        expect(res.entries).toHaveLength(2);

        const gh = res.entries.find(e => e.site === 'GitHub');
        expect(gh).toEqual({
            site: 'GitHub', username: 'alice', password: 'gh-Pa55!',
            url: 'https://github.com/login', notes: 'personal account', category: 'General',
        });

        const infra = res.entries.find(e => e.username === 'ops');
        expect(infra.site).toBe('example.com'); // falls back to the URL host when the title is empty
        expect(infra.category).toBe('Work / Infra');
        expect(infra.password).toBe('infra-secret');
        expect(infra.notes).toBe('TOTP: otpauth://totp/test?secret=JBSWY3DPEHPK3PXP');
    });

    it('rejects a wrong password with a friendly message', async () => {
        await expect(readKdbx(data, 'wrong password')).rejects.toThrow(/wrong password or key file/i);
    });

    it('rejects files that are not KeePass databases', async () => {
        const notKdbx = new TextEncoder().encode('name,password\nx,y\n').buffer;
        await expect(readKdbx(notKdbx, TEST_PASSWORD)).rejects.toThrow(/not a KeePass/i);
        await expect(readKdbx(new ArrayBuffer(0), TEST_PASSWORD)).rejects.toThrow(/empty/i);
    });

    it('supports Argon2d databases', async () => {
        const argon2d = await makeTestDb({ kdf: kdbxweb.Consts.KdfId.Argon2d });
        const res = await readKdbx(argon2d, TEST_PASSWORD);
        expect(res.entries).toHaveLength(2);
    });

    it('supports databases protected by password + key file', async () => {
        const keyFile = await kdbxweb.Credentials.createRandomKeyFile(2);
        const db = await makeTestDb({ keyFile });
        await expect(readKdbx(db, TEST_PASSWORD)).rejects.toThrow(/wrong password or key file/i);
        const res = await readKdbx(db, TEST_PASSWORD, keyFile.buffer.slice(keyFile.byteOffset, keyFile.byteOffset + keyFile.byteLength));
        expect(res.entries).toHaveLength(2);
    });

    it('never writes to the console, on success or failure', async () => {
        const spies = ['log', 'info', 'warn', 'error', 'debug'].map(m => vi.spyOn(console, m).mockImplementation(() => {}));
        await readKdbx(data, TEST_PASSWORD);
        await readKdbx(data, 'wrong password').catch(() => {});
        for (const spy of spies) expect(spy).not.toHaveBeenCalled();
    });
});
