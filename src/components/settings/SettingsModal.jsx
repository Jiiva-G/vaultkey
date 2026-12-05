import { useState, useRef, useEffect } from 'react';
import {
    SlidersHorizontal, ShieldCheck, ArrowLeftRight, UserRound, Info,
    Upload, Download, FileText, AlertTriangle, AlertCircle, CheckCircle2, Monitor, Sun, Moon,
} from 'lucide-react';
import Modal from '../common/Modal';
import RecoveryKeyPanel from '../common/RecoveryKeyPanel';
import KdbxImport from './KdbxImport';
import { Field, PasswordInput, Alert, Spinner, StrengthMeter } from '../common/ui';
import { useAuth } from '../../contexts/AuthContext';
import { useVault } from '../../contexts/VaultContext';
import { useToast } from '../../contexts/ToastContext';
import { useSettings } from '../../contexts/SettingsContext';
import { csvToEntries } from '../../lib/csv';
import { downloadFile, isDesktop, desktop } from '../../lib/platform';
import { useUpdates } from '../../lib/useUpdates';

const TABS = [
    ['general', 'General', SlidersHorizontal],
    ['security', 'Security', ShieldCheck],
    ['data', 'Import & export', ArrowLeftRight],
    ['account', 'Account', UserRound],
    ['about', 'About', Info],
];

const today = () => new Date().toISOString().slice(0, 10);

function GeneralTab() {
    const { settings, updateSettings } = useSettings();
    const themes = [['system', 'System', Monitor], ['light', 'Light', Sun], ['dark', 'Dark', Moon]];
    return (
        <div className="settings-section">
            <h3>Appearance</h3>
            <div className="segmented" role="radiogroup" aria-label="Theme">
                {themes.map(([value, label, Icon]) => (
                    <button key={value} role="radio" aria-checked={settings.theme === value} className={settings.theme === value ? 'on' : ''} onClick={() => updateSettings({ theme: value })}>
                        <Icon size={15} /> {label}
                    </button>
                ))}
            </div>

            <h3 className="mt-6">Auto-lock</h3>
            <Field label="Lock the vault after inactivity" htmlFor="s-lock" hint={isDesktop ? 'The vault also locks when Windows locks or goes to sleep.' : 'Reloading or closing the tab always locks the vault.'}>
                <select id="s-lock" className="input" value={settings.autoLockMinutes} onChange={e => updateSettings({ autoLockMinutes: Number(e.target.value) })}>
                    <option value={1}>1 minute</option>
                    <option value={5}>5 minutes</option>
                    <option value={15}>15 minutes</option>
                    <option value={30}>30 minutes</option>
                    <option value={60}>1 hour</option>
                    <option value={0}>Never</option>
                </select>
            </Field>

            <h3 className="mt-6">Clipboard</h3>
            <Field label="Clear copied passwords after" htmlFor="s-clip" hint={isDesktop ? undefined : 'In the browser, clearing works only if clipboard access was allowed.'}>
                <select id="s-clip" className="input" value={settings.clipboardClearSeconds} onChange={e => updateSettings({ clipboardClearSeconds: Number(e.target.value) })}>
                    <option value={15}>15 seconds</option>
                    <option value={30}>30 seconds</option>
                    <option value={60}>1 minute</option>
                    <option value={120}>2 minutes</option>
                    <option value={0}>Never</option>
                </select>
            </Field>
        </div>
    );
}

