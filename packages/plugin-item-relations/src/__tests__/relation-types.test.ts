import { describe, it, expect } from 'vitest';
import { RELATION_TYPES, isAlternativeType, relationTypeDefinition } from '../relation-types';

describe('RELATION_TYPES', () => {
    it('names the seven v1 types in display order', () => {
        expect(RELATION_TYPES.map((definition) => definition.type)).toEqual([
            'alternative_to',
            'open_source_alternative_to',
            'competitor_of',
            'integrates_with',
            'built_on',
            'fork_of',
            'replaces'
        ]);
    });

    it('carries the contract labels', () => {
        const labels = RELATION_TYPES.map((d) => [d.type, d.outgoingLabel, d.incomingLabel]);
        expect(labels).toEqual([
            ['alternative_to', 'Alternative to', 'Alternatives to {name}'],
            ['open_source_alternative_to', 'Open-source alternative to', 'Open-source alternatives to {name}'],
            ['competitor_of', 'Competitors', 'Competitors'],
            ['integrates_with', 'Integrates with', 'Integrates with'],
            ['built_on', 'Built on', 'Built on {name}'],
            ['fork_of', 'Fork of', 'Forks of {name}'],
            ['replaces', 'Replaces', 'Replaced by']
        ]);
    });

    it('makes only competitor_of and integrates_with symmetric', () => {
        expect(RELATION_TYPES.filter((d) => d.symmetric).map((d) => d.type)).toEqual(['competitor_of', 'integrates_with']);
    });
});

describe('relationTypeDefinition / isAlternativeType', () => {
    it('finds known types and leaves unknown ones undefined', () => {
        expect(relationTypeDefinition('fork_of')?.outgoingLabel).toBe('Fork of');
        expect(relationTypeDefinition('inspired_by')).toBeUndefined();
    });

    it('feeds alternatives pages only from the two alternative types', () => {
        expect(isAlternativeType('alternative_to')).toBe(true);
        expect(isAlternativeType('open_source_alternative_to')).toBe(true);
        expect(isAlternativeType('competitor_of')).toBe(false);
        expect(isAlternativeType('inspired_by')).toBe(false);
        expect(relationTypeDefinition('open_source_alternative_to')?.openSource).toBe(true);
        expect(relationTypeDefinition('alternative_to')?.openSource).toBe(false);
    });
});
