/**
 * Target slugs and site paths of item relations. Both templates use the same rule and the same URLs.
 */

/**
 * Longest target slug that gets an `/alternatives/<slug>` page. The page is written as the folder
 * `alternatives/<slug>/`, and a file name holds at most 255 bytes (ext4, NTFS); the full template uses the same
 * limit. NFKD can lengthen a name (one ligature is several letters), so the limit is on the slug, not the name.
 */
export const MAX_TARGET_SLUG_LENGTH = 251;

/**
 * Slug of an outside product's name: lowercase, accents stripped (NFKD, combining marks removed), every run of
 * characters outside `a-z0-9` turned into one `-`, `-` trimmed at both ends. Empty (no alternatives page) when
 * nothing is left or the slug is longer than {@link MAX_TARGET_SLUG_LENGTH}.
 *
 * @example
 * ```typescript
 * relationTargetSlug('Acme Teams'); // 'acme-teams'
 * relationTargetSlug('Relaybox.app'); // 'relaybox-app'
 * relationTargetSlug('Café Señor'); // 'cafe-senor'
 * relationTargetSlug('***'); // '' (no alternatives page)
 * ```
 */
export function relationTargetSlug(name: string): string {
    const slug = name
        .trim()
        .toLowerCase()
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
    if (slug.length > MAX_TARGET_SLUG_LENGTH) {
        return '';
    }
    return slug;
}

/** Path of an item page: `/item/<slug>`. */
export function itemPath(slug: string): string {
    return `/item/${slug}`;
}

/** Path of an alternatives page: `/alternatives/<target-slug>`. */
export function alternativesPath(targetSlug: string): string {
    return `/alternatives/${targetSlug}`;
}

/** Path of the alternatives index. */
export const ALTERNATIVES_INDEX_PATH = '/alternatives';
