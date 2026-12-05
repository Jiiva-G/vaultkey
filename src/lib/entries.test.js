import { describe, it, expect } from 'vitest';
import { planImport, entrySignature } from './entries';

const item = (site, username, password) => ({ site, username, password });

describe('planImport', () => {
    it('skips items already in the vault and repeats within the import', () => {
        const existing = [item('GitHub', 'alice', 'p1')];
        const incoming = [
            item('GitHub', 'alice', 'p1'), // already in vault
            item('GitHub', 'alice', 'p2'), // new password -> new item
            item('Mail', 'alice', 'p3'),
            item('Mail', 'alice', 'p3'), // repeated in the file
        ];
        const { fresh, duplicates } = planImport(existing, incoming);
        expect(duplicates).toBe(2);
        expect(fresh.map(entrySignature)).toEqual([entrySignature(incoming[1]), entrySignature(incoming[2])]);
    });

    it('treats different usernames as different items', () => {
        const { fresh, duplicates } = planImport([item('X', 'a', 'p')], [item('X', 'b', 'p')]);
        expect(duplicates).toBe(0);
        expect(fresh).toHaveLength(1);
    });
});
