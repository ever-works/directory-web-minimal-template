import { describe, it, expect } from 'vitest';
import type { ItemData } from '@ever-works/core';
import { createTaxonomyIndex } from '../build';
import { buildLlmsItemSections, llmsShortDescription } from '../llms';

const SITE = 'https://tools.example.org';

const categories = [
    { id: 'workflow-automation', name: 'Workflow Automation' },
    { id: 'team-chat', name: 'Team Chat' },
    { id: 'empty', name: 'Empty Category' }
];

function tool(slug: string, name: string, category: string | string[], description = ''): ItemData {
    return {
        id: slug,
        slug,
        name,
        category,
        description,
        source_url: `https://${slug}.example.com`,
        tags: [],
        updated_at: '2026-12-01 10:00',
        status: 'approved'
    };
}

describe('llmsShortDescription', () => {
    it('keeps the first sentence', () => {
        expect(llmsShortDescription('Flowpilot runs your team workflows from one board. It also tracks time.')).toBe(
            'Flowpilot runs your team workflows from one board.'
        );
    });

    it('does not end a sentence inside a name near the start', () => {
        expect(llmsShortDescription('Wow! Planner is a calendar for small teams. It syncs every hour.')).toBe(
            'Wow! Planner is a calendar for small teams.'
        );
    });

    it('needs a capital letter after the punctuation', () => {
        const text = 'Relaybox ships version 2.5 of its agent to every workspace by default.';
        expect(llmsShortDescription(text)).toBe(text);
    });

    it('cuts a long sentence on a word boundary with an ellipsis', () => {
        const text = `Zenflow ${'connects every board, inbox and calendar of a team '.repeat(4)}in one place.`;
        const short = llmsShortDescription(text);
        expect(short.length).toBeLessThanOrEqual(120);
        expect(short.endsWith('…')).toBe(true);
        expect(text.startsWith(short.slice(0, -1))).toBe(true);
        expect(short).not.toMatch(/[\s,]…$/);
    });

    it('puts the description on one line', () => {
        expect(llmsShortDescription('  Acme Chat keeps\nevery team\n\nconversation   searchable.  ')).toBe(
            'Acme Chat keeps every team conversation searchable.'
        );
    });

    it('gives an empty string without a description', () => {
        expect(llmsShortDescription(undefined)).toBe('');
        expect(llmsShortDescription('')).toBe('');
        expect(llmsShortDescription('   ')).toBe('');
        expect(llmsShortDescription(42)).toBe('');
    });
});

describe('buildLlmsItemSections', () => {
    const taxonomy = createTaxonomyIndex(categories, []);

    it('groups items under their primary category, sorted by name, in the order of the categories', () => {
        const items = [
            tool('zenflow', 'Zenflow', 'Workflow Automation', 'Zenflow automates approvals for small teams.'),
            tool('hubbub', 'Hubbub', 'team-chat', 'Hubbub is an open-source team chat for companies.'),
            tool('flowpilot', 'Flowpilot', ['workflow-automation', 'team-chat'], 'Flowpilot runs your team workflows.')
        ];
        expect(buildLlmsItemSections(items, categories, taxonomy, { siteUrl: SITE, itemsName: 'Tools' })).toEqual([
            '## Tools in Workflow Automation',
            '',
            `- [Flowpilot](${SITE}/item/flowpilot): Flowpilot runs your team workflows.`,
            `- [Zenflow](${SITE}/item/zenflow): Zenflow automates approvals for small teams.`,
            '',
            '## Tools in Team Chat',
            '',
            `- [Hubbub](${SITE}/item/hubbub): Hubbub is an open-source team chat for companies.`,
            ''
        ]);
    });

    it('lists items without a known category under "Other"', () => {
        const items = [
            tool('nodeline', 'Nodeline', [], 'Nodeline maps services.'),
            tool('ghostline', 'Ghostline', 'Unlisted Things')
        ];
        expect(buildLlmsItemSections(items, categories, taxonomy, { siteUrl: SITE, itemsName: 'Tools' })).toEqual([
            '## Other tools',
            '',
            `- [Ghostline](${SITE}/item/ghostline)`,
            `- [Nodeline](${SITE}/item/nodeline): Nodeline maps services.`,
            ''
        ]);
    });

    it('escapes brackets in item names', () => {
        const items = [tool('taskwire', 'Taskwire [beta]', 'team-chat')];
        const lines = buildLlmsItemSections(items, categories, taxonomy, { siteUrl: SITE, itemsName: 'Tools' });
        expect(lines).toContain(`- [Taskwire \\[beta\\]](${SITE}/item/taskwire)`);
    });

    it('returns nothing without items', () => {
        expect(buildLlmsItemSections([], categories, taxonomy, { siteUrl: SITE, itemsName: 'Tools' })).toEqual([]);
    });
});
