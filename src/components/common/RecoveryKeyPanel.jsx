import { useState } from 'react';
import { Copy, Download, Check, AlertTriangle } from 'lucide-react';
import { Alert } from './ui';
import { copyText, downloadFile } from '../../lib/platform';
import { useToast } from '../../contexts/ToastContext';

/**
 * Shows a recovery key with copy / download and an "I saved it" confirmation.
 * Calls onDone once the user confirms.
 */
export default function RecoveryKeyPanel({ recoveryKey, email, onDone, doneLabel = 'Continue to vault' }) {
    const [saved, setSaved] = useState(false);
    const [copied, setCopied] = useState(false);
    const toast = useToast();

    const handleCopy = async () => {
        try {
            await copyText(recoveryKey);
        } catch {
            toast.error("Couldn't access the clipboard. Use Download kit instead.");
            return;
        }
        setCopied(true);
        toast.success('Recovery key copied');
        setTimeout(() => setCopied(false), 1600);
    };

    const handleDownload = () => {
        downloadFile(
            'PassManager-Recovery-Kit.txt',
            [
                'PASSMANAGER RECOVERY KIT',
                '========================',
                '',
                `Account:      ${email || ''}`,
                `Recovery key: ${recoveryKey}`,
                `Created:      ${new Date().toLocaleString()}`,
                '',
                'Keep this file somewhere safe and offline (printed, or on a USB drive).',
                'If you forget your master password, this key is the ONLY way to recover your vault.',
                'Anyone with this key and access to your email can unlock your vault.',
            ].join('\r\n')
        );
        setSaved(true);
    };

    return (
        <div className="recovery-panel">
            <div className="recovery-key mono" aria-label="Recovery key">{recoveryKey}</div>
            <div className="btn-row">
                <button className="btn btn-secondary" onClick={handleCopy}>
                    {copied ? <Check size={16} /> : <Copy size={16} />} Copy
                </button>
                <button className="btn btn-secondary" onClick={handleDownload}>
                    <Download size={16} /> Download kit
                </button>
            </div>
            <Alert type="warning" icon={AlertTriangle}>
                <strong>We can't recover this for you.</strong> Store it somewhere safe, away from this device.
            </Alert>
            <label className="check-row">
                <input type="checkbox" checked={saved} onChange={e => setSaved(e.target.checked)} />
                <span>I have saved my recovery key in a safe place</span>
            </label>
            <button className="btn btn-primary btn-lg btn-block" disabled={!saved} onClick={onDone}>
                {doneLabel}
            </button>
        </div>
    );
}
