# Feature: Agent Access (AI-agent discovery, read API and MCP)

> Status: implemented 2026-11-21 (minimal template); A2A agent and agent search added 2026-12-06. Shared contract
> with the full Next.js template (`ever-works/directory-web-template`, Specs 062 and 069 there), so an agent that
> learns one Ever Works directory can use all of them.

## Goal

Every Ever Works directory must be easy for AI agents (ChatGPT, Claude, Perplexity, Gemini, coding agents, custom
MCP clients) to **discover**, **read**, and **query** — without scraping HTML and without an account.

Three layers, each usable on its own:

1. **Discovery** — `llms.txt`, `robots.txt`, `<link>` tags, `/.well-known/*` documents tell an agent what exists.
2. **Read API** — static, cacheable JSON files (work on any static host: Cloudflare, Vercel, nginx, S3).
3. **MCP** — a stateless Model Context Protocol server at `/mcp` (Streamable HTTP) with search/list/get tools.
4. **A2A and agent search** — a stateless A2A agent at `/a2a` (JSON-RPC, Agent Card at
   `/.well-known/agent-card.json`) and a Markdown site search at `/.well-known/search?q=` advertised by the
   `agent:*` meta tags. Served wherever `/mcp` is.

The read API is the source of truth. The MCP server is a thin query layer over the same data.

## Contract v1 (identical in both templates)

All URLs below are relative to the directory's origin. Every document that contains links uses **absolute** URLs
(`SITE_URL` / Astro `site`, falling back to `config.app_url`).

### Discovery

| Path | Type | Notes |
| --- | --- | --- |
| `/llms.txt` | `text/plain` | llmstxt.org index. Sections: summary, how to query (Read API, MCP, OpenAPI), categories with links, Markdown mirrors, feeds. |
| `/llms-full.txt` | `text/plain` | Whole directory as Markdown for one-shot ingestion. |
| `/robots.txt` | `text/plain` | Allows all crawlers incl. AI crawlers by default; **must not** disallow `/data/`, `/llms*.txt`, `/mcp`, `/.well-known/`. Absolute `Sitemap:` line. |
| `/.well-known/mcp.json` | JSON | MCP server card: `{ "name", "title", "description", "version", "url": "<abs>/mcp", "transport": "streamable-http", "tools": [names], "documentation": "<abs>/llms.txt" }` |
| `/.well-known/api-catalog` | `application/linkset+json` | RFC 9727 API catalog: one linkset entry anchored at `<abs>/data/` with `service-desc` → `<abs>/data/openapi.json`, `service-doc` → `<abs>/llms.txt`. |
| `/.well-known/agent-card.json`, `/.well-known/agent.json` | JSON | A2A Agent Card (see *A2A agent*). Only emitted when the host serves `/a2a`. |
| `/.well-known/search?q={query}` | `text/markdown` | Agent search (see *Agent search*). Only where the host runs code. |
| HTML `<head>` | — | `<meta name="agent:instructions|agent:endpoint|agent:method|agent:documentation">` when `/.well-known/search` is served, `<link rel="alternate" type="application/json" href="/data/items.json">`, `<link rel="service-desc" type="application/openapi+json" href="/data/openapi.json">`, `<link rel="alternate" type="text/plain" title="llms.txt" href="/llms.txt">`, per-page Markdown twin where available. |

### Read API (GET, JSON, `Access-Control-Allow-Origin: *`)

The namespace is `/data/` (not `/api/`) so it can never collide with a template's own server API routes.

| Path | Body |
| --- | --- |
| `/data/directory.json` | `DirectoryInfo` |
| `/data/items.json` | `{ "version": 1, "total": n, "items": ItemSummary[] }` |
| `/data/items/{slug}.json` | `ItemDetail` |
| `/data/categories.json` | `{ "version": 1, "total": n, "categories": CategoryEntry[] }` |
| `/data/tags.json` | `{ "version": 1, "total": n, "tags": TagEntry[] }` |
| `/data/openapi.json` | OpenAPI 3.1 document describing the five endpoints above and the `/mcp` endpoint. |

The legacy `/items.json` endpoint stays (backward compatible).

