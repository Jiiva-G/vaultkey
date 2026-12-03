import { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, RefreshCw } from 'lucide-react';
import Sidebar from '../components/vault/Sidebar';
import ItemList from '../components/vault/ItemList';
import ItemDetail from '../components/vault/ItemDetail';
import ItemEditor from '../components/vault/ItemEditor';
import SettingsModal from '../components/settings/SettingsModal';
import GeneratorModal from '../components/common/GeneratorModal';
import ConfirmModal from '../components/common/ConfirmModal';
import { Spinner } from '../components/common/ui';
import { useVault } from '../contexts/VaultContext';
import { useAuth } from '../contexts/AuthContext';
import { useSettings } from '../contexts/SettingsContext';
import { useToast } from '../contexts/ToastContext';
import { analyzeHealth } from '../lib/passwords';
import { onSystemLock } from '../lib/platform';

/** Lock after `minutes` without keyboard/mouse activity, and on OS lock/sleep (desktop). */
function useAutoLock(minutes, lock) {
    useEffect(() => {
        const offSystem = onSystemLock(lock);
        if (!minutes) return offSystem;
        let timer;
        const reset = () => {
            clearTimeout(timer);
            timer = setTimeout(lock, minutes * 60 * 1000);
        };
        const events = ['mousemove', 'mousedown', 'keydown', 'wheel', 'touchstart'];
        events.forEach(e => window.addEventListener(e, reset, { passive: true }));
        reset();
        return () => {
            clearTimeout(timer);
            events.forEach(e => window.removeEventListener(e, reset));
            offSystem();
        };
    }, [minutes, lock]);
}

const VIEW_TITLES = { all: 'All items', favorites: 'Favorites', health: 'Password health' };

