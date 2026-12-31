/**
 * One entry of an item's optional `relations` list (data contract item relations v1,
 * `.specify/features/item-relations.md`).
 *
 * After parsing, `type` is normalized (lowercase, `_` separators) and at least one of `item` / `name` is set.
 * After resolution by `@ever-works/plugin-item-relations`, an entry whose `item` names a public item keeps only
 * `{ type, item }`, and one whose `item` is unknown falls back to `{ type, name, url? }`.
 */
export interface ItemRelation {
    /** Relation type, e.g. `alternative_to`, `integrates_with`, or a type the template does not know yet */
    type: string;

    /** Slug of an item of the same directory */
    item?: string;

    /** Name of a product outside the directory */
    name?: string;

    /** Website of that outside product (`http:` / `https:` only) */
    url?: string;
}

/**
 * Item data type — represents a single directory item.
 * Parsed from `.content/data/<slug>/<slug>.yml`.
 *
 * Matches the full Next.js template's data format for compatibility.
 */
export interface ItemData {
    /** Unique identifier, derived from directory name */
    id: string;

    /** Display name of the item */
    name: string;

    /** URL-safe slug, same as directory name */
    slug: string;

    /** Short description of the item */
    description: string;

    /** External URL for the item (e.g., project homepage) */
    source_url: string;

    /** Category ID(s) this item belongs to. Single string or array. */
    category: string | string[];

    /** Tag IDs associated with this item */
    tags: string[];

    /** Collection ID this item belongs to (platform contract) */
    collection?: string;

    /** Collection IDs this item belongs to (legacy/import compatibility) */
    collections?: string[];

    /** Whether this item is featured/promoted */
    featured?: boolean;

    /** URL to the item's icon or logo image */
    icon_url?: string;

    /** Brand name associated with the item */
    brand?: string;

    /** URL to the brand's logo image */
    brand_logo_url?: string;

    /** Array of screenshot/image URLs for the item */
    images?: string[];

    /** Publisher name for display */
    publisher?: string;

    /** Last update timestamp in 'yyyy-MM-dd HH:mm' format */
    updated_at: string;

    /** Approval status. Only 'approved' items are shown publicly. */
    status: 'draft' | 'pending' | 'approved' | 'rejected';

    /** Optional markdown content body */
    markdown?: string;

    /**
     * Domain-specific metadata bucket.
     * Used by vertical templates (jobs, events, real-estate) for custom fields
     * like location, price, salary, date, etc.
     * Prefer `meta.fieldName` over top-level custom fields for type clarity.
     */
    meta?: Record<string, unknown>;

    /**
     * Relations to other items of the directory or to outside products. Set only when the item has at least one
     * usable relation. See {@link ItemRelation}.
     */
    relations?: ItemRelation[];

    /**
     * Pass-through for any additional fields in the YAML.
     * The full template has fields like location, submitted_by, etc.
     * These are preserved but not used by built-in components.
     */
    [key: string]: unknown;
}