```ts
interface DirectoryInfo {
    version: 1;
    name: string;              // config.company_name
    description: string;       // homepage hero description / header.md first paragraph / generated
    url: string;               // absolute site URL
    item_name: string;         // singular, e.g. "Tool"
    items_name: string;        // plural
    counts: { items: number; categories: number; tags: number; collections: number; comparisons: number };
    updated_at: string | null; // newest item updated_at
    data_repository: string | null; // public Git URL of the data repo when known (agents may clone it)
    submit_url: string | null; // absolute URL of the "submit an item" page when enabled
    endpoints: { items: string; item: string /* with {slug} */; categories: string; tags: string; openapi: string;
                 llms: string; llms_full: string; sitemap: string; mcp: string | null };
    generator: 'ever-works-minimal' | 'ever-works';
}

interface ItemSummary {
    slug: string;
    name: string;
    description: string;
    url: string;               // absolute URL of the item page on this directory
    website: string | null;    // the item's own website (source_url)
    categories: string[];      // display names
    category_ids: string[];    // ids from categories.yml (slugified when unknown)
    tags: string[];            // display names
    tag_ids: string[];
    featured: boolean;
    logo: string | null;       // icon_url, else brand_logo_url
    updated_at: string | null;
}

interface ItemDetail extends ItemSummary {
    markdown: string | null;   // raw Markdown body
    markdown_url: string;      // absolute URL of the item's Markdown twin
    images: string[];
    brand: string | null;
    publisher: string | null;
    related: string[];         // slugs of similar items (shared tags/categories)
}

interface CategoryEntry { id: string; name: string; description: string | null; count: number; url: string }
interface TagEntry { id: string; name: string; count: number; url: string }
```

### MCP (`/mcp`)

- Transport: MCP **Streamable HTTP**, stateless (no `Mcp-Session-Id`), every response is a single
  `application/json` JSON-RPC message. `GET /mcp` → `405` with `Allow: POST, OPTIONS`; `OPTIONS` → `204` CORS
  preflight; CORS `*` on every response. Client responses (`result`/`error`, no `method`) → `202`; a `null` request
  id → `-32600`; internal errors use a generic message (no file paths or upstream URLs). An optional
  `allowedOrigins` list enables an `Origin` check (off by default: public, read-only data).
- Methods: `initialize` (negotiates `protocolVersion` from `2025-11-25`, `2025-06-18`, `2025-03-26`, `2024-11-05`;
  unknown → latest), `notifications/*` → `202` empty body, `ping`, `tools/list`, `tools/call`. Unknown method →
  JSON-RPC error `-32601`. Batches are not supported (`-32600`).
- `serverInfo`: `{ name: "ever-works-directory", title: <company_name>, version: "1.0.0" }`; `instructions`
  describes the directory in one paragraph and lists the tools.
- Tools (names and input schemas are part of the contract):

| Tool | Input | Result (`structuredContent`, also JSON-stringified in a `text` content block) |
| --- | --- | --- |
| `get_directory_info` | `{}` | `DirectoryInfo` |
| `search_items` | `{ query: string; category?: string; tag?: string; limit?: number (1-50, default 10) }` | `{ total, items: ItemSummary[] }` ranked by relevance |
| `list_items` | `{ category?: string; tag?: string; featured?: boolean; sort?: 'featured' \| 'name-asc' \| 'name-desc' \| 'date-desc' \| 'date-asc'; offset?: number; limit?: number (1-100, default 25) }` | `{ total, offset, limit, items: ItemSummary[] }` |
| `get_item` | `{ slug: string }` | `ItemDetail` (`isError: true` when not found) |
| `list_categories` | `{}` | `{ total, categories: CategoryEntry[] }` |
| `list_tags` | `{ limit?: number }` | `{ total, tags: TagEntry[] }` sorted by count desc |

`category` / `tag` filters accept an id, a display name or a slug (case-insensitive). A value that slugifies to an
empty string (non-Latin names such as `東京`) is compared as normalized text, never through the empty slug.

Date sorts (`date-desc`, `date-asc`) compare `updated_at` as instants (date-only and zone-less values read as UTC);
items without a parseable date sort last in both directions, ties by name.

Transport validation: an `MCP-Protocol-Version` request header with an unsupported value → HTTP `400`; `jsonrpc` other
than `"2.0"` → `-32600` with HTTP `400`.

