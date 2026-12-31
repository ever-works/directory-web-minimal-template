import { describe, it, expect } from 'vitest';
import { relationTargetKey, resolveItemRelations } from '../resolve-relations';
import { makeItem } from './helpers';

const publicSlugs = new Set(['flowpilot', 'relaybox', 'taskwire', 'acme-chat']);
const isPublic = (slug: string) => publicSlugs.has(slug);

describe('resolveItemRelations', () => {
    it('returns [] for an item without relations', () => {
        expect(resolveItemRelations(makeItem('flowpilot', 'Flowpilot'), isPublic)).toEqual([]);
        expect(resolveItemRelations(makeItem('flowpilot', 'Flowpilot', null), isPublic)).toEqual([]);
        expect(resolveItemRelations(makeItem('flowpilot', 'Flowpilot', 'relaybox'), isPublic)).toEqual([]);
    });

    it('points at a public item and keeps only type and item', () => {
        const item = makeItem('flowpilot', 'Flowpilot', [
            { type: 'alternative_to', item: 'relaybox', name: 'Relaybox', url: 'https://relaybox.example.com' }
        ]);
        expect(resolveItemRelations(item, isPublic)).toEqual([{ type: 'alternative_to', item: 'relaybox' }]);
    });

    it('falls back to the name and url when the item is unknown or not public', () => {
        const item = makeItem('flowpilot', 'Flowpilot', [
            { type: 'alternative_to', item: 'ghostline', name: 'Ghostline', url: 'https://ghostline.example.org' }
        ]);
        expect(resolveItemRelations(item, isPublic)).toEqual([
            { type: 'alternative_to', name: 'Ghostline', url: 'https://ghostline.example.org' }
        ]);
    });

    it('drops an unknown item without a name', () => {
        const item = makeItem('flowpilot', 'Flowpilot', [{ type: 'alternative_to', item: 'ghostline' }]);
        expect(resolveItemRelations(item, isPublic)).toEqual([]);
    });

    it('drops a relation to the item itself, by item or by a name with the same slug', () => {
        const item = makeItem('flowpilot', 'Flowpilot', [
            { type: 'alternative_to', item: 'flowpilot' },
            { type: 'competitor_of', name: 'FlowPilot' },
            { type: 'integrates_with', item: 'acme-chat' }
        ]);
        expect(resolveItemRelations(item, isPublic)).toEqual([{ type: 'integrates_with', item: 'acme-chat' }]);
    });

    it('keeps the same type and target once, the first one', () => {
        const item = makeItem('flowpilot', 'Flowpilot', [
            { type: 'alternative_to', item: 'relaybox' },
            { type: 'Alternative To', item: 'relaybox' },
            { type: 'alternative_to', name: 'Relaybox', url: 'https://relaybox.example.com' },
            { type: 'built_on', name: 'Quarkline', url: 'https://quarkline.example.net' },
            { type: 'built_on', name: 'quarkline' }
        ]);
        expect(resolveItemRelations(item, isPublic)).toEqual([
            { type: 'alternative_to', item: 'relaybox' },
            { type: 'built_on', name: 'Quarkline', url: 'https://quarkline.example.net' }
        ]);
    });

    it('keeps the same target under different types', () => {
        const item = makeItem('flowpilot', 'Flowpilot', [
            { type: 'alternative_to', item: 'relaybox' },
            { type: 'competitor_of', item: 'relaybox' }
        ]);
        expect(resolveItemRelations(item, isPublic)).toHaveLength(2);
    });

    it('keeps a type the template does not know', () => {
        const item = makeItem('flowpilot', 'Flowpilot', [{ type: 'Inspired By', name: 'Paperflow' }]);
        expect(resolveItemRelations(item, isPublic)).toEqual([{ type: 'inspired_by', name: 'Paperflow' }]);
    });

    it('drops a bad url but keeps the relation', () => {
        const item = makeItem('flowpilot', 'Flowpilot', [
            { type: 'built_on', name: 'Quarkline', url: 'javascript:alert(1)' }
        ]);
        expect(resolveItemRelations(item, isPublic)).toEqual([{ type: 'built_on', name: 'Quarkline' }]);
    });

    it('gives the same result when run on its own output', () => {
        const item = makeItem('flowpilot', 'Flowpilot', [
            { type: 'alternative_to', item: 'ghostline', name: 'Ghostline' },
            { type: 'alternative_to', item: 'relaybox' },
            { type: 'alternative_to', item: 'relaybox' },
            { type: 'fork_of', item: 'flowpilot' }
        ]);
        const once = resolveItemRelations(item, isPublic);
        const twice = resolveItemRelations({ ...item, relations: once }, isPublic);
        expect(twice).toEqual(once);
    });

    it('keeps names that slugify to nothing apart by their text', () => {
        const item = makeItem('flowpilot', 'Flowpilot', [
            { type: 'integrates_with', name: '漢字' },
            { type: 'integrates_with', name: '仮名' }
        ]);
        expect(resolveItemRelations(item, isPublic)).toHaveLength(2);
    });
});

describe('relationTargetKey', () => {
    it('identifies an item by its slug and an outside product by its name slug', () => {
        expect(relationTargetKey({ type: 'alternative_to', item: 'relaybox' })).toBe('relaybox');
        expect(relationTargetKey({ type: 'alternative_to', name: 'Relaybox' })).toBe('relaybox');
        expect(relationTargetKey({ type: 'alternative_to', name: '漢字' })).toBe('name:漢字');
    });
});
