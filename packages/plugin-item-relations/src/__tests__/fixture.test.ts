/**
 * The fixture data repository (`fixtures/content`) read through the real filesystem adapter, core loader and plugin.
 */
import { describe, it, expect, beforeAll, vi } from 'vitest';
import { fileURLToPath } from 'node:url';
import { FilesystemAdapter } from '@ever-works/adapters';
import { loadContent } from '@ever-works/core';
import type { ContentData } from '@ever-works/core';
import type { PluginContext } from '@ever-works/plugins';
import { itemRelationsPlugin } from '../plugin';
import { createRelationIndex } from '../relation-index';
import { itemRelationSections } from '../sections';

const fixturePath = fileURLToPath(new URL('../../fixtures/content', import.meta.url));

let content: ContentData;

beforeAll(async () => {
    const adapter = new FilesystemAdapter();
    await adapter.init({ localPath: fixturePath });
    const loaded = await loadContent(adapter);
    const context = {
        config: loaded.config,
        contentPath: fixturePath,
        outDir: 'dist',
        plugins: new Map(),
        log: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() }
    } as unknown as PluginContext;
    content = await itemRelationsPlugin().hooks!.onDataLoaded!(loaded, context);
});

function item(slug: string) {
    const found = content.items.find((entry) => entry.slug === slug);
    if (!found) {
        throw new Error(`fixture item ${slug} not loaded`);
    }
    return found;
}

describe('relations fixture', () => {
    it('loads the public items only', () => {
        expect(content.items.map((entry) => entry.slug).sort()).toEqual([
            'acme-chat',
            'flowpilot',
            'hubbub',
            'nodeline',
            'taskwire',
            'zenflow'
        ]);
    });

    it('resolves Flowpilot: fallback to name, bad URL dropped, unknown type kept, the rest skipped', () => {
        expect(item('flowpilot').relations).toEqual([
            { type: 'open_source_alternative_to', name: 'Relaybox Cloud', url: 'https://relaybox.example.com' },
            { type: 'alternative_to', item: 'taskwire' },
            { type: 'integrates_with', item: 'acme-chat' },
            { type: 'integrates_with', name: 'Paperflow', url: 'https://paperflow.example.net' },
            { type: 'built_on', name: 'Quarkline', url: 'https://quarkline.example.net' },
            { type: 'competitor_of', item: 'zenflow' },
            { type: 'alternative_to', name: 'Ghostline', url: 'https://ghostline.example.com' },
            { type: 'built_on', name: 'Byteforge' },
            { type: 'inspired_by', name: 'Old Pilot' }
        ]);
    });

    it('leaves items without relations unchanged', () => {
        expect(item('acme-chat')).not.toHaveProperty('relations');
        expect(item('nodeline')).not.toHaveProperty('relations');
    });

    it('builds the alternatives pages, in index order', () => {
        const index = createRelationIndex(content.items);
        expect(index.alternativesTargets.map((target) => [target.slug, target.alternatives.map((a) => a.slug)])).toEqual([
            ['flowpilot', ['taskwire', 'zenflow']],
            ['relaybox-cloud', ['flowpilot', 'taskwire']],
            ['acme-chat', ['hubbub']],
            ['ghostline', ['flowpilot']],
            ['hubbub', ['acme-chat']],
            ['taskwire', ['flowpilot']],
            ['zenflow', ['flowpilot']]
        ]);
        expect(index.alternativesFor('relaybox-cloud')?.alternatives).toEqual([
            { slug: 'flowpilot', openSource: true },
            { slug: 'taskwire', openSource: false }
        ]);
        expect(index.alternativesFor('nodeline')).toBeUndefined();
    });

    it('gives Acme Chat the incoming sections only', () => {
        const index = createRelationIndex(content.items);
        expect(itemRelationSections('acme-chat', index).map((section) => section.heading)).toEqual([
            'Open-source alternatives to Acme Chat',
            'Competitors',
            'Integrates with'
        ]);
    });
});
