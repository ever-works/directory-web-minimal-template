/**
 * The relation index: every item's resolved relations, the relations pointing at each item, and the alternatives
 * targets, computed once per content load.
 */

import type { ItemRelation } from '@ever-works/core';
import { relationTargetSlug } from './paths';
import { relationTypeDefinition } from './relation-types';
import { resolveItemRelations } from './resolve-relations';
import type { AlternativesTarget, RelationIndex, RelationItem, RelationLink } from './types';

/** An alternatives target while the index is being built. */
interface TargetDraft {
    slug: string;
    name: string;
    item: string | null;
    url: string | null;
    /** Alternative item slug → open-source mark */
    alternatives: Map<string, boolean>;
}

/** Work out the target of a resolved relation. */
function linkOf(source: string, relation: ItemRelation, isItem: (slug: string) => boolean): RelationLink {
    if (relation.item !== undefined) {
        return { source, relation, targetSlug: relation.item, targetItem: relation.item };
    }
    const targetSlug = relationTargetSlug(relation.name ?? '');
    const hasSlug = targetSlug !== '';
    let targetItem: string | null = null;
    if (hasSlug && isItem(targetSlug)) {
        targetItem = targetSlug;
    }
    return { source, relation, targetSlug, targetItem };
}

/** Featured items sort before the others. */
function featuredRank(item: RelationItem | undefined): number {
    if (item?.featured === true) {
        return 0;
    }
    return 1;
}

/** Display name of an alternatives target: the item's name, or the outside product's name as written. */
function targetNameOf(link: RelationLink, bySlug: ReadonlyMap<string, RelationItem>): string {
    if (link.targetItem !== null) {
        return bySlug.get(link.targetItem)?.name ?? link.targetItem;
    }
    return link.relation.name ?? '';
}

function compareByName(a: { name: string; slug: string }, b: { name: string; slug: string }): number {
    return a.name.localeCompare(b.name) || a.slug.localeCompare(b.slug);
}

/**
 * Build the relation index of a set of public items.
 *
 * Alternatives pages (item relations v1): `/alternatives/<target>` lists every item that declares `alternative_to` or
 * `open_source_alternative_to` toward the target. When the target is an item, the items that the target itself
 * declares as alternatives are listed on its page too, because being an alternative works both ways. An item is
 * marked open source only on the page of a target it declared `open_source_alternative_to` toward.
 *
 * @param items - The public (approved) items of the directory
 * @returns The index; building it does not change the items
 *
 * @example
 * ```typescript
 * const index = createRelationIndex(content.items);
 * index.alternativesFor('relaybox')?.alternatives; // [{ slug: 'flowpilot', openSource: true }, …]
 * ```
 */
export function createRelationIndex(items: readonly RelationItem[]): RelationIndex {
    const bySlug = new Map<string, RelationItem>();
    for (const item of items) {
        bySlug.set(item.slug, item);
    }
    const isItem = (slug: string) => bySlug.has(slug);

    const resolvedBySlug = new Map<string, ItemRelation[]>();
    const outgoing = new Map<string, RelationLink[]>();
    const incoming = new Map<string, RelationLink[]>();
    const drafts = new Map<string, TargetDraft>();

    const ensureTarget = (slug: string, name: string, item: string | null): TargetDraft => {
        let draft = drafts.get(slug);
        if (!draft) {
            draft = { slug, name, item, url: null, alternatives: new Map() };
            drafts.set(slug, draft);
        }
        return draft;
    };
    const addAlternative = (draft: TargetDraft, slug: string, openSource: boolean) => {
        const marked = draft.alternatives.get(slug) === true;
        draft.alternatives.set(slug, marked || openSource);
    };

    // Slug order, so that the first written name of an outside product does not depend on file system order.
    const ordered = [...items].sort((a, b) => a.slug.localeCompare(b.slug));
    for (const item of ordered) {
        const resolved = resolveItemRelations(item, isItem);
        if (resolved.length === 0) {
            continue;
        }
        resolvedBySlug.set(item.slug, resolved);
        const links = resolved.map((relation) => linkOf(item.slug, relation, isItem));
        outgoing.set(item.slug, links);

        for (const link of links) {
            if (link.targetItem !== null) {
                const list = incoming.get(link.targetItem) ?? [];
                list.push(link);
                incoming.set(link.targetItem, list);
            }

            const definition = relationTypeDefinition(link.relation.type);
            const isAlternative = definition?.alternative === true;
            const hasPage = link.targetSlug !== '';
            if (!definition || !isAlternative || !hasPage) {
                continue;
            }

            const target = ensureTarget(link.targetSlug, targetNameOf(link, bySlug), link.targetItem);
            const isOutsideProduct = target.item === null;
            const hasNoUrlYet = target.url === null;
            const relationUrl = link.relation.url;
            if (isOutsideProduct && hasNoUrlYet && relationUrl !== undefined) {
                target.url = relationUrl;
            }
            addAlternative(target, item.slug, definition.openSource);

            if (link.targetItem !== null) {
                const reverse = ensureTarget(item.slug, item.name, item.slug);
                addAlternative(reverse, link.targetItem, false);
            }
        }
    }

    const featuredFirst = (a: string, b: string) => {
        const itemA = bySlug.get(a);
        const itemB = bySlug.get(b);
        const byFeatured = featuredRank(itemA) - featuredRank(itemB);
        if (byFeatured !== 0) {
            return byFeatured;
        }
        return compareByName({ name: itemA?.name ?? a, slug: a }, { name: itemB?.name ?? b, slug: b });
    };

    const targets: AlternativesTarget[] = [...drafts.values()].map((draft) => ({
        slug: draft.slug,
        name: draft.name,
        item: draft.item,
        url: draft.url,
        alternatives: [...draft.alternatives.keys()]
            .sort(featuredFirst)
            .map((slug) => ({ slug, openSource: draft.alternatives.get(slug) === true }))
    }));
    const targetsBySlug = new Map(targets.map((target) => [target.slug, target]));
    const alternativesTargets = [...targets].sort(
        (a, b) => b.alternatives.length - a.alternatives.length || compareByName(a, b)
    );

    const sortedIncoming = new Map<string, RelationLink[]>();
    for (const [slug, links] of incoming) {
        const sorted = [...links].sort((a, b) =>
            compareByName(
                { name: bySlug.get(a.source)?.name ?? a.source, slug: a.source },
                { name: bySlug.get(b.source)?.name ?? b.source, slug: b.source }
            )
        );
        sortedIncoming.set(slug, sorted);
    }

    return {
        item: (slug) => bySlug.get(slug),
        relationsOf: (slug) => resolvedBySlug.get(slug) ?? [],
        outgoingOf: (slug) => outgoing.get(slug) ?? [],
        incomingOf: (slug) => sortedIncoming.get(slug) ?? [],
        alternativesFor: (slug) => targetsBySlug.get(slug),
        alternativesTargets
    };
}
