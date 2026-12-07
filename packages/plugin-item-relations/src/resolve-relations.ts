/**
 * Resolution of one item's relations against the public items of the directory (item relations v1, rules 4-6).
 */

import { parseItemRelations } from '@ever-works/core';
import type { ItemRelation } from '@ever-works/core';
import { relationTargetSlug } from './paths';
import type { RelationItem } from './types';

/**
 * Identity of a relation's target, used for self and duplicate checks: the item slug for an item, else the name's
 * slug (an outside name whose slug equals an item slug is that item). A name that slugifies to nothing is identified
 * by its lowercased text.
 */
export function relationTargetKey(relation: ItemRelation): string {
    if (relation.item !== undefined) {
        return relation.item;
    }
    const name = relation.name ?? '';
    const slug = relationTargetSlug(name);
    if (slug !== '') {
        return slug;
    }
    return `name:${name.toLowerCase()}`;
}

/** Point a parsed relation at a public item, fall back to the outside name, or drop it. */
function resolveTarget(relation: ItemRelation, isPublicItem: (slug: string) => boolean): ItemRelation | null {
    if (relation.item !== undefined && isPublicItem(relation.item)) {
        return { type: relation.type, item: relation.item };
    }
    if (relation.name === undefined) {
        return null;
    }
    const outside: ItemRelation = { type: relation.type, name: relation.name };
    if (relation.url !== undefined) {
        outside.url = relation.url;
    }
    return outside;
}

/**
 * Resolve an item's relations.
 *
 * - `item` naming a public item: `{ type, item }`. Unknown or not public with a `name`: `{ type, name, url? }`.
 *   Unknown without a `name`: dropped.
 * - A relation to the item itself (by `item`, or by a `name` whose slug is the item's slug): dropped.
 * - The same `type` and target twice: the first one is kept.
 *
 * Accepts raw or already parsed `relations` and gives the same result for already resolved ones.
 *
 * @param item - The item that declares the relations
 * @param isPublicItem - Whether a slug names a public (approved) item of the directory
 * @returns The resolved relations in written order
 */
export function resolveItemRelations(item: RelationItem, isPublicItem: (slug: string) => boolean): ItemRelation[] {
    const resolved: ItemRelation[] = [];
    const seen = new Set<string>();
    for (const parsed of parseItemRelations(item.relations)) {
        const relation = resolveTarget(parsed, isPublicItem);
        if (relation === null) {
            continue;
        }
        const target = relationTargetKey(relation);
        if (target === item.slug) {
            continue;
        }
        const key = `${relation.type} ${target}`;
        if (seen.has(key)) {
            continue;
        }
        seen.add(key);
        resolved.push(relation);
    }
    return resolved;
}
