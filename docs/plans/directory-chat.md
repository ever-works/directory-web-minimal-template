# Directory chat implementation plan

1. Keep the optional integration behind the plugin registry. Validate settings and the public reply contract independently of Astro.
2. Share a single assistant component across the layout and the two dedicated pages. Use native dialogs for compact layouts.
3. Extend the existing search dialog with keyboard-accessible commands and keep its item, category and tag results.
4. Exercise the request and preview boundaries in unit tests. Verify desktop and phone layouts in a browser with a controlled endpoint. Test a build with no assistant configured.
5. Roll out per site after the operator has provisioned a public endpoint. Disable the feature in site configuration to roll back.

## Hosted release plan and Constitution Check

1. Verify that the service accepts `GET /api/work-si/manifest?request_id=<uuid>` and echoes the ID after reading the current release. Upgrade the service first.
2. Generate a new UUID v4 in the plugin on every fetch. Require the exact echo before parsing the publication. Keep the existing origin, digest, cancellation and withdrawal checks.
3. Exercise a replay before submission and during the final check. Verify recovery with a new response, including the hosted search, Worker and browser fixtures. Keep discovery unavailable when the service omits the echo.

Keep release validation in the chat plugin and use the existing read-only agent protocol. Server requests use only two deployment-pinned HTTPS origins and a fixed manifest path. No URL from site content, request headers, messages or model output chooses a server destination. Require a fresh release before and after each question. Verify claims against current source digests, reconstruct links from slugs, and populate previews from the same public entries. No new runtime package, database, account, provider key, telemetry or paid request is needed. Keep local site and custom service behavior when hosting is off. Never embed a hosted record in a static build that cannot observe withdrawal.
