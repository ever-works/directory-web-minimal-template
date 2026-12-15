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
