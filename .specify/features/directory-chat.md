# Directory chat and commands

A publisher can enable a visitor assistant and choose its initial placement. A visitor can still search the directory with chat disabled or the assistant offline.

## Acceptance criteria

- Missing or invalid settings leave chat disabled. Disabled sites offer no chat control, route content or chat request.
- An enabled directory chooses a left or right sidebar, a launcher in either lower corner, a full page or a split page with chat on the left. Sidebars can collapse and become a dialog on narrow screens. An optional category list stays immediately before the existing page content.
- The sticky header offers Search on all directory pages. The existing shortcuts, links, result ranking, filters and display modes remain available. Commands include opening the active assistant and switching to either dedicated view.
- A visitor submits a question explicitly. The assistant shows pending, answer, retry and reset states. A public endpoint provides replies and optional continuation cursors. No private credentials ship with the template.
- A reply may show a structured list or a public directory page in the canvas. Treat text and actions as untrusted. Reject external and non-directory navigation. Never execute returned markup or scripts.
- Keyboard users can move through results, open and close dialogs, and return to the triggering control. On mobile a visitor can switch between the conversation and the canvas without losing either.
- Verify disabled and enabled builds, input validation, responsive layouts, keyboard navigation, transport failures and safe previews with local fixtures.

## Optional hosted public releases

Every manifest read sends one fresh lowercase UUID v4 as `request_id`. The service checks the active publication before returning that exact value at the top level of the JSON response. A missing or mismatched value blocks the read before projection, including during discovery, history restoration and the second check of an answer. Test complete earlier responses as well as a clean retry. Never reuse the value as a cursor, retain it in history or include it in public directory data.

If a citation includes a `span`, keep only its `field`, `start` and `end`. Accept a nonempty half-open range of UTF-16 code units within the cited public description. Reject other fields, invalid offsets or a boundary that divides a surrogate pair. Check restored claims the same way. Older claims can omit the span.

A publisher can bind anonymous answers, source links, item previews, agent tools and directory summaries to one approved publication. Only the operator's two origin settings enable hosted discovery. A visitor sends a question explicitly. Show plain-text local source links beside the answer, even outside the canvas. A changed or unavailable release clears stale turns, previews and continuation state. A missing, foreign or mismatched claim blocks the hosted answer. A valid abstention may have no sources. Directory browsing and ordinary search remain usable during an outage.

An unconfigured installation keeps its existing directory content, custom chat and discovery routes. Test wrong origins, forged paths and digests, withdrawal during an answer, stale cursors, public tool parity, desktop and narrow screens.