Search ranking (shared): tokenize the query on non-alphanumerics; per token, score `+8` exact name, `+5` name
prefix, `+3` name contains, `+2` category/tag name contains, `+1` description contains; all tokens must match
somewhere; featured items get `+0.5`; ties sort by name.

### A2A agent (`/a2a`, Agent Card)

- `DirectoryInfo.endpoints` gains `a2a` (`<abs>/a2a`), `agent_card` (`<abs>/.well-known/agent-card.json`) and
  `search` (`<abs>/.well-known/search?q={query}`); all three are `null` when the host runs no code (like `mcp`).
- **Card** (`buildAgentCard`): one card for A2A 1.0 and 0.3 clients. 1.0: `name`, `description`, `version`,
  `supportedInterfaces` (one `JSONRPC` entry per protocol version on `<abs>/a2a`, `1.0` first, then `0.3`),
  `capabilities` `{ streaming: false, pushNotifications: false, extendedAgentCard: false }`, `defaultInputModes`
  (`text/plain`, `application/json`), `defaultOutputModes` (`text/markdown`, `application/json`), `provider`,
  `documentationUrl` (llms.txt), `skills` `search_items`, `list_items`, `get_item`. 0.3 fields on the same object:
  `protocolVersion: "0.3.0"`, `url`, `preferredTransport: "JSONRPC"`. No `securitySchemes`.
- **Endpoint** (`handleA2aRequest`): JSON-RPC 2.0 over POST, stateless, every reply a direct Message (no tasks).
  `A2A-Version` header (or query parameter): `1.0` / `0.3`, empty or absent = `0.3`, other → `-32009`. When the
  request names a version, the send method must be that line's (`message/send` with `1.0` or `SendMessage` with
  `0.3` → `-32601`), so no client gets a reply shape it did not ask for; with no version named the method decides.
  `SendMessage` (1.0) → `{ message }` with `role: "ROLE_AGENT"` and parts `{ text, mediaType: "text/markdown" }`,
  `{ data, mediaType: "application/json" }`; `message/send` (0.3) → the Message with `kind: "message"`,
  `role: "agent"`, parts `{ kind: "text" }`, `{ kind: "data" }`. A text part is a search query; a data part may
  carry `skill`, `slug` (→ get_item), `query` / `category` / `tag` / `limit` (→ search_items) or, without a
  query, `category` / `tag` / `featured` / `offset` / `limit` (→ list_items). A query with no letter or digit
  matches nothing (as on `/.well-known/search`); caller text echoed in the Markdown is escaped. The data part is the
  MCP tool's result (for `get_item`, the `ItemDetail` itself); it is left out when
  `configuration.acceptedOutputModes` lists no JSON type. A message that names a `taskId` → `-32001` (this agent
  keeps no tasks; a non-string `taskId` → `-32602`). Streaming and `ListTasks`
  → `-32004`, task methods → `-32001`, push-notification config → `-32003`, extended card → `-32007`, unknown →
  `-32601`, no `params.message` → `-32602`; invalid JSON `-32700` / batch or bad envelope (no `"jsonrpc": "2.0"`)
  `-32600` (HTTP 400); a message without an `id` member is a notification → 202 with no body, while `"id": null`
  is a request and gets its response; `GET` → 405; `OPTIONS` → 204 with CORS (`A2A-Version` allowed).
- **Card hosting**: on Cloudflare and Netlify static deploys `apps/web/public/_headers` gives both card paths CORS `*`
  and `Cache-Control: no-store` on all builds so a mode change cannot reuse a card. Vercel ignores `_headers`, so
  `apps/web/vercel.json` carries the same rules in its `headers` block; `apps/web/scripts/vercel-headers.test.ts`
  keeps the two files the same rule for rule.

### Agent search (`/.well-known/search`)

