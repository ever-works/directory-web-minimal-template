# Directory chat boundaries

The web app uses an optional plugin for configuration and reply validation. The site layout mounts one assistant per document. The shared UI search dialog discovers chat actions from the rendered controls, so it has no dependency on a transport or model.

A publisher supplies a public endpoint for one directory. The browser sends the visitor's question, document locale and optional prior cursor only on submission. The server owns provider selection, scope checks, limits, logging and retention. Keep credentials and internal identifiers on that server. Static hosting needs no application runtime when the endpoint runs separately.

The browser treats the reply as data. It renders text with DOM text nodes. The only preview targets are root-relative, single-segment directory routes or known overview paths. Page previews run in a sandbox without scripts, forms, popups or top navigation. Visitors can open the same path directly. Invalid actions do not discard an otherwise valid answer.

See [Directory chat setup](../guides/directory-chat.md) for the public contract and placement options.
