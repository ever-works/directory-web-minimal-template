/**
 * @ever-works/plugin-item-relations
 *
 * Item relations for the Ever Works minimal directory template (data contract item relations v1,
 * `.specify/features/item-relations.md`): resolution of each item's `relations` against the directory, the relations
 * panel of item pages and the `/alternatives/<target>` pages.
 *
 * Parsing of the YAML list (`parseItemRelations`) lives in `@ever-works/core`.
 *
 * @example
 * ```typescript
 * import { createRelationIndex, itemRelationSections } from '@ever-works/plugin-item-relations';
 *
 * const index = createRelationIndex(content.items);
 * const sections = itemRelationSections('flowpilot', index);
 * const pages = index.alternativesTargets; // one /alternatives/<slug> page each
 * ```
 */

export { itemRelationsPlugin } from './plugin';
export { createRelationIndex } from './relation-index';
export { itemRelationSections } from './sections';
export { resolveItemRelations, relationTargetKey } from './resolve-relations';
export { RELATED_SECTION_LABEL, RELATION_TYPES, isAlternativeType, relationTypeDefinition } from './relation-types';
export { ALTERNATIVES_INDEX_PATH, alternativesPath, itemPath, relationTargetSlug } from './paths';
export type {
    AlternativeEntry,
    AlternativesTarget,
    RelationEntry,
    RelationIndex,
    RelationItem,
    RelationLink,
    RelationSection,
    RelationTypeDefinition
} from './types';
