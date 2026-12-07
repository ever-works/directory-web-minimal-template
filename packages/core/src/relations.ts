/**
 * Item relations: parsing of the optional `relations` list of an item's YAML (data contract item relations v1,
 * `.specify/features/item-relations.md`).
 *
 * This module only reads one item at a time: it normalizes `type`, keeps `http(s)` URLs and drops entries that cannot
 * be a relation. Checking `item` references against the other items, self relations and duplicates needs every item,
 * so it happens later, in `@ever-works/plugin-item-relations`.
 */

import type { ItemRelation } from './types/index.js';

/**
 * Normalize a relation `type`: trimmed, lowercased, every run of spaces, hyphens and underscores turned into one `_`,
 * leading and trailing `_` removed. `"Open Source Alternative-To"` → `"open_source_alternative_to"`.
 *
 * @param value - The raw `type` value from YAML
 * @returns The normalized type, or `null` when the value is not a string or is empty after normalization
 */
export function normalizeRelationType(value: unknown): string | null {
    if (typeof value !== 'string') {
        return null;
    }
    const normalized = value
        .trim()
        .toLowerCase()
        .replace(/[\s_-]+/g, '_')
        .replace(/^_+|_+$/g, '');
    if (normalized === '') {
        return null;
    }
    return normalized;
}

/** A trimmed, non-empty string from a YAML scalar (strings and finite numbers), else `null`. */
function scalarText(value: unknown): string | null {
    if (typeof value === 'number' && Number.isFinite(value)) {
        return String(value);
    }
    if (typeof value !== 'string') {
        return null;
    }
    const trimmed = value.trim();
    if (trimmed === '') {
        return null;
    }
    return trimmed;
}

/** The trimmed URL when it parses as an `http:` or `https:` URL, else `null`. */
function httpUrl(value: unknown): string | null {
    const text = scalarText(value);
    if (text === null) {
        return null;
    }
    try {
        const protocol = new URL(text).protocol;
        const isHttp = protocol === 'http:' || protocol === 'https:';
        if (!isHttp) {
            return null;
        }
        return text;
    } catch {
        return null;
    }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Parse one entry of `relations`.
 *
 * @returns The relation, or `null` when the entry is not a mapping, has no usable `type`, or has neither `item` nor
 *   `name`. Unknown keys are ignored. `url` is kept only for an `http:` / `https:` URL.
 */
export function parseItemRelation(entry: unknown): ItemRelation | null {
    if (!isPlainObject(entry)) {
        return null;
    }
    const type = normalizeRelationType(entry['type']);
    if (type === null) {
        return null;
    }
    const item = scalarText(entry['item']);
    const name = scalarText(entry['name']);
    if (item === null && name === null) {
        return null;
    }

    const relation: ItemRelation = { type };
    if (item !== null) {
        relation.item = item;
    }
    if (name !== null) {
        relation.name = name;
    }
    const url = httpUrl(entry['url']);
    if (url !== null) {
        relation.url = url;
    }
    return relation;
}

/**
 * Parse an item's raw `relations` value.
 *
 * @param raw - The `relations` value from the item's YAML (anything)
 * @returns The usable relations in their written order; `[]` when `raw` is missing, `null`, not a list or has no
 *   usable entry
 *
 * @example
 * ```typescript
 * parseItemRelations([{ type: 'Alternative To', item: 'relaybox' }, 'oops', { type: 'built_on' }]);
 * // → [{ type: 'alternative_to', item: 'relaybox' }]
 * ```
 */
export function parseItemRelations(raw: unknown): ItemRelation[] {
    if (!Array.isArray(raw)) {
        return [];
    }
    const relations: ItemRelation[] = [];
    for (const entry of raw) {
        const relation = parseItemRelation(entry);
        if (relation !== null) {
            relations.push(relation);
        }
    }
    return relations;
}
