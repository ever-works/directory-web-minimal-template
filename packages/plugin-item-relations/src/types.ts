/**
 * Types for the item relations plugin (data contract item relations v1, `.specify/features/item-relations.md`).
 */

import type { ItemData, ItemRelation } from '@ever-works/core';

/** What the plugin reads from an item. `ItemData` satisfies it. */
export type RelationItem = Pick<ItemData, 'slug' | 'name' | 'featured' | 'relations'>;

/** One known relation type and the labels the site shows for it. */
export interface RelationTypeDefinition {
    /** Normalized type, e.g. `alternative_to` */
    type: string;
    /** Heading on the page of the item that declares the relation */
    outgoingLabel: string;
    /** Heading on the target item's page; `{name}` is replaced with the target's name */
    incomingLabel: string;
    /** Both directions mean the same thing and are shown as one section ("Competitors", "Integrates with") */
    symmetric: boolean;
    /** The relation feeds `/alternatives/<target>` */
    alternative: boolean;
    /** The declaring item is marked open source on the target's alternatives page */
    openSource: boolean;
}

/** A resolved relation of one item, with its target worked out. */
export interface RelationLink {
    /** Slug of the item that declares the relation */
    source: string;
    /** The resolved relation, as `/items.json` shows it */
    relation: ItemRelation;
    /**
     * Target slug: the item's slug, or the outside product's slugified name. Empty when the name slugifies to
     * nothing (no alternatives page then).
     */
    targetSlug: string;
    /**
     * Slug of the target when it is an item of the directory: named by `item`, or an outside `name` whose slug equals
     * an item's slug. `null` for an outside product.
     */
    targetItem: string | null;
}

/** One item listed on an alternatives page. */
export interface AlternativeEntry {
    /** Slug of the alternative item */
    slug: string;
    /** The item declared `open_source_alternative_to` toward this target */
    openSource: boolean;
}

/** A product that has at least one alternative: one `/alternatives/<slug>` page. */
export interface AlternativesTarget {
    /** Target slug, the last segment of `/alternatives/<slug>` */
    slug: string;
    /** Display name (the item's name, or the outside product's name as first written) */
    name: string;
    /** Slug of the item when the target is an item of the directory, else `null` */
    item: string | null;
    /** Website of an outside product, when a relation gave one; always `null` for an item */
    url: string | null;
    /** The alternatives: featured items first, then by name */
    alternatives: AlternativeEntry[];
}

/** Relations of every item of one content load, resolved once. */
export interface RelationIndex {
    /** An item by slug */
    item(slug: string): RelationItem | undefined;
    /** Resolved relations of an item in written order (`[]` when it has none) */
    relationsOf(slug: string): ItemRelation[];
    /** Resolved relations of an item, with their targets */
    outgoingOf(slug: string): RelationLink[];
    /** Relations of other items whose target is this item */
    incomingOf(slug: string): RelationLink[];
    /** The alternatives target with this slug, if it has at least one alternative */
    alternativesFor(slug: string): AlternativesTarget | undefined;
    /** Every alternatives target: most alternatives first, then by name */
    alternativesTargets: AlternativesTarget[];
}

/** One link (or plain text) in a relation section of an item page. */
export interface RelationEntry {
    /** Visible name */
    name: string;
    /** Site path the name links to (`/item/<slug>` or `/alternatives/<slug>`), or `null` for plain text */
    href: string | null;
    /** Outside product website, shown as a small external link; `null` when none */
    externalUrl: string | null;
}

/** One group of the relations panel on an item page. */
export interface RelationSection {
    /** Stable id: `<type>-outgoing`, `<type>-incoming`, `<type>` for symmetric types, or `related` */
    id: string;
    /** `outgoing` (declared by this item), `incoming` (declared by others), `both` (symmetric types, "Related") */
    direction: 'outgoing' | 'incoming' | 'both';
    /** Section heading, e.g. "Alternatives to Relaybox" */
    heading: string;
    /** The entries, never empty */
    entries: RelationEntry[];
}