export default function Dashboard() {
    const { entries, loading, error, refreshVault, vault, deleteEntry, toggleFavorite } = useVault();
    const { lock, logout, currentUser, displayName } = useAuth();
    const { settings } = useSettings();
    const toast = useToast();
    const navigate = useNavigate();

    const [view, setView] = useState('all');
    const [query, setQuery] = useState('');
    const [sort, setSort] = useState(() => localStorage.getItem('pm.sort') || 'name');
    const [selectedId, setSelectedId] = useState(null);
    const [editor, setEditor] = useState(null);         // null | { entry?: object }
    const [deleting, setDeleting] = useState(null);
    const [settingsOpen, setSettingsOpen] = useState(false);
    const [generatorOpen, setGeneratorOpen] = useState(false);
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const [showDetailMobile, setShowDetailMobile] = useState(false);
    const searchRef = useRef(null);

    useAutoLock(settings.autoLockMinutes, lock);
    useEffect(() => { try { localStorage.setItem('pm.sort', sort); } catch { /* ignore */ } }, [sort]);

    const health = useMemo(() => analyzeHealth(entries), [entries]);

    const categories = useMemo(() => {
        const map = new Map();
        entries.forEach(e => {
            const c = e.category || 'General';
            map.set(c, (map.get(c) || 0) + 1);
        });
        return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
    }, [entries]);

    const visible = useMemo(() => {
        let list = entries;
        if (view === 'favorites') list = list.filter(e => e.favorite);
        else if (view === 'health') list = list.filter(e => health.issueIds.has(e.id));
        else if (view.startsWith('cat:')) list = list.filter(e => (e.category || 'General') === view.slice(4));

        const q = query.trim().toLowerCase();
        if (q) {
            list = list.filter(e =>
                [e.site, e.username, e.url, e.notes, e.category].some(v => (v || '').toLowerCase().includes(q))
            );
        }
        const sorted = [...list];
        if (sort === 'updated') sorted.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
        else if (sort === 'created') sorted.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
        else sorted.sort((a, b) => (a.site || '').localeCompare(b.site || '', undefined, { sensitivity: 'base' }));
        return sorted;
    }, [entries, view, query, sort, health]);

    // Fall back to the first visible item when the chosen one is filtered out or deleted.
    const activeId = visible.some(e => e.id === selectedId) ? selectedId : visible[0]?.id ?? null;

    // Scroll the selected row into view when moving with the keyboard.
    useEffect(() => {
        if (activeId) document.querySelector(`.list-row[data-id="${activeId}"]`)?.scrollIntoView({ block: 'nearest' });
    }, [activeId]);

    const selected = entries.find(e => e.id === activeId) || null;

    const openNew = useCallback(() => setEditor({}), []);
    const select = (id) => { setSelectedId(id); setShowDetailMobile(true); };

    const handleLock = useCallback(() => {
        lock();
        toast.info('Vault locked');
    }, [lock, toast]);

    const handleLogout = async () => {
        await logout();
        navigate('/login', { replace: true });
    };

    // Global keyboard shortcuts
    useEffect(() => {
        const onKey = (e) => {
            const mod = e.ctrlKey || e.metaKey;
            if (!mod) return;
            const key = e.key.toLowerCase();
            if (key === 'l') { e.preventDefault(); handleLock(); return; }
            if (document.querySelector('.modal')) return;
            if (key === 'k' || key === 'f') { e.preventDefault(); searchRef.current?.focus(); searchRef.current?.select(); }
            else if (key === 'n') { e.preventDefault(); openNew(); }
            else if (key === 'g') { e.preventDefault(); setGeneratorOpen(true); }
            else if (key === ',') { e.preventDefault(); setSettingsOpen(true); }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [handleLock, openNew]);

    const title = VIEW_TITLES[view] || view.replace(/^cat:/, '');

    if (!vault && loading) {
        return (
            <div className="center-screen">
                <Spinner size={28} />
                <p className="text-2 mt-4">Decrypting your vault…</p>
            </div>
        );
    }

    if (!vault && error) {
        return (
            <div className="center-screen">
                <div className="card card-narrow text-center">
                    <AlertCircle size={32} className="text-danger" />
                    <h1 className="h2 mt-2">Couldn't open your vault</h1>
                    <p className="text-2 mt-2">{error}</p>
                    <div className="btn-row center mt-4">
                        <button className="btn btn-ghost" onClick={handleLogout}>Sign out</button>
                        <button className="btn btn-primary" onClick={refreshVault}><RefreshCw size={16} /> Try again</button>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className={`vault-shell ${showDetailMobile ? 'show-detail' : ''}`}>
            <Sidebar
                view={view}
                setView={v => { setView(v); setQuery(''); setShowDetailMobile(false); }}
                counts={{ all: entries.length, favorites: entries.filter(e => e.favorite).length }}
                categories={categories}
                issueCount={health.issueIds.size}
                onNew={openNew}
                onGenerator={() => setGeneratorOpen(true)}
                onSettings={() => setSettingsOpen(true)}
                onLock={handleLock}
                onLogout={handleLogout}
                user={{ name: displayName, email: currentUser?.email }}
                open={sidebarOpen}
                onClose={() => setSidebarOpen(false)}
            />

            <ItemList
                ref={searchRef}
                title={title}
                items={visible}
                totalCount={entries.length}
                selectedId={activeId}
                onSelect={select}
                query={query}
                setQuery={setQuery}
                sort={sort}
                setSort={setSort}
                health={health}
                view={view}
                onMenu={() => setSidebarOpen(true)}
                onNew={openNew}
            />

            <ItemDetail
                key={selected?.id || 'none'}
                item={selected}
                health={health}
                isEmptyVault={entries.length === 0}
                onNew={openNew}
                onBack={() => setShowDetailMobile(false)}
                onEdit={() => setEditor({ entry: selected })}
                onDelete={() => setDeleting(selected)}
                onToggleFavorite={() => toggleFavorite(selected.id).catch(err => toast.error(err.message))}
            />

            {editor && (
                <ItemEditor
                    entry={editor.entry}
                    onClose={() => setEditor(null)}
                    onSaved={(id, isNew) => {
                        if (isNew) setView('all');
                        setQuery('');
                        setSelectedId(id);
                    }}
                />
            )}
            <ConfirmModal
                isOpen={Boolean(deleting)}
                onClose={() => setDeleting(null)}
                onConfirm={async () => {
                    try {
                        await deleteEntry(deleting.id);
                        toast.success(`${deleting.site || 'Item'} deleted`);
                        setShowDetailMobile(false);
                    } catch (err) {
                        toast.error(err.message);
                    }
                }}
                title={`Delete ${deleting?.site || 'item'}?`}
                message="This item will be permanently removed from your vault on all your devices."
                confirmLabel="Delete item"
            />
            {settingsOpen && <SettingsModal onClose={() => setSettingsOpen(false)} />}
            {generatorOpen && <GeneratorModal onClose={() => setGeneratorOpen(false)} />}
        </div>
    );
}
