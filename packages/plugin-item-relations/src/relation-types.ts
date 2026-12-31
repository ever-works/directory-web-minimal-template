/**
 * The relation types the template names (item relations v1). A type that is not listed here is still kept and shown
 * under "Related"; adding a type later means adding one row.
 */

import type { RelationTypeDefinition } from './types';

/** Heading of the section that collects relation types the template does not know yet. */
export const RELATED_SECTION_LABEL = 'Related';

/** Known relation types, in the order their sections appear on an item page. */
export const RELATION_TYPES: readonly RelationTypeDefinition[] = [
    {
        type: 'alternative_to',
        outgoingLabel: 'Alternative to',
        incomingLabel: 'Alternatives to {name}',
        symmetric: false,
        alternative: true,
        openSource: false
    },
    {
        type: 'open_source_alternative_to',
        outgoingLabel: 'Open-source alternative to',
        incomingLabel: 'Open-source alternatives to {name}',
        symmetric: false,
        alternative: true,
        openSource: true
    },
    {
        type: 'competitor_of',
        outgoingLabel: 'Competitors',
        incomingLabel: 'Competitors',
        symmetric: true,
        alternative: false,
        openSource: false
    },
    {
        type: 'integrates_with',
        outgoingLabel: 'Integrates with',
        incomingLabel: 'Integrates with',
        symmetric: true,
        alternative: false,
        openSource: false
    },
    {
        type: 'built_on',
        outgoingLabel: 'Built on',
        incomingLabel: 'Built on {name}',
        symmetric: false,
        alternative: false,
        openSource: false
    },
    {
        type: 'fork_of',
        outgoingLabel: 'Fork of',
        incomingLabel: 'Forks of {name}',
        symmetric: false,
        alternative: false,
        openSource: false
    },
    {
        type: 'replaces',
        outgoingLabel: 'Replaces',
        incomingLabel: 'Replaced by',
        symmetric: false,
        alternative: false,
        openSource: false
    }
];

const DEFINITIONS = new Map(RELATION_TYPES.map((definition) => [definition.type, definition]));

/**
 * The definition of a normalized relation type.
 *
 * @returns The definition, or `undefined` for a type the template does not know yet
 */
export function relationTypeDefinition(type: string): RelationTypeDefinition | undefined {
    return DEFINITIONS.get(type);
}

/** Whether a normalized type feeds `/alternatives/<target>` (`alternative_to`, `open_source_alternative_to`). */
export function isAlternativeType(type: string): boolean {
    return relationTypeDefinition(type)?.alternative === true;
}
