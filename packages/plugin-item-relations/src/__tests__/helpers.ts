import type { ItemData } from '@ever-works/core';

/** An approved item with the fields the relations code reads. */
export function makeItem(slug: string, name: string, relations?: unknown, featured = false): ItemData {
    const item: ItemData = {
        id: slug,
        slug,
        name,
        description: `${name} description`,
        source_url: `https://${slug}.example.com`,
        category: 'workflow-automation',
        tags: [],
        updated_at: '2026-12-01 10:00',
        status: 'approved',
        featured
    };
    if (relations !== undefined) {
        // Raw YAML values (null, strings, unparsed entries) are what the loader would have copied before parsing.
        (item as Record<string, unknown>)['relations'] = relations;
    }
    return item;
}
