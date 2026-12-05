/**
 * Helpers shared by the importers (CSV, KeePass) and VaultContext.addEntries.
 */

/** Two items are duplicates when name, username and password are all identical. */
export function entrySignature(entry) {
    return `${entry.site}\u0000${entry.username}\u0000${entry.password}`;
}

/**
 * Split incoming items into the ones to add and the duplicates to skip, comparing
 * against the existing vault and against earlier items in the same import.
 * @returns {{ fresh: object[], duplicates: number }}
 */
export function planImport(existing, incoming) {
    const seen = new Set(existing.map(entrySignature));
    const fresh = [];
    let duplicates = 0;
    for (const item of incoming) {
        const sig = entrySignature(item);
        if (seen.has(sig)) {
            duplicates++;
            continue;
        }
        seen.add(sig);
        fresh.push(item);
    }
    return { fresh, duplicates };
}
