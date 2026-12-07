# Feature: Item relations and alternatives pages

> Status: implemented 2026-12-07 (minimal template). Data contract: item relations v1, shared with the full
> Next.js template (`ever-works/directory-web-template`, spec 070 `docs/spec/070-item-relations/spec.md`); both
> templates must give the same URLs and the same behaviour. Plugin: `packages/plugin-item-relations`. Parsing:
> `packages/core/src/relations.ts`. Pages: `apps/web/src/pages/alternatives/`, the item page and `/items.json`.

## Goal

A data repository can say how its items relate to each other and to products outside the directory: "Flowpilot is an
open-source alternative to Relaybox", "Flowpilot integrates with Acme Chat", "Taskwire is a fork of Flowpilot". The
site shows these relations on item pages, builds one `/alternatives/<target>` page per product that has alternatives,
an `/alternatives` index, and adds the relations to the open data (`/items.json`).

A data repository without `relations` renders exactly the same pages as before: no new section, no new page, no new
navigation entry.

## Data contract (v1)

In the item's own YAML, `data/<slug>/<slug>.yml`, as an optional top-level list `relations`. Nothing else in the data
repository changes: no new file, no config key.

```yaml
name: Flowpilot
description: Workflow automation you can host yourself.
source_url: https://flowpilot.example.org
category: workflow-automation
relations:
  - type: open_source_alternative_to
    name: Relaybox Cloud
    url: https://relaybox.example.com
  - type: alternative_to
    item: taskwire        # slug of an item of THIS directory
  - type: integrates_with
    item: acme-chat
  - type: built_on
    name: Quarkline
    url: https://quarkline.example.net
```

| Field | Required | Meaning |
| --- | --- | --- |
| `type` | yes | The relation, one word or snake_case phrase. Read case-insensitively; spaces and hyphens count as `_` (`Alternative To`, `alternative-to` = `alternative_to`). |
| `item` | one of `item` / `name` | Slug of an item of the same directory. |
| `name` | one of `item` / `name` | Name of a product outside the directory (shown as text). |
| `url` | no | That outside product's website. Only `http:` / `https:` URLs are used; anything else is ignored. |

Rules a reader applies, in this order:

1. `relations` missing, `null`, not a list, or empty: the item renders exactly as before.
2. An entry that is not a mapping, has no `type`, or has neither `item` nor `name`: skipped, never an error.
   `item` and `name` are trimmed and every run of whitespace becomes one space; a value longer than 200 characters
   is ignored (not cut), as in the full template, so its entry is skipped when no other target remains.
3. Unknown keys inside an entry are ignored (room for later fields such as `note`).
4. `item` set and it names a public item (approved; the minimal template has no deleted state): the relation points
   at that item, and the entry keeps only `{type, item}`. `item` set but unknown (or not public) and `name` also set:
   falls back to the outside product `name`/`url`. `item` unknown and no `name`: skipped.
5. An item that points at itself: skipped. An outside `name` whose slug equals the item's own slug is the item
   itself and is skipped too.
6. The same `type` + target twice: kept once (the first one). Two entries have the same target when they name the
   same item, or when their target slugs (below) are equal.

### Type normalization

`type` is trimmed, lowercased, every run of spaces, hyphens and underscores becomes one `_`, and leading or trailing
`_` are removed. `Open Source Alternative To` → `open_source_alternative_to`. A `type` that is empty after this, has
a character outside `a-z`, `0-9` and `_` (`uses (sometimes)`, `built/on`), is longer than 200 characters, or is not a
string, skips the entry (the full template drops these types too).

### Target slug

The target of a relation is the item's slug for an item. For an outside product it is its `name` slugified:
lowercase, accents stripped (NFKD, combining marks U+0300–U+036F removed), every run of characters outside `a-z0-9`
turned into one `-`, `-` trimmed at both ends (`Acme Teams` → `acme-teams`, `Relaybox.app` → `relaybox-app`,
`Café Señor` → `cafe-senor`). This is the same rule `@ever-works/core` already uses for taxonomy aliases.

When an outside name's slug equals an item's slug, the outside name and the item are the same target: the item page
links to that item, the relation counts as incoming on that item's page, and it feeds that item's alternatives page.
The JSON output still shows the entry as written (`name` / `url`). A name that slugifies to an empty string gets no
alternatives page; the relation still shows on the item page, as plain text. So does a name whose slug is longer than
251 characters (NFKD can lengthen a name: `ﬃ` is `ffi`): the page would be the folder `alternatives/<slug>/`, and a
file name holds at most 255 bytes, so a longer slug would fail the build. The full template uses the same limit.

## Relation types v1

| `type` | On the item that declares it | On the target item's page (incoming) | Feeds `/alternatives/<target>` |
| --- | --- | --- | --- |
| `alternative_to` | "Alternative to" | "Alternatives to {name}" | yes |
| `open_source_alternative_to` | "Open-source alternative to" | "Open-source alternatives to {name}" | yes (marked open source) |
| `competitor_of` | "Competitors" (symmetric: both directions merge) | "Competitors" | no |
| `integrates_with` | "Integrates with" (symmetric) | "Integrates with" | no |
| `built_on` | "Built on" | "Built on {name}" | no |
| `fork_of` | "Fork of" | "Forks of {name}" | no |
| `replaces` | "Replaces" | "Replaced by" | no |

