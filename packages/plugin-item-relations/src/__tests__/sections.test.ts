import { describe, it, expect } from 'vitest';
import { createRelationIndex } from '../relation-index';
import { itemRelationSections } from '../sections';
import { makeItem } from './helpers';

const items = [
    makeItem('flowpilot', 'Flowpilot', [
        { type: 'open_source_alternative_to', name: 'Relaybox Cloud', url: 'https://relaybox.example.com' },
        { type: 'alternative_to', item: 'taskwire' },
        { type: 'competitor_of', item: 'zenflow' },
        { type: 'integrates_with', item: 'acme-chat' },
        { type: 'integrates_with', name: 'Paperflow', url: 'https://paperflow.example.org' },
        { type: 'built_on', name: 'Quarkline', url: 'https://quarkline.example.net' },
        { type: 'inspired_by', name: 'Old Pilot' },
        { type: 'alternative_to', name: '***' }
    ]),
    makeItem('taskwire', 'Taskwire', [{ type: 'fork_of', item: 'flowpilot' }]),
    makeItem('zenflow', 'Zenflow', [
        { type: 'competitor_of', item: 'flowpilot' },
        { type: 'alternative_to', item: 'flowpilot' },
        { type: 'replaces', item: 'flowpilot' },
        { type: 'inspired_by', item: 'flowpilot' }
    ]),
    makeItem('acme-chat', 'Acme Chat'),
    makeItem('loner', 'Loner')
];
const index = createRelationIndex(items);

describe('itemRelationSections', () => {
    it('returns [] for an item without relations and for an unknown slug', () => {
        expect(itemRelationSections('loner', index)).toEqual([]);
        expect(itemRelationSections('nobody', index)).toEqual([]);
    });

    it('orders sections by type, outgoing before incoming, with "Related" last', () => {
        expect(itemRelationSections('flowpilot', index).map((s) => [s.id, s.heading])).toEqual([
            ['alternative_to-outgoing', 'Alternative to'],
            ['alternative_to-incoming', 'Alternatives to Flowpilot'],
            ['open_source_alternative_to-outgoing', 'Open-source alternative to'],
            ['competitor_of', 'Competitors'],
            ['integrates_with', 'Integrates with'],
            ['built_on-outgoing', 'Built on'],
            ['fork_of-incoming', 'Forks of Flowpilot'],
            ['replaces-incoming', 'Replaced by'],
            ['related', 'Related']
        ]);
    });

    it('links alternative-type targets to their alternatives page, outside products with an external link', () => {
        const sections = itemRelationSections('flowpilot', index);
        expect(sections.find((s) => s.id === 'alternative_to-outgoing')?.entries).toEqual([
            { name: 'Taskwire', href: '/alternatives/taskwire', externalUrl: null },
            { name: '***', href: null, externalUrl: null }
        ]);
        expect(sections.find((s) => s.id === 'open_source_alternative_to-outgoing')?.entries).toEqual([
            { name: 'Relaybox Cloud', href: '/alternatives/relaybox-cloud', externalUrl: 'https://relaybox.example.com' }
        ]);
    });

    it('links other outgoing item targets to their page and keeps outside products as text', () => {
        const sections = itemRelationSections('flowpilot', index);
        expect(sections.find((s) => s.id === 'built_on-outgoing')?.entries).toEqual([
            { name: 'Quarkline', href: null, externalUrl: 'https://quarkline.example.net' }
        ]);
        expect(sections.find((s) => s.id === 'integrates_with')?.entries).toEqual([
            { name: 'Acme Chat', href: '/item/acme-chat', externalUrl: null },
            { name: 'Paperflow', href: null, externalUrl: 'https://paperflow.example.org' }
        ]);
    });

    it('lists incoming relations as links to the declaring items', () => {
        const sections = itemRelationSections('flowpilot', index);
        expect(sections.find((s) => s.id === 'alternative_to-incoming')).toEqual({
            id: 'alternative_to-incoming',
            direction: 'incoming',
            heading: 'Alternatives to Flowpilot',
            entries: [{ name: 'Zenflow', href: '/item/zenflow', externalUrl: null }]
        });
        expect(sections.find((s) => s.id === 'fork_of-incoming')?.entries).toEqual([
            { name: 'Taskwire', href: '/item/taskwire', externalUrl: null }
        ]);
    });

    it('merges both directions of a symmetric type into one entry per item', () => {
        const competitors = itemRelationSections('flowpilot', index).find((s) => s.id === 'competitor_of');
        expect(competitors?.direction).toBe('both');
        expect(competitors?.entries).toEqual([{ name: 'Zenflow', href: '/item/zenflow', externalUrl: null }]);
        expect(itemRelationSections('zenflow', index).find((s) => s.id === 'competitor_of')?.entries).toEqual([
            { name: 'Flowpilot', href: '/item/flowpilot', externalUrl: null }
        ]);
    });

    it('shows a symmetric type on the target page even when only one side declared it', () => {
        expect(itemRelationSections('acme-chat', index)).toEqual([
            {
                id: 'integrates_with',
                direction: 'both',
                heading: 'Integrates with',
                entries: [{ name: 'Flowpilot', href: '/item/flowpilot', externalUrl: null }]
            }
        ]);
    });

    it('puts unknown types, in both directions, under "Related"', () => {
        expect(itemRelationSections('flowpilot', index).find((s) => s.id === 'related')?.entries).toEqual([
            { name: 'Old Pilot', href: null, externalUrl: null },
            { name: 'Zenflow', href: '/item/zenflow', externalUrl: null }
        ]);
        expect(itemRelationSections('zenflow', index).find((s) => s.id === 'related')?.entries).toEqual([
            { name: 'Flowpilot', href: '/item/flowpilot', externalUrl: null }
        ]);
    });

    it('shows outgoing non-symmetric labels on the declaring item', () => {
        expect(itemRelationSections('taskwire', index).map((s) => s.heading)).toEqual([
            'Alternatives to Taskwire',
            'Fork of'
        ]);
        expect(itemRelationSections('zenflow', index).map((s) => s.heading)).toEqual([
            'Alternative to',
            'Competitors',
            'Replaces',
            'Related'
        ]);
    });

    it('puts the item name into incoming headings as written, "$" patterns included', () => {
        const dollarIndex = createRelationIndex([
            makeItem('pay-go', "Pay$&Go $' $$ $`"),
            makeItem('cashbox', 'Cashbox', [
                { type: 'alternative_to', item: 'pay-go' },
                { type: 'built_on', item: 'pay-go' }
            ])
        ]);
        expect(itemRelationSections('pay-go', dollarIndex).map((s) => s.heading)).toEqual([
            "Alternatives to Pay$&Go $' $$ $`",
            "Built on Pay$&Go $' $$ $`"
        ]);
    });
});