The Search for Agents convention: `GET /.well-known/search?q=<query>` (alias `query`, only the first 500 characters
are used; `limit` 1-50, default 10) answers `text/markdown`: `# Search results for: "<q>"` (the echoed query escapes
`\`, `[`, `]`, `<`, `>` and `"`), the match count, then per hit `## n. [Name](page)`, the description, website,
categories, tags and the `.md` twin and JSON URLs (same ranking as `search_items`). A query with no letter or digit
gets the no-match answer rather than every item unranked. No `q` → 400; `HEAD` → no body; `OPTIONS` → 204; other methods → 405. Every HTML page carries `agent:instructions`,
`agent:endpoint` (`<abs>/.well-known/search?q={query}`), `agent:method` (`GET`) and `agent:documentation`
(`<abs>/llms.txt`) when the search is served.

### Where the MCP server runs (minimal template)

- **Cloudflare (static deploy)**: the Worker gets a tiny TypeScript entry (`apps/web/worker/index.ts`) with the
  static assets binding and `run_worker_first: ["/mcp"]`, so only `/mcp` executes code — every other request is
  still served straight from static assets (free, no Worker invocation). The Worker reads
  `/data/items.json` etc. through the `ASSETS` binding, caches the parsed data per isolate, and answers MCP calls.
- **Vercel / ISR mode**: the same handler is mounted as an on-demand Astro endpoint by `@ever-works/astro-integration`.
- **Pure static hosts (nginx, S3)**: no `/mcp`; `DirectoryInfo.endpoints.mcp` is `null` and `/.well-known/mcp.json`
  is not emitted. The read API still works.
- `/a2a` and `/.well-known/search` run in the same places: injected next to `/mcp` in ISR builds
  (`astro.config.ts`), answered by the same Worker on Cloudflare (`run_worker_first` lists them), absent on pure
  static hosts (no Agent Card and no `agent:*` meta tags there either).

The handler itself is framework-free (`packages/agent-api`): `handleMcpRequest(request, loadDataset)`.

## Non-goals

- No write API (submissions go through the Submit page — see `directory-experience.md`).
- No auth, rate limiting, or analytics in the MCP server (Cloudflare handles abuse at the edge).
- No embeddings / vector search (keeps builds fast and the Worker tiny).

## Optional hosted public releases

A publisher can bind anonymous answers, source links, item previews, agent tools and directory summaries to one approved publication. Only the operator's two origin settings enable hosted discovery. A visitor sends a question explicitly. Show plain-text local source links beside the answer, even outside the canvas. A changed or unavailable release clears stale turns, previews and continuation state. A missing, foreign or mismatched claim blocks the hosted answer. A valid abstention may have no sources. Directory browsing and ordinary search remain usable during an outage.

### Hosted agent search

When agent endpoints are enabled, `get_directory_info` advertises the approved origin's A2A,
Agent Card and search URLs alongside MCP. The Worker and Astro server serve both card aliases
from the current publication. Include its identifier in `X-Work-SI-Release` and advertise only
skills supported by public titles, descriptions and page links. No card is built into a hosted
static site. Disabled endpoints have no card. A failed manifest check returns 503.
If a hosted Astro build loses its runtime origin settings, fail closed for the agent dataset,
cards and summaries. Never serve local records in place of a hosted publication.

Before using cached local content, the Worker checks the current `/data/directory.json`
through its static asset binding. If a hosted marker appears after the catalog has been
cached, an agent request without both origin settings must fail. Return 503 on a hosted search.
Missing or unreadable
directory metadata also prevents reuse. Local item and taxonomy data stay cached while
the binding, origin and directory remain unchanged.

Both A2A versions identify hosted publications with one `work_si_release` line in the text
and the same field on the JSON result when requested. This includes help, empty lists and missing
items. Hosted help omits independent catalog links. A failed read returns a generic JSON-RPC
error without exposing upstream details. All responses disable caching.

In hosted mode every search response uses `Cache-Control: no-store`, including errors, preflight
and empty results. A successful response identifies the publication in `X-Work-SI-Release` and
the Markdown `work_si_release` line. HEAD carries the same headers without a body. Each result
uses the approved title, description and public page link. Omit links to independently published
metadata. An unavailable or missing publication returns 503 without loading the local catalog.

The Worker and the server route pass the hosted setting before validating a query. Check the release
identifier in the loaded dataset, render its approved public fields and preserve ordinary local search.
Exercise release changes, withdrawal, HEAD, no matches and invalid requests.

An unconfigured installation keeps its existing directory content, custom chat and discovery routes. Test wrong origins, forged paths and digests, withdrawal during an answer, stale cursors, public tool parity, desktop and narrow screens.
