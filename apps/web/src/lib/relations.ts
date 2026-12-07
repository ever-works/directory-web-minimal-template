/**
 * Item relations for the pages (item relations v1, `.specify/features/item-relations.md`): one relation index per
 * content load, shared by the item pages, the alternatives pages, the footer and `/items.json`.
 */

import { createRelationIndex } from '@ever-works/plugin-item-relations';
import type { RelationIndex } from '@ever-works/plugin-item-relations';
import type { ContentData, ItemData } from '@ever-works/core';

/** Keyed by the items array: an ISR refresh hands out a new array, so these are rebuilt with the content. */
const indexes = new WeakMap<ContentData['items'], RelationIndex>();
const itemMaps = new WeakMap<ContentData['items'], Map<string, ItemData>>();

/** The relation index of a content load, built on first use. */
export function relationIndexOf(content: ContentData): RelationIndex {
    let index = indexes.get(content.items);
    if (!index) {
        index = createRelationIndex(content.items);
        indexes.set(content.items, index);
    }
    return index;
}

/** Items of a content load by slug, built on first use (alternatives pages look up their cards here). */
export function itemsBySlug(content: ContentData): Map<string, ItemData> {
    let map = itemMaps.get(content.items);
    if (!map) {
        map = new Map(content.items.map((item) => [item.slug, item]));
        itemMaps.set(content.items, map);
    }
    return map;
}
