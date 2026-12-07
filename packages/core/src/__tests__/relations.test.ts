import { describe, it, expect } from 'vitest';
import { normalizeRelationType, parseItemRelation, parseItemRelations } from '../relations.js';

describe('normalizeRelationType', () => {
    it('reads the type case-insensitively, with spaces and hyphens as underscores', () => {
        expect(normalizeRelationType('alternative_to')).toBe('alternative_to');
        expect(normalizeRelationType('Alternative To')).toBe('alternative_to');
        expect(normalizeRelationType('alternative-to')).toBe('alternative_to');
        expect(normalizeRelationType('  Open Source Alternative-To ')).toBe('open_source_alternative_to');
    });

    it('collapses runs of separators and trims them at both ends', () => {
        expect(normalizeRelationType('built  -  on')).toBe('built_on');
        expect(normalizeRelationType('_fork_of_')).toBe('fork_of');
    });

    it('keeps a type the template does not know', () => {
        expect(normalizeRelationType('Inspired By')).toBe('inspired_by');
    });

    it('refuses a type with a character outside a-z, 0-9 and _ (same rule as the full template)', () => {
        expect(normalizeRelationType('uses (sometimes)')).toBeNull();
        expect(normalizeRelationType('built/on')).toBeNull();
        expect(normalizeRelationType('alternative_à')).toBeNull();
        expect(normalizeRelationType('<b>related</b>')).toBeNull();
        expect(normalizeRelationType('Version 2 Of')).toBe('version_2_of');
    });

    it('refuses a type longer than 200 characters', () => {
        expect(normalizeRelationType('a'.repeat(200))).toBe('a'.repeat(200));
        expect(normalizeRelationType('a'.repeat(201))).toBeNull();
    });

    it('refuses empty and non-string types', () => {
        expect(normalizeRelationType('')).toBeNull();
        expect(normalizeRelationType(' - _ ')).toBeNull();
        expect(normalizeRelationType(undefined)).toBeNull();
        expect(normalizeRelationType(null)).toBeNull();
        expect(normalizeRelationType(42)).toBeNull();
        expect(normalizeRelationType(['alternative_to'])).toBeNull();
    });
});

