import { useState } from 'react';
import {
    Copy, Check, Eye, EyeOff, Star, Pencil, Trash2, ExternalLink, ArrowLeft,
    AlertTriangle, ShieldCheck, KeyRound,
} from 'lucide-react';
import { Avatar, StrengthMeter, Kbd } from '../common/ui';
import { copySecret, copyText, openExternal, shortcutKey } from '../../lib/platform';
import { hostnameOf, scorePassword } from '../../lib/passwords';
import { useSettings } from '../../contexts/SettingsContext';
import { useToast } from '../../contexts/ToastContext';

function formatDate(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

function CopyBtn({ onCopy, label }) {
    const [done, setDone] = useState(false);
    const toast = useToast();
    const handle = async () => {
        try {
            await onCopy();
            setDone(true);
            setTimeout(() => setDone(false), 1500);
        } catch {
            toast.error("Couldn't access the clipboard. Click inside the window and try again.");
        }
    };
    return (
        <button
            className="icon-btn"
            title={label}
            aria-label={label}
            onClick={handle}
        >
            {done ? <Check size={16} className="text-success" /> : <Copy size={16} />}
        </button>
    );
}

export default function ItemDetail({ item, health, onEdit, onDelete, onToggleFavorite, onBack, onNew, isEmptyVault }) {
    const [reveal, setReveal] = useState(false);
    const { settings } = useSettings();
    const toast = useToast();

    if (!item) {
        return (
            <section className="detail-pane detail-empty">
                <div className="empty-illus"><KeyRound size={30} /></div>
                {isEmptyVault ? (
                    <>
                        <h2>Your vault is ready</h2>
                        <p className="text-2">Add your first login. It's encrypted on this device before it's saved.</p>
                        <button className="btn btn-primary mt-4" onClick={onNew}>Add your first item</button>
                        <p className="text-3 mt-4 small">Moving from another app? Import a CSV in <b>Settings → Import &amp; export</b>.</p>
                    </>
                ) : (
                    <>
                        <h2>Select an item</h2>
                        <p className="text-2">Choose an item from the list to see its details.</p>
                        <div className="shortcut-grid mt-4">
                            <span><Kbd>{shortcutKey}+K</Kbd> Search</span>
                            <span><Kbd>{shortcutKey}+N</Kbd> New item</span>
                            <span><Kbd>↑</Kbd><Kbd>↓</Kbd> Move</span>
                            <span><Kbd>{shortcutKey}+L</Kbd> Lock</span>
                        </div>
                    </>
                )}
            </section>
        );
    }

    const host = hostnameOf(item.url);
    const weak = health.weak.has(item.id);
    const reusedCount = health.reused.get(item.id) || 0;
    const old = health.old.has(item.id);

    const copyPassword = async () => {
        const clears = await copySecret(item.password, settings.clipboardClearSeconds);
        toast.success(clears ? `Password copied. Clipboard clears in ${settings.clipboardClearSeconds}s` : 'Password copied');
    };
    const copyPlain = (value, what) => async () => {
        await copyText(value);
        toast.success(`${what} copied`);
    };

    return (
        <section className="detail-pane" aria-label={`${item.site} details`}>
            <div className="detail-toolbar">
                <button className="icon-btn only-narrow" onClick={onBack} aria-label="Back to list"><ArrowLeft size={18} /></button>
                <div className="spacer" />
                <button
                    className={`icon-btn ${item.favorite ? 'star-on' : ''}`}
                    onClick={onToggleFavorite}
                    title={item.favorite ? 'Remove from favorites' : 'Add to favorites'}
                    aria-pressed={item.favorite}
                    aria-label="Favorite"
                >
                    <Star size={18} fill={item.favorite ? 'currentColor' : 'none'} />
                </button>
                <button className="btn btn-secondary btn-sm" onClick={onEdit}><Pencil size={14} /> Edit</button>
                <button className="icon-btn danger" onClick={onDelete} title="Delete" aria-label="Delete item"><Trash2 size={17} /></button>
            </div>

            <div className="detail-scroll">
                <div className="detail-hero">
                    <Avatar name={item.site} size="xl" />
                    <div className="min-w-0">
                        <h2 className="detail-title">{item.site || 'Untitled'}</h2>
                        <div className="detail-tags">
                            <span className="chip">{item.category || 'General'}</span>
                            {host && <span className="text-3 small">{host}</span>}
                        </div>
                    </div>
                </div>

                {(weak || reusedCount > 0 || old) && (
                    <div className="alert alert-warning detail-alert">
                        <AlertTriangle size={18} className="alert-icon" />
                        <div>
                            <strong>Improve this password</strong>
                            <ul>
                                {weak && <li>It's weak and easy to guess.</li>}
                                {reusedCount > 0 && <li>It's reused in {reusedCount} other item{reusedCount > 1 ? 's' : ''}.</li>}
                                {old && <li>It hasn't been changed in over a year.</li>}
                            </ul>
                            <button className="btn btn-secondary btn-sm mt-2" onClick={onEdit}>Change password</button>
                        </div>
                    </div>
                )}

                <div className="field-card">
                    <div className="fc-row">
                        <div className="fc-main">
                            <span className="fc-label">Username</span>
                            <span className="fc-value">{item.username || <span className="text-3">Not set</span>}</span>
                        </div>
                        {item.username && <CopyBtn label="Copy username" onCopy={copyPlain(item.username, 'Username')} />}
                    </div>

                    <div className="fc-row">
                        <div className="fc-main">
                            <span className="fc-label">Password</span>
                            <span className={`fc-value mono ${reveal ? 'revealed' : 'masked'}`}>
                                {reveal ? item.password : '•'.repeat(Math.min(16, Math.max(8, item.password.length)))}
                            </span>
                            <StrengthMeter password={item.password} />
                        </div>
                        <button className="icon-btn" onClick={() => setReveal(r => !r)} title={reveal ? 'Hide' : 'Reveal'} aria-label={reveal ? 'Hide password' : 'Reveal password'}>
                            {reveal ? <EyeOff size={16} /> : <Eye size={16} />}
                        </button>
                        <CopyBtn label="Copy password" onCopy={copyPassword} />
                    </div>

                    {item.url && (
                        <div className="fc-row">
                            <div className="fc-main">
                                <span className="fc-label">Website</span>
                                <button className="fc-value fc-link" onClick={() => openExternal(item.url)} title={`Open ${item.url}`}>
                                    {item.url} <ExternalLink size={13} />
                                </button>
                            </div>
                            <CopyBtn label="Copy website" onCopy={copyPlain(item.url, 'Website')} />
                        </div>
                    )}
                </div>

                {item.notes && (
                    <div className="field-card">
                        <div className="fc-row">
                            <div className="fc-main">
                                <span className="fc-label">Notes</span>
                                <p className="fc-notes">{item.notes}</p>
                            </div>
                        </div>
                    </div>
                )}

                <dl className="meta-list">
                    <div><dt>Last edited</dt><dd>{formatDate(item.updatedAt)}</dd></div>
                    <div><dt>Created</dt><dd>{formatDate(item.createdAt)}</dd></div>
                    <div>
                        <dt>Security</dt>
                        <dd>{scorePassword(item.password) >= 3 && !reusedCount ? <span className="inline-ok"><ShieldCheck size={14} /> Good</span> : 'Needs attention'}</dd>
                    </div>
                </dl>
            </div>
        </section>
    );
}
