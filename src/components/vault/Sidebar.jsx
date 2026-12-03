import { useState, useRef, useEffect } from 'react';
import { Layers, Star, ShieldAlert, Wand2, Plus, Settings, Lock, LogOut, Folder, ChevronUp } from 'lucide-react';
import { Logo, Avatar, Kbd } from '../common/ui';
import { shortcutKey } from '../../lib/platform';

function NavItem({ id, icon: Icon, label, count, tone, view, go }) {
    return (
        <button className={`nav-item ${view === id ? 'active' : ''}`} onClick={() => go(id)} aria-current={view === id ? 'page' : undefined}>
            <Icon size={17} className="nav-icon" />
            <span className="nav-label">{label}</span>
            {count > 0 && <span className={`nav-count ${tone || ''}`}>{count}</span>}
        </button>
    );
}

export default function Sidebar({
    view, setView, counts, categories, issueCount,
    onNew, onGenerator, onSettings, onLock, onLogout, user, open, onClose,
}) {
    const [menuOpen, setMenuOpen] = useState(false);
    const menuRef = useRef(null);

    useEffect(() => {
        if (!menuOpen) return;
        const close = e => { if (!menuRef.current?.contains(e.target)) setMenuOpen(false); };
        document.addEventListener('mousedown', close);
        return () => document.removeEventListener('mousedown', close);
    }, [menuOpen]);

    const go = (v) => { setView(v); onClose?.(); };
    const nav = { view, go };

    return (
        <>
            {open && <div className="sidebar-scrim" onClick={onClose} />}
            <aside className={`sidebar ${open ? 'open' : ''}`}>
                <div className="sidebar-top">
                    <Logo size={26} />
                </div>

                <div className="sidebar-cta">
                    <button className="btn btn-primary btn-block" onClick={() => { onNew(); onClose?.(); }}>
                        <Plus size={16} /> New item
                    </button>
                </div>

                <nav className="sidebar-nav" aria-label="Vault">
                    <NavItem {...nav} id="all" icon={Layers} label="All items" count={counts.all} />
                    <NavItem {...nav} id="favorites" icon={Star} label="Favorites" count={counts.favorites} />
                    <NavItem {...nav} id="health" icon={ShieldAlert} label="Password health" count={issueCount} tone={issueCount ? 'warn' : ''} />
                    <button className="nav-item" onClick={() => { onGenerator(); onClose?.(); }}>
                        <Wand2 size={17} className="nav-icon" />
                        <span className="nav-label">Generator</span>
                        <Kbd>{shortcutKey}+G</Kbd>
                    </button>

                    {categories.length > 0 && (
                        <>
                            <div className="nav-section">Categories</div>
                            {categories.map(([name, count]) => (
                                <NavItem {...nav} key={name} id={`cat:${name}`} icon={Folder} label={name} count={count} />
                            ))}
                        </>
                    )}
                </nav>

                <div className="sidebar-bottom" ref={menuRef}>
                    {menuOpen && (
                        <div className="menu menu-up" role="menu">
                            <button role="menuitem" className="menu-item" onClick={() => { setMenuOpen(false); onSettings(); onClose?.(); }}>
                                <Settings size={16} /> Settings
                            </button>
                            <button role="menuitem" className="menu-item" onClick={() => { setMenuOpen(false); onLock(); }}>
                                <Lock size={16} /> Lock vault <Kbd>{shortcutKey}+L</Kbd>
                            </button>
                            <div className="menu-sep" />
                            <button role="menuitem" className="menu-item danger" onClick={() => { setMenuOpen(false); onLogout(); }}>
                                <LogOut size={16} /> Sign out
                            </button>
                        </div>
                    )}
                    <button className="user-chip" onClick={() => setMenuOpen(o => !o)} aria-haspopup="menu" aria-expanded={menuOpen}>
                        <Avatar name={user.name} size="sm" />
                        <span className="user-meta">
                            <span className="user-name">{user.name}</span>
                            <span className="user-email">{user.email}</span>
                        </span>
                        <ChevronUp size={16} className="text-3" />
                    </button>
                </div>
            </aside>
        </>
    );
}
