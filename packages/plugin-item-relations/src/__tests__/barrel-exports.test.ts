import { describe, it, expect } from 'vitest';
import * as exports from '../index';

describe('@ever-works/plugin-item-relations barrel exports', () => {
    it('exports the plugin factory, the index and the page helpers', () => {
        expect(exports.itemRelationsPlugin).toBeTypeOf('function');
        expect(exports.createRelationIndex).toBeTypeOf('function');
        expect(exports.itemRelationSections).toBeTypeOf('function');
        expect(exports.resolveItemRelations).toBeTypeOf('function');
        expect(exports.relationTargetKey).toBeTypeOf('function');
    });

    it('exports the relation types and paths', () => {
        expect(exports.RELATION_TYPES).toHaveLength(7);
        expect(exports.RELATED_SECTION_LABEL).toBe('Related');
        expect(exports.relationTypeDefinition).toBeTypeOf('function');
        expect(exports.isAlternativeType).toBeTypeOf('function');
        expect(exports.relationTargetSlug).toBeTypeOf('function');
        expect(exports.itemPath).toBeTypeOf('function');
        expect(exports.alternativesPath).toBeTypeOf('function');
        expect(exports.ALTERNATIVES_INDEX_PATH).toBe('/alternatives');
    });
});
