import { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { doc, getDoc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../services/firebase';
import cryptoService from '../services/crypto';
import { useAuth } from './AuthContext';
import { csvCell } from '../lib/csv';

const VaultContext = createContext(null);

export function useVault() {
    return useContext(VaultContext);
}

function makeEntry(entry) {
    const now = new Date().toISOString();
    return {
        id: crypto.randomUUID(),
        site: entry.site || '',
        username: entry.username || '',
        password: entry.password || '',
        url: entry.url || '',
        notes: entry.notes || '',
        category: entry.category || 'General',
        favorite: Boolean(entry.favorite),
        createdAt: now,
        updatedAt: now,
    };
}

export function VaultProvider({ children }) {
    const { currentUser, encryptionKey, isAuthenticated } = useAuth();
    const [vault, setVault] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);

    // Latest vault + a write queue so rapid edits never overwrite each other.
    const vaultRef = useRef(null);
    const queueRef = useRef(Promise.resolve());

    const loadVault = useCallback(async () => {
        if (!currentUser || !encryptionKey) return;
        setLoading(true);
        try {
            const snap = await getDoc(doc(db, 'users', currentUser.uid));
            if (!snap.exists()) throw new Error('Vault not found');
            const decrypted = await cryptoService.decrypt(snap.data().encryptedVault, encryptionKey);
            if (!Array.isArray(decrypted.entries)) decrypted.entries = [];
            vaultRef.current = decrypted;
            setVault(decrypted);
            setError(null);
        } catch (err) {
            console.error('Load vault error:', err);
            setError(err.message);
        } finally {
            setLoading(false);
        }
    }, [currentUser, encryptionKey]);

    useEffect(() => {
        if (isAuthenticated) {
            loadVault();
        } else {
            vaultRef.current = null;
            setVault(null);
        }
    }, [isAuthenticated, loadVault]);

    /** Apply `mutate(currentVault) => nextVault`, encrypt and save. Writes are serialized. */
    const commit = useCallback((mutate) => {
        const run = async () => {
            if (!currentUser || !encryptionKey || !vaultRef.current) throw new Error('Vault is locked');
            const next = mutate(vaultRef.current);
            next.lastModified = new Date().toISOString();
            const encryptedVault = await cryptoService.encrypt(next, encryptionKey);
            await updateDoc(doc(db, 'users', currentUser.uid), {
                encryptedVault,
                lastUpdated: serverTimestamp(),
            });
            vaultRef.current = next;
            setVault(next);
            return next;
        };
        const p = queueRef.current.then(run, run);
        queueRef.current = p.catch(() => {});
        return p.catch(err => {
            console.error('Save vault error:', err);
            throw new Error('Could not save your changes. Check your connection and try again.');
        });
    }, [currentUser, encryptionKey]);

    const addEntry = async (entry) => {
        const newEntry = makeEntry(entry);
        await commit(v => ({ ...v, entries: [...v.entries, newEntry] }));
        return newEntry;
    };

    const updateEntry = (id, updates) =>
        commit(v => ({
            ...v,
            entries: v.entries.map(e => (e.id === id ? { ...e, ...updates, updatedAt: new Date().toISOString() } : e)),
        }));

    /** Toggle favourite without bumping updatedAt (it is not a password change). */
    const toggleFavorite = (id) =>
        commit(v => ({ ...v, entries: v.entries.map(e => (e.id === id ? { ...e, favorite: !e.favorite } : e)) }));

    const deleteEntry = (id) => commit(v => ({ ...v, entries: v.entries.filter(e => e.id !== id) }));

    /** Add many entries, skipping exact duplicates (same name + username + password). */
    const addEntries = async (list) => {
        let added = 0;
        await commit(v => {
            const seen = new Set(v.entries.map(e => `${e.site}\u0000${e.username}\u0000${e.password}`));
            const fresh = [];
            for (const item of list) {
                const sig = `${item.site}\u0000${item.username}\u0000${item.password}`;
                if (seen.has(sig)) continue;
                seen.add(sig);
                fresh.push(makeEntry(item));
            }
            added = fresh.length;
            return { ...v, entries: [...v.entries, ...fresh] };
        });
        return added;
    };

    /** Import an encrypted JSON backup made by this app (same master password). */
    const importVault = async (jsonString) => {
        let importData;
        try {
            const data = JSON.parse(jsonString);
            importData = await cryptoService.decrypt(data.encrypted, encryptionKey);
        } catch {
            throw new Error('This backup cannot be opened. Backups can only be restored with the master password that was active when they were created.');
        }
        let added = 0;
        await commit(v => {
            const ids = new Set(v.entries.map(e => e.id));
            const fresh = (importData.vault?.entries || []).filter(e => !ids.has(e.id));
            added = fresh.length;
            return { ...v, entries: [...v.entries, ...fresh] };
        });
        return added;
    };

    const exportVault = async () => {
        const current = vaultRef.current;
        if (!current) throw new Error('Vault is locked');
        const exportedAt = new Date().toISOString();
        const encrypted = await cryptoService.encrypt({ vault: current, exportedAt, version: current.version }, encryptionKey);
        return JSON.stringify({ app: 'PassManager', encrypted, timestamp: exportedAt }, null, 2);
    };

    const exportVaultCSV = () => {
        const entries = vaultRef.current?.entries || [];
        const header = ['name', 'url', 'username', 'password', 'category', 'notes'];
        const rows = entries.map(e => [e.site, e.url, e.username, e.password, e.category, e.notes].map(csvCell).join(','));
        return [header.join(','), ...rows].join('\r\n');
    };

    const value = {
        vault,
        entries: vault?.entries || [],
        loading,
        error,
        refreshVault: loadVault,
        addEntry,
        addEntries,
        updateEntry,
        toggleFavorite,
        deleteEntry,
        importVault,
        exportVault,
        exportVaultCSV,
    };

    return <VaultContext.Provider value={value}>{children}</VaultContext.Provider>;
}
