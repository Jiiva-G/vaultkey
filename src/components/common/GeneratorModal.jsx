import { useState } from 'react';
import { Copy, RefreshCw, Check } from 'lucide-react';
import Modal from './Modal';
import { StrengthMeter } from './ui';
import { generatePassword, DEFAULT_GENERATOR_OPTIONS } from '../../lib/passwords';
import { copySecret } from '../../lib/platform';
import { useSettings } from '../../contexts/SettingsContext';
import { useToast } from '../../contexts/ToastContext';

const OPTION_LABELS = [
    ['upper', 'Uppercase', 'A–Z'],
    ['lower', 'Lowercase', 'a–z'],
    ['digits', 'Numbers', '0–9'],
    ['symbols', 'Symbols', '!@#$'],
    ['avoidAmbiguous', 'Avoid look-alikes', 'O 0 I l 1'],
];

/**
 * Password generator. When `onUse` is given, shows "Use password" to fill a form field.
 */
export default function GeneratorModal({ onClose, onUse }) {
    const [opts, setOptsState] = useState(() => {
        try { return { ...DEFAULT_GENERATOR_OPTIONS, ...JSON.parse(localStorage.getItem('pm.generator') || '{}') }; }
        catch { return DEFAULT_GENERATOR_OPTIONS; }
    });
    const [password, setPassword] = useState(() => generatePassword(opts));
    const [copied, setCopied] = useState(false);
    const { settings } = useSettings();
    const toast = useToast();

    const regenerate = (o = opts) => {
        setPassword(generatePassword(o));
        setCopied(false);
    };

    /** Update options, remember them, and generate a fresh password. */
    const setOpts = (updater) => {
        const next = updater(opts);
        setOptsState(next);
        regenerate(next);
        try { localStorage.setItem('pm.generator', JSON.stringify(next)); } catch { /* ignore */ }
    };

    const anySet = opts.upper || opts.lower || opts.digits || opts.symbols;

    const handleCopy = async () => {
        if (!password) return;
        let clears;
        try {
            clears = await copySecret(password, settings.clipboardClearSeconds);
        } catch {
            toast.error("Couldn't access the clipboard. Click inside the window and try again.");
            return;
        }
        setCopied(true);
        toast.success(clears ? `Copied. Clipboard clears in ${settings.clipboardClearSeconds}s` : 'Copied to clipboard');
        setTimeout(() => setCopied(false), 1600);
    };

    return (
        <Modal
            title="Password generator"
            description="Create a strong, random password."
            onClose={onClose}
            footer={
                onUse ? (
                    <>
                        <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
                        <button className="btn btn-primary" disabled={!password} onClick={() => { onUse(password); onClose(); }}>
                            Use password
                        </button>
                    </>
                ) : (
                    <>
                        <button className="btn btn-ghost" onClick={onClose}>Close</button>
                        <button className="btn btn-primary" disabled={!password} onClick={handleCopy}>
                            {copied ? <Check size={16} /> : <Copy size={16} />} Copy password
                        </button>
                    </>
                )
            }
        >
            <div className="gen-output">
                <code className="mono gen-password" aria-live="polite">
                    {anySet ? password : 'Select at least one character type'}
                </code>
                <div className="gen-actions">
                    <button className="icon-btn" onClick={() => regenerate()} title="Generate another" aria-label="Generate another">
                        <RefreshCw size={18} />
                    </button>
                    <button className="icon-btn" onClick={handleCopy} title="Copy" aria-label="Copy password" disabled={!password}>
                        {copied ? <Check size={18} className="text-success" /> : <Copy size={18} />}
                    </button>
                </div>
            </div>
            <StrengthMeter password={password} />

            <div className="field mt-4">
                <div className="field-head">
                    <label htmlFor="gen-length">Length</label>
                    <span className="badge">{opts.length} characters</span>
                </div>
                <input
                    id="gen-length"
                    type="range"
                    min="8"
                    max="64"
                    value={opts.length}
                    onChange={e => setOpts(o => ({ ...o, length: Number(e.target.value) }))}
                    className="range"
                />
            </div>

            <div className="toggle-list">
                {OPTION_LABELS.map(([key, label, sample]) => (
                    <label key={key} className="toggle-row">
                        <span>
                            {label} <span className="text-3 mono">{sample}</span>
                        </span>
                        <input
                            type="checkbox"
                            className="switch"
                            checked={opts[key]}
                            onChange={e => setOpts(o => ({ ...o, [key]: e.target.checked }))}
                        />
                    </label>
                ))}
            </div>
        </Modal>
    );
}
