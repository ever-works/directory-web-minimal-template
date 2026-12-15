# Directory chat implementation plan

1. Keep the optional integration behind the plugin registry. Validate settings and the public reply contract independently of Astro.
2. Share a single assistant component across the layout and the two dedicated pages. Use native dialogs for compact layouts.
3. Extend the existing search dialog with keyboard-accessible commands and keep its item, category and tag results.
4. Exercise the request and preview boundaries in unit tests. Verify desktop and phone layouts in a browser with a controlled endpoint. Test a build with no assistant configured.
5. Roll out per site after the operator has provisioned a public endpoint. Disable the feature in site configuration to roll back.
