/**
 * The relations panel of an item page: one section per relation type and direction, in `RELATION_TYPES` order, then
 * "Related" for the types the template does not know yet.
 */

import { alternativesPath, itemPath } from './paths';
import { RELATED_SECTION_LABEL, RELATION_TYPES, relationTypeDefinition } from './relation-types';
import type {
    RelationEntry,
    RelationIndex,
    RelationLink,
    RelationSection,
    RelationTypeDefinition
} from './types';

/** An entry with the key used to show one target only once per section. */
interface KeyedEntry {
    key: string;
    entry: RelationEntry;
}

/** The entry for a target this item declared a relation toward. */
function outgoingEntry(link: RelationLink, index: RelationIndex, definition: RelationTypeDefinition | undefined): KeyedEntry {
    const linksToAlternatives = definition?.alternative === true;
    if (link.targetItem !== null) {
        const name = index.item(link.targetItem)?.name ?? link.targetItem;
        let href = itemPath(link.targetItem);
        if (linksToAlternatives) {
            href = alternativesPath(link.targetSlug);
        }
        return { key: `item:${link.targetItem}`, entry: { name, href, externalUrl: null } };
    }

    const name = link.relation.name ?? '';
    const hasPage = link.targetSlug !== '';
    let href: string | null = null;
    if (linksToAlternatives && hasPage) {
        href = alternativesPath(link.targetSlug);
    }
    const externalUrl = link.relation.url ?? null;
    let key = `name:${name.toLowerCase()}`;
    if (hasPage) {
        key = `name:${link.targetSlug}`;
    }
    return { key, entry: { name, href, externalUrl } };
}

/** The entry for an item that declared a relation toward this item. */
function incomingEntry(link: RelationLink, index: RelationIndex): KeyedEntry {
    const name = index.item(link.source)?.name ?? link.source;
    return { key: `item:${link.source}`, entry: { name, href: itemPath(link.source), externalUrl: null } };
}

/** Entries without repeats, first one kept. */
function uniqueEntries(keyed: KeyedEntry[]): RelationEntry[] {
    const seen = new Set<string>();
    const entries: RelationEntry[] = [];
    for (const { key, entry } of keyed) {
        if (seen.has(key)) {
            continue;
        }
        seen.add(key);
        entries.push(entry);
    }
    return entries;
}

function section(
    id: string,
    direction: RelationSection['direction'],
    heading: string,
    keyed: KeyedEntry[]
): RelationSection | null {
    const entries = uniqueEntries(keyed);
    if (entries.length === 0) {
        return null;
    }
    return { id, direction, heading, entries };
}

/**
 * Sections of an item page's relations panel.
 *
 * - Outgoing alternative types link each target to `/alternatives/<target-slug>`; other outgoing types link an item
 *   target to its page. An outside product is plain text (or its alternatives page) plus `externalUrl` when it has a
 *   `url`.
 * - Incoming sections list the declaring items by name, linked to their pages.
 * - Symmetric types (`competitor_of`, `integrates_with`) merge both directions into one section.
 * - Types the template does not know go, in both directions, to one "Related" section.
 *
 * @param slug - The item whose page is rendered
 * @param index - The relation index of the content load
 * @returns Non-empty sections in display order; `[]` when the item has no relation
 *
 * @example
 * ```typescript
 * itemRelationSections('relaybox', index);
 * // [{ id: 'alternative_to-incoming', heading: 'Alternatives to Relaybox', entries: [{ name: 'Taskwire', … }] }, …]
 * ```
 */
export function itemRelationSections(slug: string, index: RelationIndex): RelationSection[] {
    const item = index.item(slug);
    if (!item) {
        return [];
    }
    const outgoing = index.outgoingOf(slug);
    const incoming = index.incomingOf(slug);
    const sections: RelationSection[] = [];
    const add = (candidate: RelationSection | null) => {
        if (candidate !== null) {
            sections.push(candidate);
        }
    };

    for (const definition of RELATION_TYPES) {
        const declared = outgoing
            .filter((link) => link.relation.type === definition.type)
            .map((link) => outgoingEntry(link, index, definition));
        const received = incoming
            .filter((link) => link.relation.type === definition.type)
            .map((link) => incomingEntry(link, index));

        if (definition.symmetric) {
            add(section(definition.type, 'both', definition.outgoingLabel, [...declared, ...received]));
            continue;
        }
        add(section(`${definition.type}-outgoing`, 'outgoing', definition.outgoingLabel, declared));
        // A replacer function: a string replacement would read `$&`, `$'` or `$$` in the name as patterns.
        const incomingHeading = definition.incomingLabel.replace('{name}', () => item.name);
        add(section(`${definition.type}-incoming`, 'incoming', incomingHeading, received));
    }

    const isUnknownType = (link: RelationLink) => relationTypeDefinition(link.relation.type) === undefined;
    const unknownDeclared = outgoing.filter(isUnknownType).map((link) => outgoingEntry(link, index, undefined));
    const unknownReceived = incoming.filter(isUnknownType).map((link) => incomingEntry(link, index));
    add(section('related', 'both', RELATED_SECTION_LABEL, [...unknownDeclared, ...unknownReceived]));

    return sections;
}
