import { describe, it, expect } from 'vitest';
import { createRelationIndex } from '../relation-index';
import { itemRelationSections } from '../sections';
import { makeItem } from './helpers';

describe('createRelationIndex: resolved relations', () => {
    it('gives each item its resolved relations and [] for the others', () => {
        const index = createRelationIndex([
            makeItem('flowpilot', 'Flowpilot', [
                { type: 'alternative_to', item: 'relaybox' },
                { type: 'alternative_to', item: 'ghostline', name: 'Ghostline' },
                { type: 'alternative_to', item: 'nowhere' }
            ]),
            makeItem('relaybox', 'Relaybox')
        ]);
        expect(index.relationsOf('flowpilot')).toEqual([
            { type: 'alternative_to', item: 'relaybox' },
            { type: 'alternative_to', name: 'Ghostline' }
        ]);
        expect(index.relationsOf('relaybox')).toEqual([]);
        expect(index.relationsOf('unknown')).toEqual([]);
    });

    it('does not change the items', () => {
        const relations = [{ type: 'Alternative To', item: 'relaybox' }];
        const item = makeItem('flowpilot', 'Flowpilot', relations);
        createRelationIndex([item, makeItem('relaybox', 'Relaybox')]);
        expect(item.relations).toBe(relations);
    });

    it('lists incoming relations sorted by the declaring item name', () => {
        const index = createRelationIndex([
            makeItem('zenflow', 'Zenflow', [{ type: 'integrates_with', item: 'acme-chat' }]),
            makeItem('flowpilot', 'Flowpilot', [{ type: 'integrates_with', item: 'acme-chat' }]),
            makeItem('acme-chat', 'Acme Chat')
        ]);
        expect(index.incomingOf('acme-chat').map((link) => link.source)).toEqual(['flowpilot', 'zenflow']);
        expect(index.incomingOf('flowpilot')).toEqual([]);
    });

    it('treats an outside name whose slug is an item slug as that item', () => {
        const index = createRelationIndex([
            makeItem('flowpilot', 'Flowpilot', [{ type: 'competitor_of', name: 'Relaybox' }]),
            makeItem('relaybox', 'Relaybox')
        ]);
        const [link] = index.outgoingOf('flowpilot');
        expect(link).toMatchObject({ targetSlug: 'relaybox', targetItem: 'relaybox' });
        expect(link?.relation).toEqual({ type: 'competitor_of', name: 'Relaybox' });
        expect(index.incomingOf('relaybox').map((l) => l.source)).toEqual(['flowpilot']);
    });
});