A type the template does not know yet is kept in the JSON output and rendered under a generic "Related" section on
the item that declares it and, when the target is an item, on the target's page too (an unknown type has no known
direction, so both sides show it the same way). Adding a type later means adding one row to `RELATION_TYPES` in
`packages/plugin-item-relations/src/relation-types.ts`.

## Item page

- A panel `[data-component="item-relations"]` after the write-up, before "Suggest an edit", with one group per
  relation section, in the table order: for each type, the outgoing group then the incoming group (symmetric types
  merge both directions into one group), then "Related". Each group is a heading and a list of links.
- Outgoing alternative types (`alternative_to`, `open_source_alternative_to`) link each target to its
  `/alternatives/<target-slug>` page. An outside product also gets a small external link to its `url`
  (`rel="nofollow noopener noreferrer"`, new tab). A target whose slug is empty is plain text.
- Other outgoing types link an item target to its item page; an outside product is plain text plus the small external
  link when it has a `url`.
- Incoming groups list the items that declare the relation, linked to their item pages, sorted by name. Outgoing
  groups keep the order the data repository wrote.
- When the item has an alternatives page, the panel ends with a link "{name} alternatives ({N})" to it: the title of that page with its count.
- The existing similar-items section is titled "Alternatives to {name}". When the panel shows the incoming
  "Alternatives to {name}" group, that section is titled "Similar to {name}" instead, so the page never has two
  headings with the same text (`docs/questions.md` Q32). Its content is unchanged.
- No relation: no panel, no change to the page.

## Alternatives pages

- `/alternatives/<target-slug>`: every item that declares `alternative_to` or `open_source_alternative_to` toward
  the target. When the target is an item of the directory, the items that this target itself declares as
  `alternative_to` / `open_source_alternative_to` are listed too (being an alternative works both ways). Outside
  products the target declares are not listed (they have no card).
- An alternative is marked "Open source" when it declared `open_source_alternative_to` toward this target. An item
  listed because the target declared the relation toward it is not marked (the target is the open-source one).
- Order: featured first, then name. The list uses the existing item card (`DirectoryCard`); the mark is a quiet note
  on the card's host line (`[data-part="note"]`).
- Title "{Name} alternatives", an intro for the target: for an item its logo, description and links to its page and
  website; for an outside product a line with its website (`rel="nofollow noopener noreferrer"`).
- The page does not exist (404) when the target has no alternative.
- `/alternatives`: index of every target that has at least one alternative, most alternatives first, then name. It
  does not exist when no target has an alternative.
- Both kinds of pages are in the sitemap when they exist (`@astrojs/sitemap` lists every built page).
- The footer's "Explore" column links to `/alternatives` only when that page exists.

## Open data

`/items.json` gives each item `relations` (the resolved entries, `{type, item?, name?, url?}`) only when it has at
least one. Items without relations are unchanged.

## Where the code lives

| Part | Package / file |
| --- | --- |
| `ItemRelation` type, `ItemData.relations`, `normalizeRelationType`, `parseItemRelations` (rules 1-3, type normalization, URL filter) | `@ever-works/core` (`src/relations.ts`), called by the item loader |
| Relation types, target slug, resolution against public items (rules 4-6), relation index (outgoing, incoming, alternatives), item page sections, plugin factory | `@ever-works/plugin-item-relations` |
| One relation index per content load | `apps/web/src/lib/relations.ts` |
| Panel markup | `@ever-works/ui` `ItemRelations.astro`; card note in `renderDirectoryCard` (`note` field, optional) |
| Pages | `apps/web/src/pages/item/[slug].astro`, `alternatives/[slug].astro`, `alternatives/[...index].astro`, `items.json.ts` |

The plugin's `onDataLoaded` writes the resolved relations back to `item.relations` (or removes the key when none are
left), so every later reader sees resolved data. The page helpers resolve again on their own, so the pages stay
correct if a site removes the plugin from `plugins.config.ts`.

## Fixture

`packages/plugin-item-relations/fixtures/content/` is a small data repository with invented products that uses every
relation type, an unknown type, a bad URL, an unknown item with and without a `name` fallback, a self relation and a
duplicate. Render it with:

```bash
CONTENT_PATH=../../packages/plugin-item-relations/fixtures/content ENABLE_ISR=false pnpm --filter @ever-works/web-minimal build
```

## Acceptance

- Unit tests cover type normalization, the slug rule, parsing (bad entries, URL filter, unknown keys), resolution
  (unknown item with and without fallback, self, duplicates, name equal to an item slug), the alternatives index
  (both directions, open-source mark, order, empty slug, index order), item page sections (labels, symmetric merge,
  unknown type, links) and the fixture loaded through the real loader.
- A build of a data repository without `relations` produces the same pages as before, apart from the footer and
  `<head>` links of `.specify/features/open-data-feeds.md`.

## Not in scope

- Relations in `/data/items/<slug>.json`, the MCP `get_item` tool and the item's Markdown twin. They can reuse the
  same index later.
- Writing relations: the data repository, people and the platform pipeline own the data.