describe('parseItemRelation', () => {
    it('keeps type, item, name and an http(s) url', () => {
        expect(parseItemRelation({ type: 'Alternative To', item: ' relaybox ' })).toEqual({
            type: 'alternative_to',
            item: 'relaybox'
        });
        expect(
            parseItemRelation({ type: 'open_source_alternative_to', name: 'Relaybox Cloud', url: 'https://relaybox.example.com' })
        ).toEqual({ type: 'open_source_alternative_to', name: 'Relaybox Cloud', url: 'https://relaybox.example.com' });
        expect(parseItemRelation({ type: 'built_on', name: 'Quarkline', url: 'http://quarkline.example.net/docs' })).toEqual({
            type: 'built_on',
            name: 'Quarkline',
            url: 'http://quarkline.example.net/docs'
        });
    });

    it('keeps both item and name, so the name can serve as a fallback later', () => {
        expect(parseItemRelation({ type: 'alternative_to', item: 'ghost-item', name: 'Ghostline' })).toEqual({
            type: 'alternative_to',
            item: 'ghost-item',
            name: 'Ghostline'
        });
    });

    it('drops a url that is not http or https', () => {
        expect(parseItemRelation({ type: 'built_on', name: 'Quarkline', url: 'javascript:alert(1)' })).toEqual({
            type: 'built_on',
            name: 'Quarkline'
        });
        expect(parseItemRelation({ type: 'built_on', name: 'Quarkline', url: 'ftp://files.example.net' })).toEqual({
            type: 'built_on',
            name: 'Quarkline'
        });
        expect(parseItemRelation({ type: 'built_on', name: 'Quarkline', url: 'not a url' })).toEqual({
            type: 'built_on',
            name: 'Quarkline'
        });
        expect(parseItemRelation({ type: 'built_on', name: 'Quarkline', url: 12 })).toEqual({
            type: 'built_on',
            name: 'Quarkline'
        });
    });

    it('ignores unknown keys', () => {
        expect(parseItemRelation({ type: 'replaces', item: 'oldbox', note: 'Since 2024', weight: 3 })).toEqual({
            type: 'replaces',
            item: 'oldbox'
        });
    });

    it('collapses runs of whitespace in item and name', () => {
        expect(parseItemRelation({ type: 'built_on', name: '  Relaybox \n\t Cloud  ' })).toEqual({
            type: 'built_on',
            name: 'Relaybox Cloud'
        });
    });

    it('ignores an item or name longer than 200 characters instead of cutting it', () => {
        const longName = 'Relaybox '.repeat(30);
        expect(parseItemRelation({ type: 'built_on', name: 'R'.repeat(200) })).toEqual({ type: 'built_on', name: 'R'.repeat(200) });
        expect(parseItemRelation({ type: 'alternative_to', name: longName, url: 'https://relaybox.example.com' })).toBeNull();
        expect(parseItemRelation({ type: 'alternative_to', item: 'taskwire', name: longName })).toEqual({
            type: 'alternative_to',
            item: 'taskwire'
        });
        expect(parseItemRelation({ type: 'alternative_to', item: 'x'.repeat(201), name: 'Taskwire' })).toEqual({
            type: 'alternative_to',
            name: 'Taskwire'
        });
    });

    it('keeps a long http(s) url (only names and slugs have a length limit)', () => {
        const url = `https://relaybox.example.com/${'docs/'.repeat(60)}`;
        expect(parseItemRelation({ type: 'built_on', name: 'Relaybox', url })).toEqual({ type: 'built_on', name: 'Relaybox', url });
    });

    it('reads a numeric name as text', () => {
        expect(parseItemRelation({ type: 'competitor_of', name: 2048 })).toEqual({ type: 'competitor_of', name: '2048' });
    });

    it('skips an entry that is not a mapping', () => {
        expect(parseItemRelation('alternative_to relaybox')).toBeNull();
        expect(parseItemRelation(null)).toBeNull();
        expect(parseItemRelation(['alternative_to', 'relaybox'])).toBeNull();
        expect(parseItemRelation(7)).toBeNull();
    });

    it('skips an entry without a type', () => {
        expect(parseItemRelation({ item: 'relaybox' })).toBeNull();
        expect(parseItemRelation({ type: '  ', item: 'relaybox' })).toBeNull();
    });

    it('skips an entry with neither item nor name', () => {
        expect(parseItemRelation({ type: 'alternative_to' })).toBeNull();
        expect(parseItemRelation({ type: 'alternative_to', item: '', name: '   ', url: 'https://example.org' })).toBeNull();
    });
});

describe('parseItemRelations', () => {
    it('returns an empty list when relations is missing, null, not a list or empty', () => {
        expect(parseItemRelations(undefined)).toEqual([]);
        expect(parseItemRelations(null)).toEqual([]);
        expect(parseItemRelations('alternative_to: relaybox')).toEqual([]);
        expect(parseItemRelations({ type: 'alternative_to', item: 'relaybox' })).toEqual([]);
        expect(parseItemRelations([])).toEqual([]);
    });

    it('keeps the usable entries in their written order and skips the rest', () => {
        expect(
            parseItemRelations([
                { type: 'Alternative To', item: 'relaybox' },
                'oops',
                { type: 'built_on' },
                { type: 'integrates-with', name: 'Acme Chat', url: 'https://chat.example.com' }
            ])
        ).toEqual([
            { type: 'alternative_to', item: 'relaybox' },
            { type: 'integrates_with', name: 'Acme Chat', url: 'https://chat.example.com' }
        ]);
    });

    it('keeps duplicates and self relations, which only the item set can judge', () => {
        expect(
            parseItemRelations([
                { type: 'alternative_to', item: 'relaybox' },
                { type: 'alternative_to', item: 'relaybox' }
            ])
        ).toHaveLength(2);
    });
});
