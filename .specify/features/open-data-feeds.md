# Feature: Open data links, `/feed.xml` and items in `llms.txt`

> Status: implemented 2026-12-07 (minimal template). Every directory gets these without a data change. Files:
> `apps/web/src/pages/feed.xml.ts`, `apps/web/src/layouts/BaseLayout.astro`, `apps/web/src/lib/site.ts`,
> `apps/web/src/pages/llms.txt.ts`, `packages/agent-api/src/llms.ts`.

## Goal

People, feed readers and AI agents find the directory's open data from any page: the JSON of every item, the
`llms.txt` entry point and an RSS feed at the conventional `/feed.xml` address. `llms.txt` lists the items
themselves, so an agent can answer "which products does this directory list for X" without a second request.

Nothing that exists today is removed or moved: `/rss.xml`, `/atom.xml`, `/feed.json`, `/items.json`, `/data/*.json`,
the existing `<head>` links and the existing footer links all stay.

## `/feed.xml`

- RSS 2.0, the same entries as `/rss.xml`: the 50 most recently updated items, newest `updated_at` first
  (`buildFeedEntries` of `@ever-works/plugin-rss`, default config).
- Its `atom:link rel="self"` points at `/feed.xml` (`resolveRssConfig({ rssFilename: 'feed.xml' })`); the Atom and
  JSON Feed links stay `/atom.xml` and `/feed.json`.
- `Content-Type: application/rss+xml; charset=utf-8`, the same cache header as `/rss.xml`.
- Every page advertises it in `<head>`: `<link rel="alternate" type="application/rss+xml" title="{site} updates"
  href="/feed.xml">`, placed after the existing `/rss.xml` link (feed readers that take the first RSS link still get
  `/rss.xml`, which has the same entries).

## Footer

The existing "For developers & AI" column carries the three links, so the footer keeps its columns, alignment and
spacing:

| Label | Target | Change |
| --- | --- | --- |
| Open data (JSON) | `/items.json` | new, second in the column |
| llms.txt | `/llms.txt` | already first in the column, unchanged |
| RSS feed | `/feed.xml` | the existing link, which pointed at `/rss.xml` (same entries) |

`/rss.xml` stays linked from `<head>` and from `llms.txt`.

## `llms.txt`

Everything it says today stays, in the same order. A new block comes right after "## Categories" (the site's purpose
and the categories first, as the llms.txt convention orders them):

- One `## {Items} in {Category}` section per used category, in the order of the "## Categories" list, then
  `## Other {items}` for items without a known category. Each item is listed once, under its primary (first)
  category.
- One line per item, sorted by name: `- [Name](https://site/item/<slug>): short description`.
- The short description is the first sentence of the item's description (a sentence ends at `.`, `!` or `?`
  followed by a space and a capital letter, at least 40 characters in, so "Wow! Planner is …" is not cut after "Wow!"),
  cut at 120 characters on a word boundary with `…`. No description: the line stops after the link.
- Size: about 200 bytes per item, so a 5,000-item directory serves about 1 MB (about 250 KB compressed). The long
  form stays in `/llms-full.txt`.

The helpers (`llmsShortDescription`, `buildLlmsItemSections`) live in `@ever-works/agent-api` with unit tests.

## Acceptance

- `/feed.xml` answers the same items as `/rss.xml`, with its own self link.
- Every page has the new `<head>` link and the footer links; nothing else in the page changes.
- `llms.txt` keeps every line it had and adds the item sections after the categories.
