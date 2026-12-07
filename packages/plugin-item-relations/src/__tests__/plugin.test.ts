import { describe, it, expect, vi } from 'vitest';
import type { ContentData, ItemData } from '@ever-works/core';
import type { PluginContext } from '@ever-works/plugins';
import { itemRelationsPlugin } from '../plugin';
import { makeItem } from './helpers';

function makeContentData(items: ItemData[]): ContentData {
    return {
        items,
        categories: [],
        tags: [],
        collections: [],
        comparisons: [],
        pages: [],
        config: { company_name: 'Test', item_name: 'Item', items_name: 'Items', copyright_year: 2026 },
        total: items.length
    } as unknown as ContentData;
}

function makeContext() {
    const log = { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() };
    const context = {
        config: {},
        contentPath: '/content',
        outDir: 'dist',
        plugins: new Map(),
        log
    } as unknown as PluginContext;
    return { context, log };
}

describe('itemRelationsPlugin', () => {
    it('has the plugin identity', () => {
        const plugin = itemRelationsPlugin();
        expect(plugin.id).toBe('item-relations');
        expect(plugin.version).toBe('0.1.0');
        expect(plugin.hooks?.onDataLoaded).toBeTypeOf('function');
    });

    it('writes the resolved relations back and removes the key when none is left', async () => {
        const flowpilot = makeItem('flowpilot', 'Flowpilot', [
            { type: 'Alternative To', item: 'relaybox' },
            { type: 'alternative_to', item: 'ghostline', name: 'Ghostline' },
            { type: 'alternative_to', item: 'relaybox' }
        ]);
        const relaybox = makeItem('relaybox', 'Relaybox', [{ type: 'fork_of', item: 'relaybox' }]);
        const plain = makeItem('taskwire', 'Taskwire');
        const { context, log } = makeContext();

        const data = await itemRelationsPlugin().hooks!.onDataLoaded!(makeContentData([flowpilot, relaybox, plain]), context);

        expect(data.items[0]!.relations).toEqual([
            { type: 'alternative_to', item: 'relaybox' },
            { type: 'alternative_to', name: 'Ghostline' }
        ]);
        expect(data.items[1]).not.toHaveProperty('relations');
        expect(data.items[2]).not.toHaveProperty('relations');
        expect(log.info).toHaveBeenCalledWith(expect.stringContaining('Resolved 2 relations across 3 items'));
    });

    it('stays silent for a directory without relations', async () => {
        const { context, log } = makeContext();
        const items = [makeItem('flowpilot', 'Flowpilot'), makeItem('relaybox', 'Relaybox')];

        const data = await itemRelationsPlugin().hooks!.onDataLoaded!(makeContentData(items), context);

        expect(data.items).toEqual(items);
        expect(log.info).not.toHaveBeenCalled();
    });
});
