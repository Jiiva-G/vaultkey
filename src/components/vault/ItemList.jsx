import { forwardRef } from 'react';
import { Search, Star, Menu, Plus, X, ArrowDownUp, ShieldCheck, Inbox } from 'lucide-react';
import { Avatar, Kbd } from '../common/ui';
import { shortcutKey } from '../../lib/platform';

const ItemList = forwardRef(function ItemList({
    title, items, selectedId, onSelect, query, setQuery, sort, setSort,
    health, view, onMenu, onNew, totalCount,
}, searchRef) {
    const onKeyDown = (e) => {
        if (!items.length) return;
        const idx = items.findIndex(i => i.id === selectedId);
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            onSelect(items[Math.min(items.length - 1, idx + 1)].id);
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            onSelect(items[Math.max(0, idx - 1)].id);
        }
    };

    const issueText = (id) => {
        if (health.weak.has(id)) return { label: 'Weak', tone: 'danger' };
        if (health.reused.has(id)) return { label: 'Reused', tone: 'warn' };
        if (health.old.has(id)) return { label: 'Old', tone: 'muted' };
        return null;
    };

    return (
        <section className="list-pane" aria-label={title}>
            <div className="list-head">
                <div className="list-title-row">
                    <button className="icon-btn only-compact" onClick={onMenu} aria-label="Open menu"><Menu size={18} /></button>
                    <h1 className="list-title">{title}</h1>
                    <span className="list-count">{items.length}</span>
                    <div className="spacer" />
                    <label className="sort-select" title="Sort">
                        <ArrowDownUp size={14} aria-hidden />
                        <select value={sort} onChange={e => setSort(e.target.value)} aria-label="Sort items">
                            <option value="name">Name</option>
                            <option value="updated">Last edited</option>
                            <option value="created">Date added</option>
                        </select>
                    </label>
                    <button className="icon-btn only-compact" onClick={onNew} aria-label="New item"><Plus size={18} /></button>
                </div>
                <div className="search">
                    <Search size={16} className="search-icon" aria-hidden />
                    <input
                        ref={searchRef}
                        type="search"
                        placeholder="Search vault"
                        value={query}
                        onChange={e => setQuery(e.target.value)}
                        onKeyDown={onKeyDown}
                        aria-label="Search vault"
                        spellCheck={false}
                    />
                    {query ? (
                        <button className="icon-btn icon-btn-sm" onClick={() => setQuery('')} aria-label="Clear search"><X size={14} /></button>
                    ) : (
                        <Kbd>{shortcutKey}+K</Kbd>
                    )}
                </div>
                {view === 'health' && (
                    <div className="health-tiles">
                        <div className="health-tile danger"><strong>{health.weak.size}</strong><span>Weak</span></div>
                        <div className="health-tile warn"><strong>{health.reused.size}</strong><span>Reused</span></div>
                        <div className="health-tile muted"><strong>{health.old.size}</strong><span>Over 1 year old</span></div>
                    </div>
                )}
            </div>

            <div className="list-body" role="listbox" aria-label="Items" tabIndex={-1} onKeyDown={onKeyDown}>
                {items.length === 0 ? (
                    <div className="list-empty">
                        {view === 'health' && totalCount > 0 && !query ? (
                            <>
                                <ShieldCheck size={36} className="text-success" />
                                <p><strong>All clear</strong></p>
                                <p className="text-3">No weak, reused or old passwords found.</p>
                            </>
                        ) : query ? (
                            <>
                                <Search size={32} className="text-3" />
                                <p><strong>No matches for “{query}”</strong></p>
                                <p className="text-3">Try a different name, username or website.</p>
                            </>
                        ) : (
                            <>
                                <Inbox size={32} className="text-3" />
                                <p><strong>Nothing here yet</strong></p>
                                <p className="text-3">{view === 'favorites' ? 'Star an item to pin it here.' : 'Add your first password to get started.'}</p>
                                {view !== 'favorites' && <button className="btn btn-secondary btn-sm mt-2" onClick={onNew}><Plus size={14} /> New item</button>}
                            </>
                        )}
                    </div>
                ) : (
                    items.map(item => {
                        const issue = issueText(item.id);
                        return (
                            <button
                                key={item.id}
                                role="option"
                                aria-selected={item.id === selectedId}
                                className={`list-row ${item.id === selectedId ? 'selected' : ''}`}
                                onClick={() => onSelect(item.id)}
                                onKeyDown={onKeyDown}
                                data-id={item.id}
                            >
                                <Avatar name={item.site} />
                                <span className="row-text">
                                    <span className="row-title">{item.site || 'Untitled'}</span>
                                    <span className="row-sub">{item.username || '—'}</span>
                                </span>
                                <span className="row-meta">
                                    {issue && <span className={`chip chip-${issue.tone}`}>{issue.label}</span>}
                                    {item.favorite && <Star size={14} className="star-on" aria-label="Favorite" />}
                                </span>
                            </button>
                        );
                    })
                )}
            </div>
        </section>
    );
});

export default ItemList;
