# Add directory chat

Provide a public question endpoint, then set these top-level fields in `.works/works.yml` and rebuild.

```yaml
aiChat:
  enabled: true
  endpoint: /api/directory-chat
  position: sidebar-right
  showCategories: true
```

The path above is an example. Deploy your handler at that path or use a public HTTPS URL with CORS configured for your directory. The template does not ship a model, proxy or provider credentials. Keep secrets out of the URL and configuration. Enforce directory scope, quotas and input limits at the endpoint.

| Position | Visitor experience |
| --- | --- |
| `sidebar-left` | Chat, optional categories, current page |
| `sidebar-right` | Optional categories, current page, chat |
| `floating-left` | Lower-left launcher |
| `floating-right` | Lower-right launcher, the default |
| `page` | Header link to `/chat` |
| `canvas` | Header link to `/chat/canvas` with a preview on the right |

On listing pages, `showCategories` selects the initial sidebar layout. Use `true` for the classic filter column or `false` for grid filters above the results. Omit it to keep your site default. A visitor's saved display choice still wins. Compact screens use a dialog for sidebars and a view switcher for the canvas.

Visitors can open either dedicated view from Search. Press `/` or `Ctrl/⌘ K`, then type `>` to see commands. Typing normally searches directory content. Set `enabled: false` and rebuild to remove chat, including the dedicated pages. Search and browse commands remain available.

![Chat beside the classic category filters and directory listing](./images/directory-chat/sidebar.png)

The sample directory also shows [header commands](./images/directory-chat/commands.png), [chat on a phone](./images/directory-chat/mobile.png), [a generated shortlist](./images/directory-chat/shortlist.png) and [a directory page in the canvas](./images/directory-chat/page-preview.png).

## HTTP contract

The browser posts JSON without cookies. A request looks like this.

```json
{ "question": "Which libraries support keyboard navigation?", "locale": "en" }
```

Return a JSON object with a plain-text answer. A cursor is optional and is sent with the next question. A canvas action is optional.

```json
{
  "answer": "Here is a shortlist to explore.",
  "cursor": "opaque-continuation",
  "canvas": {
    "type": "list",
    "title": "Keyboard support",
    "items": [{ "title": "Browse categories", "description": "Find a library by purpose.", "path": "/categories" }]
  }
}
```

Use `"canvas": { "type": "page", "path": "/categories" }` to show a directory page. Use only a public directory path. External URLs, chat pages, encoded traversal and arbitrary markup are unsupported. Hosts must allow same-origin framing for page previews. A link remains available to open the full page.

The browser keeps the ten most recent completed turns in session storage for this tab, site and endpoint. Select **New conversation** to clear them. If tab storage is unavailable, the current page can still chat. Navigation to another page starts a fresh conversation in that case.

The composer accepts up to 2,000 characters and times out after 45 seconds. Answers must be nonempty strings of up to 32,000 characters. Cursors can contain up to 4,096 characters. The client previews up to 20 list entries. The service should return only content a public visitor can see. A deployment that proxies this service should also limit response sizes.

## Test one placement locally

After installing dependencies and the Playwright Chromium browser, run `pnpm --filter @ever-works/web-e2e test:chat`. The suite copies the sample directory into a temporary folder, runs Astro with that fixture and intercepts the HTTP request in Playwright. It checks desktop and mobile layouts without calling a model. Set `CHAT_POSITION` to one of the six positions or `off` to select a case. The default is `sidebar-left`. Set `CHAT_BROWSER=chrome` to use installed Chrome.

## Optional hosted discovery

For a public Work SI directory, configure `aiChat.enabled: true`, `connection: work-si` and `endpoint: https://service.example/api/work-si/ask` inside the chat settings. In the deployment environment, set `WORK_SI_SERVICE_ORIGIN=https://service.example` and `WORK_SI_DIRECTORY_ORIGIN=https://directory.example` with no path or trailing slash. The directory origin must be the one approved by the publisher. Both values are public origins. Do not supply tokens or private URLs. Leave both unset for the existing behavior, including a chat service without public discovery.

