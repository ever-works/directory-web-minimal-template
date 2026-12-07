/**
 * Item lines of `/llms.txt` (`.specify/features/open-data-feeds.md`): every item as
 * `- [Name](https://site/item/<slug>): short description`, grouped under its primary category, so an agent can answer
 * "which products does this directory list for X" from the entry point alone. The long form stays in `/llms-full.txt`.
 */

import type { ItemData } from '@ever-works/core';
import { itemCategoryRefs } from './build';
import type { TaxonomyIndex } from './build';

/** Longest short description, ellipsis included. */
const SHORT_DESCRIPTION_MAX = 120;

/** A sentence end closer to the start than this is part of a name ("Wow! Planner is …"), not the end of a sentence. */
const MIN_SENTENCE_LENGTH = 40;

/** ".", "!" or "?" followed by spaces and a capital letter. */
const SENTENCE_END = /[.!?](?=\s+\p{Lu})/gu;

const TRAILING_PUNCTUATION = /[\s,;:.!?-]+$/;

/** Options of {@link buildLlmsItemSections}. */
export interface LlmsItemSectionsOptions {
    /** Absolute site URL without a trailing slash. */
    siteUrl: string;
    /** Plural item noun as configured (`items_name`, e.g. "Tools"). */
    itemsName: string;
}

function firstSentence(text: string): string {
    for (const match of text.matchAll(SENTENCE_END)) {
        const end = match.index + 1;
        if (end >= MIN_SENTENCE_LENGTH) {
            return text.slice(0, end);
        }
    }
    return text;
}

function truncateOnWord(text: string, max: number): string {
    if (text.length <= max) {
        return text;
    }
    const cut = text.slice(0, max - 1);
    const lastSpace = cut.lastIndexOf(' ');
    let head = cut;
    if (lastSpace > 0) {
        head = cut.slice(0, lastSpace);
    }
    return `${head.replace(TRAILING_PUNCTUATION, '')}…`;
}

/**
 * The first sentence of a description, on one line, cut on a word boundary to at most `max` characters with "…".
 * A sentence ends at ".", "!" or "?" followed by a space and a capital letter, at least 40 characters in.
 *
 * @param description - The item's `description` (anything else gives an empty string)
 * @param max - Longest result, ellipsis included
 * @example
 * llmsShortDescription('Flowpilot runs your team workflows from one board. It also tracks time.');
 * // 'Flowpilot runs your team workflows from one board.'
 */
export function llmsShortDescription(description: unknown, max = SHORT_DESCRIPTION_MAX): string {
    if (typeof description !== 'string') {
        return '';
    }
    const text = description.replace(/\s+/g, ' ').trim();
    return truncateOnWord(firstSentence(text), max);
}

function escapeLinkText(text: string): string {
    return text.replace(/[[\]\\]/g, (character) => `\\${character}`);
}

function itemLine(item: ItemData, siteUrl: string): string {
    const link = `- [${escapeLinkText(item.name)}](${siteUrl}/item/${item.slug})`;
    const description = llmsShortDescription(item.description);
    if (description === '') {
        return link;
    }
    return `${link}: ${description}`;
}

function compareByName(a: ItemData, b: ItemData): number {
    return a.name.localeCompare(b.name) || a.slug.localeCompare(b.slug);
}

function sectionLines(heading: string, items: ItemData[], siteUrl: string): string[] {
    const lines = [`## ${heading}`, ''];
    for (const item of [...items].sort(compareByName)) {
        lines.push(itemLine(item, siteUrl));
    }
    lines.push('');
    return lines;
}

/**
 * The item sections of `/llms.txt`: one `## {Items} in {Category}` section per category that has items, in the
 * order of `categories`, then `## Other {items}` for items whose primary category is not among them. Each item is
 * listed once, under its primary (first) category, sorted by name. Every section ends with a blank line.
 *
 * @param items - Public items of the directory
 * @param categories - Categories in display order (the "## Categories" list of `/llms.txt`)
 * @param taxonomy - Resolves an item's raw category values
 * @param options - Site URL and item noun
 * @returns The lines to append, empty when there is no item
 */
export function buildLlmsItemSections(
    items: readonly ItemData[],
    categories: ReadonlyArray<{ id: string; name: string }>,
    taxonomy: TaxonomyIndex,
    options: LlmsItemSectionsOptions
): string[] {
    const byCategory = new Map<string, ItemData[]>(categories.map((category) => [category.id, []]));
    const others: ItemData[] = [];
    for (const item of items) {
        const primary = itemCategoryRefs(item, taxonomy)[0];
        const group = primary && byCategory.get(primary.id);
        if (group) {
            group.push(item);
        } else {
            others.push(item);
        }
    }

    const lines: string[] = [];
    for (const category of categories) {
        const group = byCategory.get(category.id) ?? [];
        if (group.length > 0) {
            lines.push(...sectionLines(`${options.itemsName} in ${category.name}`, group, options.siteUrl));
        }
    }
    if (others.length > 0) {
        lines.push(...sectionLines(`Other ${options.itemsName.toLowerCase()}`, others, options.siteUrl));
    }
    return lines;
}
