import { useState, useMemo } from 'react';
import { Wand2, SlidersHorizontal, Star } from 'lucide-react';
import Modal from '../common/Modal';
import GeneratorModal from '../common/GeneratorModal';
import { Field, PasswordInput, StrengthMeter } from '../common/ui';
import { generatePassword, normalizeUrl } from '../../lib/passwords';
import { useVault } from '../../contexts/VaultContext';
import { useToast } from '../../contexts/ToastContext';

const PRESET_CATEGORIES = ['General', 'Email', 'Social', 'Work', 'Finance', 'Shopping', 'Entertainment'];

export default function ItemEditor({ entry, onClose, onSaved }) {
    const { addEntry, updateEntry, entries } = useVault();
    const toast = useToast();
    const [form, setForm] = useState(() => ({
        site: entry?.site || '',
        username: entry?.username || '',
        password: entry?.password || '',
        url: entry?.url || '',
        category: entry?.category || 'General',
        notes: entry?.notes || '',
        favorite: entry?.favorite || false,
    }));
    const [saving, setSaving] = useState(false);
    const [genOpen, setGenOpen] = useState(false);

    const categories = useMemo(() => {
        const set = new Set(PRESET_CATEGORIES);
        entries.forEach(e => e.category && set.add(e.category));
        return [...set];
    }, [entries]);

    const set = key => e => setForm(f => ({ ...f, [key]: e.target.value }));
    const dirty = !entry || Object.keys(form).some(k => (form[k] ?? '') !== (entry[k] ?? (k === 'favorite' ? false : '')));

    const handleSubmit = async (e) => {
        e.preventDefault();
        setSaving(true);
        const data = { ...form, site: form.site.trim(), username: form.username.trim(), url: normalizeUrl(form.url), category: form.category.trim() || 'General' };
        try {
            if (entry) {
                await updateEntry(entry.id, data);
                toast.success('Changes saved');
                onSaved?.(entry.id, false);
            } else {
                const created = await addEntry(data);
                toast.success(`${data.site} added to your vault`);
                onSaved?.(created.id, true);
            }
            onClose();
        } catch (err) {
            toast.error(err.message);
            setSaving(false);
        }
    };

    return (
        <>
            <Modal
                title={entry ? `Edit ${entry.site || 'item'}` : 'New item'}
                onClose={onClose}
                size="md"
                footer={
                    <>
                        <button type="button" className="btn btn-ghost" onClick={onClose} disabled={saving}>Cancel</button>
                        <button type="submit" form="item-form" className="btn btn-primary" disabled={saving || !dirty}>
                            {saving ? 'Saving…' : entry ? 'Save changes' : 'Save item'}
                        </button>
                    </>
                }
            >
                <form id="item-form" onSubmit={handleSubmit} className="form-stack">
                    <Field label="Name" htmlFor="f-site">
                        <input id="f-site" className="input" value={form.site} onChange={set('site')} placeholder="e.g. Google, Netflix, Bank" required autoFocus />
                    </Field>
                    <Field label="Username or email" htmlFor="f-user">
                        <input id="f-user" className="input" value={form.username} onChange={set('username')} placeholder="name@example.com" autoComplete="off" spellCheck={false} />
                    </Field>
                    <Field
                        label="Password"
                        htmlFor="f-pass"
                        action={
                            <span className="field-actions">
                                <button type="button" className="link-btn" onClick={() => setForm(f => ({ ...f, password: generatePassword() }))}>
                                    <Wand2 size={14} /> Generate
                                </button>
                                <button type="button" className="icon-btn icon-btn-sm" onClick={() => setGenOpen(true)} title="Generator options" aria-label="Generator options">
                                    <SlidersHorizontal size={14} />
                                </button>
                            </span>
                        }
                    >
                        <PasswordInput id="f-pass" value={form.password} onChange={set('password')} placeholder="Enter or generate a password" autoComplete="new-password" required mono />
                        {form.password && <StrengthMeter password={form.password} />}
                    </Field>
                    <Field label="Website" htmlFor="f-url">
                        <input id="f-url" className="input" value={form.url} onChange={set('url')} placeholder="example.com" inputMode="url" spellCheck={false} />
                    </Field>
                    <div className="grid-2">
                        <Field label="Category" htmlFor="f-cat">
                            <input id="f-cat" className="input" list="cat-options" value={form.category} onChange={set('category')} placeholder="General" />
                            <datalist id="cat-options">
                                {categories.map(c => <option key={c} value={c} />)}
                            </datalist>
                        </Field>
                        <Field label="Favorite">
                            <label className="toggle-row toggle-inline">
                                <span><Star size={14} /> Pin to Favorites</span>
                                <input type="checkbox" className="switch" checked={form.favorite} onChange={e => setForm(f => ({ ...f, favorite: e.target.checked }))} />
                            </label>
                        </Field>
                    </div>
                    <Field label="Notes" htmlFor="f-notes">
                        <textarea id="f-notes" className="input" rows={3} value={form.notes} onChange={set('notes')} placeholder="Security questions, PINs, anything else (encrypted)" />
                    </Field>
                </form>
            </Modal>
            {genOpen && <GeneratorModal onClose={() => setGenOpen(false)} onUse={pw => setForm(f => ({ ...f, password: pw }))} />}
        </>
    );
}