The service must support anonymous CORS for that exact directory origin. Upgrade the service before the template. For each `GET /api/work-si/manifest?request_id=<uuid>`, the reader generates a fresh lowercase UUID v4. The service must check the current publication and return that exact `request_id` alongside `origin`, `work_si_release` and `sources` in the JSON body. Missing or mismatched IDs block the read. The reader discards the ID after checking it. Keep every host synchronized because a stale service could still echo a new ID.

Each source has a slug, title, description, item path and digest. An answer must name that release and carry a `claims` array matching its sources by slug, item path and digest. A no-result answer can have empty claims and no preview. The template checks the current release before continuing and again before showing results. Withdrawal, malformed data or service failure blocks hosted content. The directory and local search remain usable.

### Deploy and test a hosted directory

A citation can include a `span` with `field` set to `description` and integer `start` and `end` offsets. The range includes `start` and excludes `end`, measured in UTF-16 code units. It identifies relevant context and can cover the entire approved description. Invalid ranges block the answer. Older services can omit this field.

Use HTTPS for both origins. Literal loopback origins are supported for local testing. Each question sends only the question, locale and optional continuation cursor. Hosted chat checks the current release again before restoring tab history. The canvas displays the approved title and description. Open a source link to visit its ordinary local page.

- For an Astro server deployment, supply both origins at build time and runtime. The summary and server card routes run on demand. Leave `MCP_ENABLED=false` in place if tools should remain disabled.
- A purely static build cannot check revocation. Its two summaries link to the directory without embedding any items, and its card reports tools unavailable. Existing public pages and the static read API still use the local public directory. Keep private records out of the site content.
- For a static deployment with a Worker, pass both origins to the build and the Worker. Route `/llms.txt`, `/llms-full.txt` and `/.well-known/mcp.json` through the Worker before static assets, alongside the usual `/mcp` route. Without these extra routes the text files and card retain the static fallback. A hosted build without Worker bindings rejects tool reads.
- On a hosted Worker, also route `/.well-known/agent-card.json` and `/.well-known/agent.json` before static assets, alongside `/a2a`. A hosted static build emits neither alias. The Worker and Astro server read the current publication on every card request and return its identifier in `X-Work-SI-Release`. Both aliases disable caching on ordinary and hosted builds. Purge old cards when switching modes.
- Both A2A versions identify the hosted publication in the Markdown and optional JSON parts of each answer, including help and empty results. A failed lookup returns a generic JSON-RPC error.
- Route `/.well-known/search` through the same Worker or the Astro server. Each successful hosted search names the publication in `X-Work-SI-Release` and in the Markdown `work_si_release` line, even when there are no matches. HEAD returns only headers. Results include the approved title, description and public page link. All hosted search responses carry `Cache-Control: no-store`. An unavailable publication returns 503.
- Bypass CDN caching on these routes and purge any previously cached summaries and search results when changing modes. A failed manifest check returns an unavailable response and never falls back to local search results.

When moving an existing static site to hosted access, publish the generated `/data/directory.json`
with the rest of the build. A Worker without both origin settings checks this file before reusing
a local catalog. A hosted marker or an unavailable file stops that read, even while the old item
list is still cached. Purge prior cached responses at the edge when changing modes.

Run `pnpm --filter @ever-works/web-e2e exec playwright test --config playwright.hosted-search.config.ts` to check Worker discovery, search, replacement and withdrawal against a local test publication.

Run `E2E_HOSTED_CHAT_FIXTURE=true CHAT_POSITION=canvas pnpm --filter @ever-works/web-e2e test:chat` to check a release change and revocation with mocked public records. The test makes no model requests.

[Desktop source link and preview](images/directory-chat/hosted.png) · [Mobile source link](images/directory-chat/hosted-mobile.png)
