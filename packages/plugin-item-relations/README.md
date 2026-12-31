# @ever-works/plugin-item-relations

Item relations for the minimal directory template (data contract item relations v1, shared with the full template;
spec: `.specify/features/item-relations.md`). A data repository lists relations in an item's YAML; this package
resolves them against the directory, builds the relations panel of item pages and finds the `/alternatives/<target>`
pages. Build time only, zero runtime JavaScript.

```yaml
# data/flowpilot/flowpilot.yml
relations:
  - type: open_source_alternative_to
    name: Relaybox Cloud
    url: https://relaybox.example.com
  - type: alternative_to
    item: taskwire
  - type: integrates_with
    item: acme-chat
```

## Usage

```typescript
import { definePlugins } from '@ever-works/plugins';
import { itemRelationsPlugin } from '@ever-works/plugin-item-relations';

export const plugins = definePlugins([itemRelationsPlugin()]);
```

The plugin's `onDataLoaded` writes the resolved relations back to `item.relations` (no key when none is left). Pages
use the index:

```typescript
import { createRelationIndex, itemRelationSections } from '@ever-works/plugin-item-relations';

const index = createRelationIndex(content.items);
itemRelationSections('flowpilot', index); // panel sections of the Flowpilot page
index.alternativesFor('relaybox-cloud'); // the /alternatives/relaybox-cloud page, or undefined (404)
index.alternativesTargets; // the /alternatives index: most alternatives first, then by name
```

## Rules

- Parsing (type normalization, `http(s)` URLs only, bad entries skipped) is `parseItemRelations` in
  `@ever-works/core`.
- `item` naming a public item → `{ type, item }`; unknown with a `name` → `{ type, name, url? }`; unknown without a
  `name` → skipped. Self relations and repeated `type` + target are skipped.
- Target slug: the item slug, or the outside name slugified (`relationTargetSlug`). An outside name whose slug is an
  item's slug is that item.
- `alternative_to` / `open_source_alternative_to` feed `/alternatives/<target>`, in both directions when the target is
  an item. Open-source marks come from `open_source_alternative_to` toward that target.
- Labels: `RELATION_TYPES`. Unknown types are kept and shown under "Related".

## Fixture

`fixtures/content/` is a small data repository with invented products that uses every rule above. From `apps/web`:

```bash
CONTENT_PATH=../../packages/plugin-item-relations/fixtures/content ENABLE_ISR=false pnpm build
```
