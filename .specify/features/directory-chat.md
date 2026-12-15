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
