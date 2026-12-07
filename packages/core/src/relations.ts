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
 * Longest `type`, `item` or `name` read (the full template uses the same limit). A longer value is a data error: it is
 * ignored, not cut, so its entry is skipped when no other target remains.
 */
const RELATION_TEXT_MAX_LENGTH = 200;

/** A normalized type is a word or a snake_case phrase. */
const RELATION_TYPE_PATTERN = /^[a-z0-9_]+$/;

/**
 * Normalize a relation `type`: trimmed, lowercased, every run of spaces, hyphens and underscores turned into one `_`,
 * leading and trailing `_` removed. `"Open Source Alternative-To"` → `"open_source_alternative_to"`.
 *
 * @param value - The raw `type` value from YAML
 * @returns The normalized type, or `null` when the value is not a string, is empty after normalization, has a
 *   character outside `a-z`, `0-9` and `_`, or is longer than 200 characters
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
    if (normalized === '' || normalized.length > RELATION_TEXT_MAX_LENGTH) {
        return null;
    }
    if (!RELATION_TYPE_PATTERN.test(normalized)) {
        return null;
    }
    return normalized;
}

/**
 * A YAML scalar (string or finite number) as one line of text: runs of whitespace collapsed to one space, trimmed.
 * `null` when it is empty or longer than {@link RELATION_TEXT_MAX_LENGTH}.
 */
function scalarText(value: unknown): string | null {
    let text: string;
    if (typeof value === 'number' && Number.isFinite(value)) {
        text = String(value);
    } else if (typeof value === 'string') {
        text = value;
    } else {
        return null;
    }
    const collapsed = text.replace(/\s+/g, ' ').trim();
    if (collapsed === '' || collapsed.length > RELATION_TEXT_MAX_LENGTH) {
        return null;
    }
    return collapsed;
}

/** The trimmed URL when it parses as an `http:` or `https:` URL, else `null`. */
function httpUrl(value: unknown): string | null {
    if (typeof value !== 'string') {
        return null;
    }
    const text = value.trim();
    if (text === '') {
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
