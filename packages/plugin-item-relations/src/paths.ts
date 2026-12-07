/**
 * Target slugs and site paths of item relations. Both templates use the same rule and the same URLs.
 */

/**
 * Slug of an outside product's name: lowercase, accents stripped (NFKD, combining marks removed), every run of
 * characters outside `a-z0-9` turned into one `-`, `-` trimmed at both ends.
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
    return name
        .trim()
        .toLowerCase()
        .normalize('NFKD')
        .replace(/[̀-ͯ]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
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