function SecurityTab() {
    const { currentUser, changeMasterPassword } = useAuth();
    const [current, setCurrent] = useState('');
    const [next, setNext] = useState('');
    const [confirm, setConfirm] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const [newKey, setNewKey] = useState('');

    if (newKey) {
        return (
            <div className="settings-section">
                <Alert type="success" icon={CheckCircle2}><strong>Master password changed.</strong> Your vault was re-encrypted. Your old recovery key no longer works. Save this new one.</Alert>
                <RecoveryKeyPanel recoveryKey={newKey} email={currentUser?.email} onDone={() => setNewKey('')} doneLabel="Done" />
            </div>
        );
    }

    const submit = async (e) => {
        e.preventDefault();
        if (next !== confirm) return setError('New passwords do not match.');
        setError('');
        setLoading(true);
        try {
            const res = await changeMasterPassword(current, next);
            setCurrent(''); setNext(''); setConfirm('');
            setNewKey(res.newRecoveryKey);
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    return (
        <form className="settings-section form-stack" onSubmit={submit}>
            <h3>Change master password</h3>
            <p className="text-2 small">Your whole vault is re-encrypted with the new password and you'll get a new recovery key.</p>
            {error && <Alert type="error" icon={AlertCircle}>{error}</Alert>}
            <Field label="Current master password" htmlFor="cp-cur">
                <PasswordInput id="cp-cur" value={current} onChange={e => setCurrent(e.target.value)} autoComplete="current-password" required />
            </Field>
            <Field label="New master password" htmlFor="cp-new" hint="At least 12 characters, with 3 of: uppercase, lowercase, numbers, symbols.">
                <PasswordInput id="cp-new" value={next} onChange={e => setNext(e.target.value)} autoComplete="new-password" required />
                {next && <StrengthMeter password={next} />}
            </Field>
            <Field label="Confirm new password" htmlFor="cp-conf">
                <PasswordInput id="cp-conf" value={confirm} onChange={e => setConfirm(e.target.value)} autoComplete="new-password" required />
            </Field>
            <div>
                <button className="btn btn-primary" disabled={loading}>
                    {loading && <Spinner size={16} />} {loading ? 'Re-encrypting vault…' : 'Change master password'}
                </button>
            </div>
        </form>
    );
}

function DataTab() {
    const { importVault, exportVault, exportVaultCSV, addEntries, entries } = useVault();
    const toast = useToast();
    const fileRef = useRef(null);
    const [busy, setBusy] = useState(false);
    const [result, setResult] = useState(null);
    const [confirmCsv, setConfirmCsv] = useState(false);

    const handleFile = async (e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        setBusy(true);
        setResult(null);
        try {
            const text = await file.text();
            if (file.name.toLowerCase().endsWith('.json')) {
                const added = await importVault(text);
                setResult({ type: 'success', text: `Restored ${added} item${added === 1 ? '' : 's'} from backup.` });
            } else {
                const { entries: parsed, skipped } = csvToEntries(text);
                const added = await addEntries(parsed);
                const dupes = parsed.length - added;
                setResult({
                    type: 'success',
                    text: `Imported ${added} item${added === 1 ? '' : 's'}.` +
                        (dupes ? ` ${dupes} duplicate${dupes === 1 ? '' : 's'} skipped.` : '') +
                        (skipped ? ` ${skipped} row${skipped === 1 ? '' : 's'} without a password skipped.` : '') +
                        ' Delete the CSV file now, because it is not encrypted.',
                });
            }
        } catch (err) {
            setResult({ type: 'error', text: err.message });
        } finally {
            setBusy(false);
        }
    };

    const doExportJSON = async () => {
        try {
            downloadFile(`PassManager-backup-${today()}.json`, await exportVault(), 'application/json');
            toast.success('Encrypted backup saved');
        } catch (err) {
            toast.error(err.message);
        }
    };

    const doExportCSV = () => {
        downloadFile(`PassManager-export-${today()}.csv`, exportVaultCSV(), 'text/csv');
        setConfirmCsv(false);
        toast.info('CSV exported. Delete it when you are done');
    };

    return (
        <div className="settings-section">
            <h3>Import</h3>
            <p className="text-2 small">
                Bring passwords from Chrome, Edge, Firefox, Bitwarden, 1Password or LastPass (CSV), restore a PassManager backup (JSON), or import a KeePass database (.kdbx, e.g. a Passbolt export).
            </p>
            {result && <Alert type={result.type} icon={result.type === 'error' ? AlertCircle : CheckCircle2}>{result.text}</Alert>}
            <input ref={fileRef} type="file" accept=".csv,.json,text/csv,application/json" hidden onChange={handleFile} />
            <button className="btn btn-secondary" onClick={() => fileRef.current?.click()} disabled={busy}>
                {busy ? <Spinner size={16} /> : <Upload size={16} />} {busy ? 'Importing…' : 'Choose file to import'}
            </button>
            <KdbxImport />

            <h3 className="mt-6">Export</h3>
            <div className="export-grid">
                <button className="export-card" onClick={doExportJSON} disabled={!entries.length}>
                    <ShieldCheck size={20} className="text-success" />
                    <strong>Encrypted backup</strong>
                    <span>JSON file you can restore later. Safe to store anywhere.</span>
                </button>
                <button className="export-card" onClick={() => setConfirmCsv(true)} disabled={!entries.length}>
                    <FileText size={20} className="text-warning" />
                    <strong>Readable CSV</strong>
                    <span>Unencrypted. Use it only to move to another app.</span>
                </button>
            </div>
            {confirmCsv && (
                <Alert type="warning" icon={AlertTriangle}>
                    <strong>Your passwords will be saved as plain text.</strong> Anyone who opens the file can read them.
                    <div className="btn-row mt-2">
                        <button className="btn btn-ghost btn-sm" onClick={() => setConfirmCsv(false)}>Cancel</button>
                        <button className="btn btn-danger btn-sm" onClick={doExportCSV}><Download size={14} /> Export anyway</button>
                    </div>
                </Alert>
            )}
        </div>
    );
}

function AccountTab({ onClose }) {
    const { currentUser, deleteAccount, displayName } = useAuth();
    const { entries } = useVault();
    const toast = useToast();
    const [confirming, setConfirming] = useState(false);
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    const submit = async (e) => {
        e.preventDefault();
        setLoading(true);
        setError('');
        try {
            await deleteAccount(password);
            toast.success('Your account was deleted');
            onClose();
        } catch (err) {
            setError(err.message);
            setLoading(false);
        }
    };

    const created = currentUser?.metadata?.creationTime ? new Date(currentUser.metadata.creationTime).toLocaleDateString(undefined, { dateStyle: 'long' }) : '—';

    return (
        <div className="settings-section">
            <dl className="info-list">
                <div><dt>Name</dt><dd>{displayName}</dd></div>
                <div><dt>Email</dt><dd>{currentUser?.email}</dd></div>
                <div><dt>Items in vault</dt><dd>{entries.length}</dd></div>
                <div><dt>Member since</dt><dd>{created}</dd></div>
            </dl>

            <div className="danger-zone">
                <h3><AlertTriangle size={16} /> Delete account</h3>
                <p className="text-2 small">Permanently deletes your account and every item in your vault. This can't be undone.</p>
                {!confirming ? (
                    <button className="btn btn-danger-outline" onClick={() => setConfirming(true)}>Delete account…</button>
                ) : (
                    <form onSubmit={submit} className="form-stack">
                        {error && <Alert type="error" icon={AlertCircle}>{error}</Alert>}
                        <Field label="Enter your master password to confirm" htmlFor="del-pw">
                            <PasswordInput id="del-pw" value={password} onChange={e => setPassword(e.target.value)} autoComplete="current-password" required autoFocus />
                        </Field>
                        <div className="btn-row">
                            <button type="button" className="btn btn-ghost" onClick={() => { setConfirming(false); setPassword(''); setError(''); }}>Cancel</button>
                            <button className="btn btn-danger" disabled={loading || !password}>{loading ? 'Deleting…' : 'Permanently delete'}</button>
                        </div>
                    </form>
                )}
            </div>
        </div>
    );
}

const UPDATE_LABELS = {
    idle: '',
    checking: 'Checking for updates…',
    'up-to-date': "You're on the latest version",
    error: "Couldn't check for updates. Try again later.",
};

function UpdateRow() {
    const u = useUpdates();
    if (!u.supported) return null;
    const label = u.status === 'downloading'
        ? `Downloading version ${u.version}${u.percent ? ` (${u.percent}%)` : ''}…`
        : u.status === 'ready' ? `Version ${u.version} is ready to install` : UPDATE_LABELS[u.status] || '';
    return (
        <div className="update-row mt-4">
            <span className="text-2 small" aria-live="polite">{label}</span>
            {u.status === 'ready' ? (
                <button className="btn btn-primary btn-sm" onClick={u.install}>Restart to update</button>
            ) : (
                <button className="btn btn-secondary btn-sm" onClick={u.check} disabled={u.status === 'checking' || u.status === 'downloading'}>
                    Check for updates
                </button>
            )}
        </div>
    );
}

function AboutTab() {
    const [version, setVersion] = useState(__APP_VERSION__);
    useEffect(() => { if (isDesktop) desktop.getVersion().then(setVersion).catch(() => {}); }, []);
    return (
        <div className="settings-section">
            <dl className="info-list">
                <div><dt>Version</dt><dd>{version}</dd></div>
                <div><dt>Platform</dt><dd>{isDesktop ? 'Windows desktop app' : 'Web app'}</dd></div>
                <div><dt>Encryption</dt><dd>AES-256-GCM</dd></div>
                <div><dt>Key derivation</dt><dd>PBKDF2-SHA256, 100,000 iterations</dd></div>
            </dl>
            <UpdateRow />
            <p className="text-2 small mt-4">
                Your vault is encrypted and decrypted on this device. Only encrypted data is synced to the cloud, and your master password is never stored.
            </p>
        </div>
    );
}

export default function SettingsModal({ onClose, initialTab = 'general' }) {
    const [tab, setTab] = useState(initialTab);
    const current = TABS.find(t => t[0] === tab);

    return (
        <Modal title="Settings" onClose={onClose} size="lg">
            <div className="settings-layout">
                <nav className="settings-nav" aria-label="Settings sections">
                    {TABS.map(([id, label, Icon]) => (
                        <button key={id} className={`nav-item ${tab === id ? 'active' : ''}`} onClick={() => setTab(id)} aria-current={tab === id ? 'page' : undefined}>
                            <Icon size={16} className="nav-icon" /> <span className="nav-label">{label}</span>
                        </button>
                    ))}
                </nav>
                <div className="settings-content" aria-label={current[1]}>
                    {tab === 'general' && <GeneralTab />}
                    {tab === 'security' && <SecurityTab />}
                    {tab === 'data' && <DataTab />}
                    {tab === 'account' && <AccountTab onClose={onClose} />}
                    {tab === 'about' && <AboutTab />}
                </div>
            </div>
        </Modal>
    );
}
