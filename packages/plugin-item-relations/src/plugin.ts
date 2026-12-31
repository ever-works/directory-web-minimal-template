/**
 * Item relations plugin factory.
 *
 * In `onDataLoaded` it resolves every item's `relations` against the loaded (public) items and writes the result back
 * to `item.relations`, so every later reader (`/items.json`, pages) sees resolved relations. An item left with no
 * relation has no `relations` key.
 */

import type { Plugin } from '@ever-works/plugins';
import { createRelationIndex } from './relation-index';

/**
 * Create an item relations plugin instance.
 *
 * @returns A {@link Plugin} that resolves item relations in `onDataLoaded`
 *
 * @example
 * ```typescript
 * import { definePlugins } from '@ever-works/plugins';
 * import { itemRelationsPlugin } from '@ever-works/plugin-item-relations';
 *
 * export const plugins = definePlugins([itemRelationsPlugin()]);
 * ```
 */
export function itemRelationsPlugin(): Plugin {
    return {
        id: 'item-relations',
        name: 'Item Relations Plugin',
        version: '0.1.0',
        description:
            'Resolves item relations (alternatives, competitors, integrations, …) and finds the alternatives pages.',

        hooks: {
            async onDataLoaded(data, { log }) {
                const index = createRelationIndex(data.items);
                let total = 0;

                for (const item of data.items) {
                    const resolved = index.relationsOf(item.slug);
                    if (resolved.length > 0) {
                        item.relations = resolved;
                        total += resolved.length;
                    } else {
                        delete item.relations;
                    }
                }

                if (total > 0) {
                    log.info(
                        `Resolved ${total} relations across ${data.items.length} items; ${index.alternativesTargets.length} alternatives pages`
                    );
                }

                return data;
            }
        }
    };
}
