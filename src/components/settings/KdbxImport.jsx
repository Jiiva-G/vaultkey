import { useRef, useState } from 'react';
import { KeyRound, Upload, AlertCircle, CheckCircle2, Info } from 'lucide-react';
import { Field, PasswordInput, Alert, Spinner } from '../common/ui';
import { useVault } from '../../contexts/VaultContext';
import { planImport } from '../../lib/entries';

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/**
 * "Import from KeePass (.kdbx)": pick file → enter its password → preview counts → import.
 * The file is decrypted in memory only. Decrypted items live in component state until the
 * import finishes or is cancelled, then they are dropped; the vault encrypts them on save.
 */
export default function KdbxImport() {
    const { entries: existing, addEntries } = useVault();
    const fileRef = useRef(null);
    const keyRef = useRef(null);
    const [file, setFile] = useState(null); // { name, data: ArrayBuffer }
    const [keyFile, setKeyFile] = useState(null); // { name, data: ArrayBuffer }
    const [password, setPassword] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [preview, setPreview] = useState(null);
    const [done, setDone] = useState('');

    const reset = () => {
        setFile(null);
        setKeyFile(null);
        setPassword('');
        setPreview(null);
        setError('');
        setBusy(false);
    };

    const pickFile = async (e, setter) => {
        const f = e.target.files?.[0];
        e.target.value = '';
        if (!f) return;
        setter({ name: f.name, data: await f.arrayBuffer() });
        setError('');
    };

    const unlock = async (e) => {
        e.preventDefault();
        setBusy(true);
        setError('');
        try {
            const { readKdbx } = await import('../../lib/kdbx');
            const parsed = await readKdbx(file.data, password, keyFile?.data || null);
            const { fresh, duplicates } = planImport(existing, parsed.entries);
            setPreview({ ...parsed, fresh, duplicates });
            setFile(null); // the encrypted file and key file are no longer needed
            setKeyFile(null);
        } catch (err) {
            setError(err.message);
        } finally {
            setPassword('');
            setBusy(false);
        }
    };

    const confirmImport = async () => {
        setBusy(true);
        setError('');
        try {
            const added = await addEntries(preview.fresh);
            setDone(`Imported ${plural(added, 'item')} from KeePass.`);
            reset();
        } catch (err) {
            setError(err.message);
            setBusy(false);
        }
    };

    if (preview) {
        const { total, fresh, duplicates, skipped, groups, attachments } = preview;
        const rows = [
            ['Entries in file', total],
            ['Will be imported', fresh.length],
            ['Already in your vault (skipped)', duplicates],
            ['In the recycle bin (skipped)', skipped.recycleBin],
            ['Without a password (skipped)', skipped.noPassword],
        ];
        return (
            <div className="kdbx-import form-stack">
                <h4><KeyRound size={16} /> KeePass import preview</h4>
                <dl className="import-stats">
                    {rows.map(([label, n]) => (
                        <div key={label}><dt>{label}</dt><dd>{n}</dd></div>
                    ))}
                </dl>
                {groups.length > 0 && (
                    <p className="text-2 small">
                        Folders become categories: {groups.slice(0, 8).join(', ')}{groups.length > 8 ? ` and ${groups.length - 8} more` : ''}.
                    </p>
                )}
                {attachments > 0 && (
                    <Alert type="info" icon={Info}>{plural(attachments, 'file attachment')} will not be imported. Custom fields are added to each item's notes.</Alert>
                )}
                {error && <Alert type="error" icon={AlertCircle}>{error}</Alert>}
                <div className="btn-row">
                    <button className="btn btn-ghost" onClick={reset} disabled={busy}>Cancel</button>
                    <button className="btn btn-primary" onClick={confirmImport} disabled={busy || fresh.length === 0}>
                        {busy && <Spinner size={16} />} {fresh.length === 0 ? 'Nothing new to import' : `Import ${plural(fresh.length, 'item')}`}
                    </button>
                </div>
            </div>
        );
    }

    if (file) {
        return (
            <form className="kdbx-import form-stack" onSubmit={unlock}>
                <h4><KeyRound size={16} /> Unlock {file.name}</h4>
                <p className="text-2 small">The file is decrypted on this device. Its password is not saved or sent anywhere.</p>
                {error && <Alert type="error" icon={AlertCircle}>{error}</Alert>}
                <Field label="KeePass master password" htmlFor="kdbx-pw">
                    <PasswordInput id="kdbx-pw" value={password} onChange={e => setPassword(e.target.value)} autoComplete="off" autoFocus />
                </Field>
                <Field label="Key file (optional)" htmlFor="kdbx-key" hint="Only if your database also uses a key file.">
                    <input ref={keyRef} id="kdbx-key" type="file" hidden onChange={e => pickFile(e, setKeyFile)} />
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => keyRef.current?.click()} disabled={busy}>
                        {keyFile ? keyFile.name : 'Choose key file'}
                    </button>
                </Field>
                <div className="btn-row">
                    <button type="button" className="btn btn-ghost" onClick={reset} disabled={busy}>Cancel</button>
                    <button className="btn btn-primary" disabled={busy || (!password && !keyFile)}>
                        {busy && <Spinner size={16} />} {busy ? 'Decrypting…' : 'Open and preview'}
                    </button>
                </div>
            </form>
        );
    }

    return (
        <>
            {done && <Alert type="success" icon={CheckCircle2}>{done}</Alert>}
            {error && <Alert type="error" icon={AlertCircle}>{error}</Alert>}
            <input ref={fileRef} type="file" accept=".kdbx" hidden onChange={e => { setDone(''); pickFile(e, setFile); }} />
            <button className="btn btn-secondary" onClick={() => fileRef.current?.click()}>
                <Upload size={16} /> Import from KeePass (.kdbx)
            </button>
        </>
    );
}