describe('createRelationIndex: alternatives targets', () => {
    it('lists the declaring item on the target page and the target on the declaring item page', () => {
        const index = createRelationIndex([
            makeItem('flowpilot', 'Flowpilot', [{ type: 'alternative_to', item: 'relaybox' }]),
            makeItem('relaybox', 'Relaybox')
        ]);
        expect(index.alternativesFor('relaybox')).toEqual({
            slug: 'relaybox',
            name: 'Relaybox',
            item: 'relaybox',
            url: null,
            alternatives: [{ slug: 'flowpilot', openSource: false }]
        });
        expect(index.alternativesFor('flowpilot')).toEqual({
            slug: 'flowpilot',
            name: 'Flowpilot',
            item: 'flowpilot',
            url: null,
            alternatives: [{ slug: 'relaybox', openSource: false }]
        });
    });

    it('lists an item once when both declare each other', () => {
        const index = createRelationIndex([
            makeItem('flowpilot', 'Flowpilot', [{ type: 'alternative_to', item: 'relaybox' }]),
            makeItem('relaybox', 'Relaybox', [{ type: 'alternative_to', item: 'flowpilot' }])
        ]);
        expect(index.alternativesFor('relaybox')?.alternatives).toEqual([{ slug: 'flowpilot', openSource: false }]);
        expect(index.alternativesFor('flowpilot')?.alternatives).toEqual([{ slug: 'relaybox', openSource: false }]);
    });

    it('marks open source only the item that declared open_source_alternative_to toward this target', () => {
        const index = createRelationIndex([
            makeItem('flowpilot', 'Flowpilot', [{ type: 'open_source_alternative_to', item: 'relaybox' }]),
            makeItem('taskwire', 'Taskwire', [{ type: 'alternative_to', item: 'relaybox' }]),
            makeItem('relaybox', 'Relaybox')
        ]);
        expect(index.alternativesFor('relaybox')?.alternatives).toEqual([
            { slug: 'flowpilot', openSource: true },
            { slug: 'taskwire', openSource: false }
        ]);
        // On Flowpilot's own page, Relaybox is listed because Flowpilot declared it; Relaybox is not the open one.
        expect(index.alternativesFor('flowpilot')?.alternatives).toEqual([{ slug: 'relaybox', openSource: false }]);
    });

    it('builds an outside target from the name slug, with the first name and url written', () => {
        const index = createRelationIndex([
            makeItem('flowpilot', 'Flowpilot', [{ type: 'open_source_alternative_to', name: 'Relaybox Cloud' }]),
            makeItem('taskwire', 'Taskwire', [
                { type: 'alternative_to', name: 'relaybox cloud', url: 'https://relaybox.example.com' }
            ]),
            makeItem('zenflow', 'Zenflow', [
                { type: 'alternative_to', name: 'RELAYBOX CLOUD', url: 'https://other.example.com' }
            ])
        ]);
        expect(index.alternativesFor('relaybox-cloud')).toEqual({
            slug: 'relaybox-cloud',
            name: 'Relaybox Cloud',
            item: null,
            url: 'https://relaybox.example.com',
            alternatives: [
                { slug: 'flowpilot', openSource: true },
                { slug: 'taskwire', openSource: false },
                { slug: 'zenflow', openSource: false }
            ]
        });
        // Outside products are not items: the declaring items get no page of their own from them.
        expect(index.alternativesFor('flowpilot')).toBeUndefined();
    });

    it('gives no page to a name that slugifies to nothing', () => {
        const index = createRelationIndex([makeItem('flowpilot', 'Flowpilot', [{ type: 'alternative_to', name: '***' }])]);
        expect(index.alternativesTargets).toEqual([]);
        expect(index.relationsOf('flowpilot')).toEqual([{ type: 'alternative_to', name: '***' }]);
    });

    it('gives no page to a name whose slug is too long for a folder name, and skips a name over 200 characters', () => {
        const ligatures = 'ﬃ'.repeat(100);
        const index = createRelationIndex([
            makeItem('flowpilot', 'Flowpilot', [
                { type: 'alternative_to', name: ligatures },
                { type: 'alternative_to', name: 'Relaybox '.repeat(30) }
            ])
        ]);
        expect(index.alternativesTargets).toEqual([]);
        expect(index.relationsOf('flowpilot')).toEqual([{ type: 'alternative_to', name: ligatures }]);
        expect(itemRelationSections('flowpilot', index)).toEqual([
            {
                id: 'alternative_to-outgoing',
                direction: 'outgoing',
                heading: 'Alternative to',
                entries: [{ name: ligatures, href: null, externalUrl: null }]
            }
        ]);
    });

    it('feeds pages only from the alternative types', () => {
        const index = createRelationIndex([
            makeItem('flowpilot', 'Flowpilot', [
                { type: 'competitor_of', item: 'relaybox' },
                { type: 'built_on', name: 'Quarkline' },
                { type: 'inspired_by', name: 'Paperflow' }
            ]),
            makeItem('relaybox', 'Relaybox')
        ]);
        expect(index.alternativesTargets).toEqual([]);
        expect(index.alternativesFor('relaybox')).toBeUndefined();
    });

    it('skips self relations and unknown items without a name', () => {
        const index = createRelationIndex([
            makeItem('flowpilot', 'Flowpilot', [
                { type: 'alternative_to', item: 'flowpilot' },
                { type: 'alternative_to', name: 'Flowpilot' },
                { type: 'alternative_to', item: 'ghostline' }
            ])
        ]);
        expect(index.alternativesTargets).toEqual([]);
    });

    it('falls back to the name of an unknown item for the target', () => {
        const index = createRelationIndex([
            makeItem('flowpilot', 'Flowpilot', [{ type: 'alternative_to', item: 'ghostline', name: 'Ghostline' }])
        ]);
        expect(index.alternativesFor('ghostline')).toMatchObject({ name: 'Ghostline', item: null });
    });

    it('orders alternatives featured first, then by name', () => {
        const index = createRelationIndex([
            makeItem('beta', 'Beta', [{ type: 'alternative_to', name: 'Relaybox Cloud' }]),
            makeItem('alpha', 'alpha', [{ type: 'alternative_to', name: 'Relaybox Cloud' }]),
            makeItem('zeta', 'Zeta', [{ type: 'alternative_to', name: 'Relaybox Cloud' }], true),
            makeItem('gamma', 'Gamma', [{ type: 'alternative_to', name: 'Relaybox Cloud' }])
        ]);
        expect(index.alternativesFor('relaybox-cloud')?.alternatives.map((a) => a.slug)).toEqual([
            'zeta',
            'alpha',
            'beta',
            'gamma'
        ]);
    });

    it('orders the index by number of alternatives, then by name', () => {
        const index = createRelationIndex([
            makeItem('flowpilot', 'Flowpilot', [
                { type: 'alternative_to', name: 'Relaybox Cloud' },
                { type: 'alternative_to', name: 'Acme Flow' },
                { type: 'alternative_to', name: 'Bolt Queue' }
            ]),
            makeItem('taskwire', 'Taskwire', [
                { type: 'alternative_to', name: 'Relaybox Cloud' },
                { type: 'alternative_to', name: 'Bolt Queue' }
            ]),
            makeItem('zenflow', 'Zenflow', [{ type: 'alternative_to', name: 'Relaybox Cloud' }])
        ]);
        expect(index.alternativesTargets.map((t) => [t.slug, t.alternatives.length])).toEqual([
            ['relaybox-cloud', 3],
            ['bolt-queue', 2],
            ['acme-flow', 1]
        ]);
    });

    it('returns nothing for a directory without relations', () => {
        const index = createRelationIndex([makeItem('flowpilot', 'Flowpilot'), makeItem('relaybox', 'Relaybox')]);
        expect(index.alternativesTargets).toEqual([]);
        expect(index.outgoingOf('flowpilot')).toEqual([]);
        expect(index.incomingOf('relaybox')).toEqual([]);
    });
});
