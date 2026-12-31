# Ever Works — Minimal Directory Web Template

## Project Overview

This is a **minimal, static-rendered Astro template** for AI-generated directory websites. It serves as a lightweight alternative to the full-featured Next.js `directory-web-template`. Users choose between the full Next.js template or this minimal Astro template that AI tools build upon.

**Key philosophy**: This template is an intentionally blank canvas with headless, composable building blocks. AI agents (Claude Code, etc.) assemble and style these components into complete directory websites.

## Architecture

The optional directory chat plugin validates public settings and canvas replies. See [the configuration guide](docs/guides/directory-chat.md) and [the feature spec](.specify/features/directory-chat.md). The sticky header and its search commands remain usable when chat is off.

- **Framework**: Astro 6 with Vite, static rendering (`output: 'static'`), optional ISR via `@astrojs/vercel`
- **Language**: TypeScript everywhere — no JS, no Python
- **Monorepo**: pnpm workspaces + Turborepo
- **Data**: Git-first — data stored in separate Git repos (YAML files), NO database, NO auth
- **UI**: Headless, unstyled composable components — AI applies styling
- **Deployment**: Vercel via GitHub Actions

## Monorepo Structure

```
/
├── apps/
│   ├── web/              — Astro static site (core template)
│   ├── web-e2e/          — Playwright E2E tests
│   ├── docs/             — Docusaurus documentation site
│   ├── sample-basic/     — Reference implementation (React UI Components directory)
│   ├── sample-git/       — Reference implementation: Time Tracking directory using Git data adapter (3200+ items)
│   ├── sample-jobs/      — Reference implementation (job board directory)
│   ├── sample-events/    — Reference implementation (Tech Events directory)
│   └── sample-real-estate/ — Reference implementation (Property Listings directory)
├── packages/
│   ├── core/             — Data layer, content reader, types, schemas
│   ├── ui/               — Headless UI components (unstyled building blocks)
│   ├── plugins/          — Plugin system (runner, types, define-plugins)
│   ├── plugin-*/         — Built-in plugins (search, filters, pagination, seo, sitemap, sort, breadcrumbs, rss, analytics, related-items, item-relations)
│   ├── astro-integration/— Astro integration for plugin build lifecycle hooks
│   ├── agent-api/        — AI-agent access: /data/*.json builders, search ranking, MCP handler, OpenAPI
│   ├── adapters/         — Data source adapters (git, filesystem, etc.)
│   ├── sync/             — Content sync orchestration (webhooks, polling, ISR)
│   ├── tsconfig/         — Shared TypeScript configurations
│   └── eslint-config/    — Shared ESLint configuration
├── docs/                 — Documentation content (Markdown)
├── .specify/             — Spec-kit specifications
├── CLAUDE.md             — This file
├── AGENTS.md             — AI agent instructions
└── turbo.json            — Turborepo task configuration
```

## Critical Rules

1. **TypeScript only** — No `.js`, `.py`, or any non-TS source files
2. **No database** — All data comes from Git repos via YAML files
3. **No auth** — No user accounts, sessions, or authentication
4. **No payments** — No billing, subscriptions, or payment providers
5. **ISR by default** — `output: 'static'` with Vercel adapter for ISR. Opt out with `ENABLE_ISR=false` for pure static.
6. **Plugin everything** — Almost every feature must be a plugin. Core should be minimal.
7. **Git-first data** — Default data storage is Git repos. No DB, no custom storage.
8. **Extreme performance** — Every decision optimizes for speed
9. **Modular & replaceable** — Every component, adapter, and plugin can be swapped
10. **AI-optimized** — Clear naming, inline docs, explicit data contracts
11. **Documentation first** — No code without a spec/plan in `.specify/` or `docs/`. Update `docs/log.md` for every change. Open questions go to `docs/questions.md` with a `[DEFAULT]` choice.
12. **Use existing libraries** — Prefer popular, well-maintained packages over custom implementations. Build new only when no library fits the plugin/perf/static-first constraints.
13. **Do not remove, only improve** — Never delete existing code or docs without moving or improving. Refactor freely; if something seems wrong, fix it instead of dropping it.
14. **Monorepo structure** — pnpm workspaces + Turborepo. Apps under `apps/`, packages under `packages/`. Every potentially-shared concern is its own focused package.
15. **Exhaustive documentation** — Specs, plans, and architecture docs are thorough enough for AI agents to work autonomously. Public exports always JSDoc'd. Multiple-option decisions go to `docs/questions.md`.
16. **Convention over configuration** — Good defaults for everything; users override via config when needed; conventions reduce boilerplate.
17. **Specification first** — Write specs and docs BEFORE implementation. Every feature gets a `.specify/features/<name>.md` spec; every architectural decision gets a `docs/architecture/` doc; every guide ships alongside (or before) implementation.

> The 17 rules above mirror **AGENTS.md R1-R15** (R1-R8 map 1:1 to items 1, 6, 7, 4, 5, 8, 9, 10; R3 and R4 each fan out into multiple items here for marketing clarity; R9-R15 map 1:1 to items 11-17). When AGENTS.md changes, propagate the change here and vice versa — see `AGENTS.md § Doc-Quality Audit Checklist § Cross-file consistency` for the canonical grep technique to keep them in sync.

## Data Source

The template connects to the same git-backed data repositories as the full Next.js template:

```
.content/
├── .works/
│   └── works.yml         — Site configuration
├── categories.yml        — Category definitions
├── tags.yml              — Tag definitions
├── collections.yml       — Collection definitions
├── data/
│   └── <item-slug>/
│       └── <item-slug>.yml  — Item data (YAML frontmatter)
├── comparisons/          — Item comparison data
└── pages/                — Static pages (Markdown)
```

**Environment variables:**
- `DATA_REPOSITORY` — GitHub URL of content repo (required)
- `GH_TOKEN` — GitHub PAT for private repos (optional)
- `CONTENT_PATH` — Local path to content directory, overrides `DATA_REPOSITORY` for dev (optional)
- `SITE_URL` — Deployed site URL for sitemap and canonical links (default: `https://example.com`)
- `ENABLE_ISR` — Set to `false` for pure static output (default: `true`)
- `BUILD_CONCURRENCY` — Pages `astro build` renders at once (default: the CPU count, at most 4; `1` = one at a time)
- `CONTENT_CACHE_TTL_MS` — Cache TTL in ms (default: `300000` = 5 min)
- `WEBHOOK_SECRET` — HMAC secret for GitHub webhooks
- `SYNC_POLL_INTERVAL_MS` — Polling interval in ms (default: `0` = disabled)
- `SYNC_TIMEOUT_MS` — Sync operation timeout in ms (default: `60000` = 1 min)
- `SYNC_MAX_RETRIES` — Max retry attempts on sync failure (default: `3`)
- `VERCEL_DEPLOY_HOOK_URL` — Vercel deploy hook (static mode only)

## Content Sync & ISR

The template supports ISR (Incremental Static Regeneration) by default via `@astrojs/vercel`:
- **ISR mode** (default): Pages pre-rendered at build time, regenerated on-demand when content changes
- **Static mode** (`ENABLE_ISR=false`): Pure static output, requires full rebuild for content changes
- **Webhooks**: GitHub push webhooks trigger content refresh via `/api/webhook` endpoint
- **Polling**: Optional periodic content refresh via `SYNC_POLL_INTERVAL_MS`
- **Git operations**: Uses `isomorphic-git` (pure JS, no git binary required)

Packages involved: `@ever-works/adapters` (refresh), `@ever-works/core` (ContentCache), `@ever-works/sync` (orchestration), `@ever-works/astro-integration` (webhook endpoint)

## Common Commands

```bash
pnpm install              # Install all dependencies
pnpm dev                  # Start all dev servers
pnpm dev:web              # Start only the web app
pnpm dev:docs             # Start only the docs site
pnpm dev:sample-basic     # Start sample-basic dev server
pnpm dev:sample-events    # Start sample-events dev server
pnpm dev:sample-git       # Start sample-git dev server
pnpm dev:sample-jobs      # Start sample-jobs dev server
pnpm dev:sample-real-estate # Start sample-real-estate dev server
pnpm build                # Build all apps
pnpm lint                 # Lint all packages
pnpm lint:fix             # Lint and auto-fix all packages
pnpm typecheck            # Type-check all packages
pnpm test                 # Run all unit tests (Vitest)
pnpm test:coverage        # Run unit tests with V8 coverage reports
pnpm test:ui:safe         # DEFENSIVE FALLBACK — runs @ever-works/ui Vitest tests one file at a time. As of iteration 110 plain `pnpm test` runs all 11 UI test files in ~98s; this script is kept as an escape hatch if a future Vitest/jsdom/Node bump re-introduces the Q22 IPC hang.
pnpm test:ct              # Run @ever-works/ui Playwright Component Tests (48 cases for FilterBar/LayoutSwitcher/MobileMenu — 16 + 12 + 20; iter-127 walltime ~1.5 min on Windows + Node 24 + Chromium 147; 0 retries / 0 flaky). Bypasses jsdom by mounting Preact components in real Chromium. Required browser install: `pnpm test:ct:install` (one-time per machine).
pnpm test:ct:install      # Install Chromium for Playwright CT (one-time per machine; safe to re-run).
pnpm coverage             # Q22 follow-up #3 Phase 3: run Vitest coverage + CT coverage, then merge both via `packages/ui/scripts/coverage-merge.ts` into `packages/ui/coverage/merged/`. Per-runner outputs (`coverage/`, `coverage/ct/`) are preserved so CI can upload them as separate signals. Walltime ~3m on Windows + Node 24.
pnpm test:e2e             # Run E2E tests (Playwright)
pnpm format               # Format code with Prettier
pnpm clean                # Clean all build artifacts
pnpm audit:docs           # Run the doc-quality audit checklist (iter-149 codification of `AGENTS.md § Doc-Quality Audit Checklist` grep blocks via `scripts/audit-docs.ts`; iter-150 wired into CI as PR-blocking step; iter-151 added 7th audit class for AGENTS.md ↔ runner self-parity; iter-161 added 8th audit class for `**N-package matrix**` total ↔ canonical 3-cohort breakdown sum parity, codify-trigger fired iter-160 after 2 drift instances). 8 drift classes (Status drift line-anchored / Status drift blockquote-tolerant / Value drift / Toolchain version drift / ISR wording drift / Structural-link drift / Checklist ↔ runner parity / Matrix-prose count parity) + 1 cross-file consistency parity check (AGENTS R-rules vs CLAUDE Critical Rules: 15 vs 17). Exits non-zero on real drift; CI-gated since iter 150.
```

## Code Style

- TypeScript strict mode
- No `any` types — use `unknown` and narrow
- Prefer named exports over default exports
- Use barrel files (`index.ts`) for public APIs
- Function components for UI (no classes)
- Prefer composition over inheritance
- Small, focused files — one concern per file
- Inline JSDoc comments on public APIs and data contracts

## Package Naming

- Workspace packages: `@ever-works/<name>`
- Plugins: `@ever-works/plugin-<name>`
- Adapters: `@ever-works/adapters` (all adapters co-located in one package)
- UI components: `@ever-works/ui`

## Safe Operations

These commands are always safe to run:
- `pnpm install`
- `pnpm dev` / `pnpm dev:web` / `pnpm dev:docs` / `pnpm dev:sample-git`
- `pnpm build`
- `pnpm lint`
- `pnpm typecheck`
- `pnpm test`
- `pnpm test:coverage`
- `pnpm test:ui:safe`
- `pnpm test:ct`
- `pnpm test:ct:install`
- `pnpm coverage`
- `pnpm test:e2e`
- `pnpm format`
- `pnpm clean`
- `pnpm audit:docs`

## Before Making Changes

1. Read the relevant spec in `.specify/` or `docs/`
2. Check `docs/questions.md` for open decisions
3. Ensure changes align with the plugin architecture
4. Verify TypeScript strict compliance
5. Run `pnpm typecheck` and `pnpm lint` after changes

<!-- autoskills:start -->

Summary generated by `autoskills`. Check the full files inside `.claude/skills`.

## Accessibility (a11y)

Audit and improve web accessibility following WCAG 2.2 guidelines. Use when asked to "improve accessibility", "a11y audit", "WCAG compliance", "screen reader support", "keyboard navigation", or "make accessible".

- `.claude/skills/accessibility/SKILL.md`
- `.claude/skills/accessibility/references/A11Y-PATTERNS.md`: Practical, copy-paste-ready patterns for common accessibility requirements. Each pattern is self-contained and linked from the main [SKILL.md](../SKILL.md).
- `.claude/skills/accessibility/references/WCAG.md`

## Astro Usage Guide

Skill for building with the Astro web framework. Helps create Astro components and pages, configure SSR adapters, set up content collections, deploy static sites, and manage project structure and CLI commands. Use when the user needs to work with Astro, mentions .astro files, asks about static si...

- `.claude/skills/astro/SKILL.md`

## Design Thinking

Create distinctive, production-grade frontend interfaces with high design quality. Use this skill when the user asks to build web components, pages, artifacts, posters, or applications (examples include websites, landing pages, dashboards, React components, HTML/CSS layouts, or when styling/beaut...

- `.claude/skills/frontend-design/SKILL.md`

## Node.js Backend Patterns

Build production-ready Node.js backend services with Express/Fastify, implementing middleware patterns, error handling, authentication, database integration, and API design best practices. Use when creating Node.js servers, REST APIs, GraphQL backends, or microservices architectures.

- `.claude/skills/nodejs-backend-patterns/SKILL.md`
- `.claude/skills/nodejs-backend-patterns/references/advanced-patterns.md`: Advanced patterns for dependency injection, database integration, authentication, caching, and API response formatting.

## Node.js Best Practices

Node.js development principles and decision-making. Framework selection, async patterns, security, and architecture. Teaches thinking, not copying.

- `.claude/skills/nodejs-best-practices/SKILL.md`

## Playwright Best Practices

Use when writing Playwright tests, fixing flaky tests, debugging failures, implementing Page Object Model, configuring CI/CD, optimizing performance, mocking APIs, handling authentication or OAuth, testing accessibility (axe-core), file uploads/downloads, date/time mocking, WebSockets, geolocatio...

- `.claude/skills/playwright-best-practices/SKILL.md`
- `.claude/skills/playwright-best-practices/advanced/authentication-flows.md`: Intercept API responses to capture verification tokens for testing:
- `.claude/skills/playwright-best-practices/advanced/authentication.md`: **Use when**: You need authenticated tests and want to avoid logging in before every test. **Avoid when**: Tests require completely fresh sessions, or you are testing the login flow itself.
- `.claude/skills/playwright-best-practices/advanced/clock-mocking.md`
- `.claude/skills/playwright-best-practices/advanced/mobile-testing.md`
- `.claude/skills/playwright-best-practices/advanced/multi-context.md`: This file covers **single-user scenarios** with multiple browser tabs, windows, and popups. For **multi-user collaboration testing** (multiple users interacting simultaneously), see [multi-user.md](multi-user.md).
- `.claude/skills/playwright-best-practices/advanced/multi-user.md`
- `.claude/skills/playwright-best-practices/advanced/network-advanced.md`: Use `context.setOffline(true/false)` to simulate network connectivity changes.
- `.claude/skills/playwright-best-practices/advanced/third-party.md`
- `.claude/skills/playwright-best-practices/architecture/pom-vs-fixtures.md`: Use all three patterns together. Most projects benefit from a hybrid approach:
- `.claude/skills/playwright-best-practices/architecture/test-architecture.md`: **Ideal for**:
- `.claude/skills/playwright-best-practices/architecture/when-to-mock.md`: **Mock at the boundary, test your stack end-to-end.** Mock third-party services you don't own (payment gateways, email providers, OAuth). Never mock your own frontend-to-backend communication. Tests should prove YOUR code works, not that third-party APIs are available.
- `.claude/skills/playwright-best-practices/browser-apis/browser-apis.md`
- `.claude/skills/playwright-best-practices/browser-apis/iframes.md`
- `.claude/skills/playwright-best-practices/browser-apis/service-workers.md`: This section covers **offline-first apps (PWAs)** that are designed to work offline using service workers, caching, and background sync. For testing **unexpected network failures** (error recovery, graceful degradation), see [error-testing.md](error-testing.md#offline-testing).
- `.claude/skills/playwright-best-practices/browser-apis/websockets.md`
- `.claude/skills/playwright-best-practices/core/annotations.md`
- `.claude/skills/playwright-best-practices/core/assertions-waiting.md`: Auto-retry until condition is met or timeout. Always prefer these over generic assertions.
- `.claude/skills/playwright-best-practices/core/configuration.md`: **Use when**: Tests run against dev, staging, and production environments.
- `.claude/skills/playwright-best-practices/core/fixtures-hooks.md`: Created fresh for each test:
- `.claude/skills/playwright-best-practices/core/global-setup.md`: This section covers **one-time database setup** (migrations, snapshots, per-worker databases). For related topics:
- `.claude/skills/playwright-best-practices/core/locators.md`: Use locators in this order of preference:
- `.claude/skills/playwright-best-practices/core/page-object-model.md`: Page Object Model encapsulates page structure and interactions, providing:
- `.claude/skills/playwright-best-practices/core/projects-dependencies.md`: Setup projects are the recommended way to handle authentication. They run before your main test projects and can use Playwright fixtures.
- `.claude/skills/playwright-best-practices/core/test-data.md`: This file covers **reusable test data builders** (factories, Faker, data generators). For related topics:
- `.claude/skills/playwright-best-practices/core/test-suite-structure.md`: Full user journey tests through the browser.
- `.claude/skills/playwright-best-practices/core/test-tags.md`
- `.claude/skills/playwright-best-practices/debugging/console-errors.md`
- `.claude/skills/playwright-best-practices/debugging/debugging.md`: Features:
- `.claude/skills/playwright-best-practices/debugging/error-testing.md`: This section covers **unexpected network failures** and error recovery. For **offline-first apps (PWAs)** with service workers, caching, and background sync, see [service-workers.md](service-workers.md#offline-testing).
- `.claude/skills/playwright-best-practices/debugging/flaky-tests.md`: Most flaky tests fall into distinct categories requiring different remediation:
- `.claude/skills/playwright-best-practices/frameworks/angular.md`: Angular generates internal attributes (`_ngcontent-*`, `_nghost-*`, `ng-reflect-*`) that change every build. Always use semantic locators.
- `.claude/skills/playwright-best-practices/frameworks/nextjs.md`: Next.js loads `.env.test` when `NODE_ENV=test`:
- `.claude/skills/playwright-best-practices/frameworks/react.md`: **Use when**: Verifying React context (theme, auth, locale) and state management (Redux, Zustand) produce correct UI changes. **Avoid when**: You want to assert on raw state objects—test the UI, not internal state.
- `.claude/skills/playwright-best-practices/frameworks/vue.md`: Nuxt uses port 3000 and requires a build step before testing.
- `.claude/skills/playwright-best-practices/infrastructure-ci-cd/ci-cd.md`
- `.claude/skills/playwright-best-practices/infrastructure-ci-cd/docker.md`: Run tests without building a custom image:
- `.claude/skills/playwright-best-practices/infrastructure-ci-cd/github-actions.md`: **Use when**: Starting a new project or running a small test suite.
- `.claude/skills/playwright-best-practices/infrastructure-ci-cd/gitlab.md`: **Use when**: Any GitLab project with Playwright tests.
- `.claude/skills/playwright-best-practices/infrastructure-ci-cd/other-providers.md`: All platforms benefit from JUnit output for native test result display:
- `.claude/skills/playwright-best-practices/infrastructure-ci-cd/parallel-sharding.md`: **Use when**: Controlling concurrent test execution on a single machine.
- `.claude/skills/playwright-best-practices/infrastructure-ci-cd/performance.md`: Tests are distributed evenly by file. For optimal sharding:
- `.claude/skills/playwright-best-practices/infrastructure-ci-cd/reporting.md`: Build custom reporters for Slack notifications, database logging, or dashboards.
- `.claude/skills/playwright-best-practices/infrastructure-ci-cd/test-coverage.md`
- `.claude/skills/playwright-best-practices/LICENSE.md`: Copyright © 2026 Currents Software Inc.
- `.claude/skills/playwright-best-practices/README.md`: <img src="https://currents.dev/favicon-96x96.png" width="24" height="24" align="left" />by [currents.dev](https://currents.dev?utm_source=ai-skill) - The all-in-one Dashboard for Playwright Testing.
- `.claude/skills/playwright-best-practices/testing-patterns/accessibility.md`
- `.claude/skills/playwright-best-practices/testing-patterns/api-testing.md`: **Use when**: Multiple tests need an authenticated API client with shared configuration. **Avoid when**: A single test makes one-off API calls — use the built-in `request` fixture directly.
- `.claude/skills/playwright-best-practices/testing-patterns/browser-extensions.md`
- `.claude/skills/playwright-best-practices/testing-patterns/canvas-webgl.md`
- `.claude/skills/playwright-best-practices/testing-patterns/component-testing.md`
- `.claude/skills/playwright-best-practices/testing-patterns/drag-drop.md`: Some drag libraries (react-beautiful-dnd, dnd-kit) require incremental mouse movements:
- `.claude/skills/playwright-best-practices/testing-patterns/electron.md`
- `.claude/skills/playwright-best-practices/testing-patterns/file-operations.md`
- `.claude/skills/playwright-best-practices/testing-patterns/file-upload-download.md`: Drop zones always have an underlying `input[type="file"]`—target it directly instead of simulating OS-level drag events.
- `.claude/skills/playwright-best-practices/testing-patterns/forms-validation.md`: **Use when**: Testing search fields, address lookups, mention pickers, or any input that shows suggestions as the user types.
- `.claude/skills/playwright-best-practices/testing-patterns/graphql-testing.md`: All GraphQL requests go through `POST` to a single endpoint. Send `query`, `variables`, and optionally `operationName` in the JSON body.
- `.claude/skills/playwright-best-practices/testing-patterns/i18n.md`
- `.claude/skills/playwright-best-practices/testing-patterns/performance-testing.md`
- `.claude/skills/playwright-best-practices/testing-patterns/security-testing.md`
- `.claude/skills/playwright-best-practices/testing-patterns/visual-regression.md`: **Use when**: Page contains timestamps, avatars, ad slots, relative dates, random images, or A/B variants.

## SEO optimization

Optimize for search engine visibility and ranking. Use when asked to "improve SEO", "optimize for search", "fix meta tags", "add structured data", "sitemap optimization", or "search engine optimization".

- `.claude/skills/seo/SKILL.md`

## Tailwind CSS Development Patterns

Provides comprehensive Tailwind CSS utility-first styling patterns including responsive design, layout utilities, flexbox, grid, spacing, typography, colors, and modern CSS best practices. Use when styling React/Vue/Svelte components, building responsive layouts, implementing design systems, or o...

- `.claude/skills/tailwind-css-patterns/SKILL.md`
- `.claude/skills/tailwind-css-patterns/references/accessibility.md`
- `.claude/skills/tailwind-css-patterns/references/animations.md`: Usage:
- `.claude/skills/tailwind-css-patterns/references/component-patterns.md`
- `.claude/skills/tailwind-css-patterns/references/configuration.md`: Use the `@theme` directive for CSS-based configuration:
- `.claude/skills/tailwind-css-patterns/references/layout-patterns.md`: Basic flex container:
- `.claude/skills/tailwind-css-patterns/references/performance.md`: Configure content sources for optimal purging:
- `.claude/skills/tailwind-css-patterns/references/reference.md`: Tailwind CSS is a utility-first CSS framework that generates styles by scanning HTML, JavaScript, and template files for class names. It provides a comprehensive design system through CSS utility classes, enabling rapid UI development without writing custom CSS. The framework operates at build-ti...
- `.claude/skills/tailwind-css-patterns/references/responsive-design.md`: Enable dark mode in tailwind.config.js:

## Turborepo Skill

|

- `.claude/skills/turborepo/SKILL.md`
- `.claude/skills/turborepo/command/turborepo.md`: Load Turborepo skill for creating workflows, tasks, and pipelines in monorepos. Use when users ask to "create a workflow", "make a task", "generate a pipeline", or set up build orchestration.
- `.claude/skills/turborepo/references/best-practices/dependencies.md`: Best practices for managing dependencies in a Turborepo monorepo.
- `.claude/skills/turborepo/references/best-practices/packages.md`: How to create and structure internal packages in your monorepo.
- `.claude/skills/turborepo/references/best-practices/RULE.md`: Essential patterns for structuring and maintaining a healthy Turborepo monorepo.
- `.claude/skills/turborepo/references/best-practices/structure.md`: Detailed guidance on structuring a Turborepo monorepo.
- `.claude/skills/turborepo/references/boundaries/RULE.md`: **Experimental feature** - See [RFC](https://github.com/vercel/turborepo/discussions/9435)
- `.claude/skills/turborepo/references/caching/gotchas.md`: Generates a JSON file with all hash inputs. Compare two runs to find differences.
- `.claude/skills/turborepo/references/caching/remote-cache.md`: Share cache artifacts across your team and CI pipelines.
- `.claude/skills/turborepo/references/caching/RULE.md`: Turborepo's core principle: **never do the same work twice**.
- `.claude/skills/turborepo/references/ci/github-actions.md`: Complete setup guide for Turborepo with GitHub Actions.
- `.claude/skills/turborepo/references/ci/patterns.md`: Strategies for efficient CI/CD with Turborepo.
- `.claude/skills/turborepo/references/ci/RULE.md`: General principles for running Turborepo in continuous integration environments.
- `.claude/skills/turborepo/references/ci/vercel.md`: Turborepo integrates seamlessly with Vercel for monorepo deployments.
- `.claude/skills/turborepo/references/cli/commands.md`: Full docs: https://turborepo.dev/docs/reference/run
- `.claude/skills/turborepo/references/cli/RULE.md`: The primary command for executing tasks across your monorepo.
- `.claude/skills/turborepo/references/configuration/global-options.md`: Options that affect all tasks. Full docs: https://turborepo.dev/docs/reference/configuration
- `.claude/skills/turborepo/references/configuration/gotchas.md`: Common mistakes and how to fix them.
- `.claude/skills/turborepo/references/configuration/RULE.md`: Configuration reference for Turborepo. Full docs: https://turborepo.dev/docs/reference/configuration
- `.claude/skills/turborepo/references/configuration/tasks.md`: Full docs: https://turborepo.dev/docs/reference/configuration#tasks
- `.claude/skills/turborepo/references/environment/gotchas.md`: Common mistakes and how to fix them.
- `.claude/skills/turborepo/references/environment/modes.md`: Turborepo supports different modes for handling environment variables during task execution.
- `.claude/skills/turborepo/references/environment/RULE.md`: Turborepo provides fine-grained control over which environment variables affect task hashing and runtime availability.
- `.claude/skills/turborepo/references/filtering/patterns.md`: Practical examples for typical monorepo scenarios.
- `.claude/skills/turborepo/references/filtering/RULE.md`: **The primary way to run only changed packages is `--affected`:**
- `.claude/skills/turborepo/references/watch/RULE.md`: Full docs: https://turborepo.dev/docs/reference/watch

## TypeScript Advanced Types

Master TypeScript's advanced type system including generics, conditional types, mapped types, template literals, and utility types for building type-safe applications. Use when implementing complex type logic, creating reusable type utilities, or ensuring compile-time type safety in TypeScript pr...

- `.claude/skills/typescript-advanced-types/SKILL.md`

## React Composition Patterns

Composition patterns for building flexible, maintainable React components. Avoid boolean prop proliferation by using compound components, lifting state, and composing internals. These patterns make codebases easier for both humans and AI agents to work with as they scale.

- `.claude/skills/vercel-composition-patterns/SKILL.md`
- `.claude/skills/vercel-composition-patterns/AGENTS.md`: **Version 1.0.0** Engineering January 2026
- `.claude/skills/vercel-composition-patterns/README.md`: A structured repository for React composition patterns that scale. These patterns help avoid boolean prop proliferation by using compound components, lifting state, and composing internals.
- `.claude/skills/vercel-composition-patterns/rules/_sections.md`: This file defines all sections, their ordering, impact levels, and descriptions. The section ID (in parentheses) is the filename prefix used to group rules.
- `.claude/skills/vercel-composition-patterns/rules/_template.md`: Brief explanation of the rule and why it matters.
- `.claude/skills/vercel-composition-patterns/rules/architecture-avoid-boolean-props.md`: Don't add boolean props like `isThread`, `isEditing`, `isDMThread` to customize component behavior. Each boolean doubles possible states and creates unmaintainable conditional logic. Use composition instead.
- `.claude/skills/vercel-composition-patterns/rules/architecture-compound-components.md`: Structure complex components as compound components with a shared context. Each subcomponent accesses shared state via context, not props. Consumers compose the pieces they need.
- `.claude/skills/vercel-composition-patterns/rules/patterns-children-over-render-props.md`: Use `children` for composition instead of `renderX` props. Children are more readable, compose naturally, and don't require understanding callback signatures.
- `.claude/skills/vercel-composition-patterns/rules/patterns-explicit-variants.md`: Instead of one component with many boolean props, create explicit variant components. Each variant composes the pieces it needs. The code documents itself.
- `.claude/skills/vercel-composition-patterns/rules/react19-no-forwardref.md`: In React 19, `ref` is now a regular prop (no `forwardRef` wrapper needed), and `use()` replaces `useContext()`.
- `.claude/skills/vercel-composition-patterns/rules/state-context-interface.md`: Define a **generic interface** for your component context with three parts: can implement—enabling the same UI components to work with completely different state implementations.
- `.claude/skills/vercel-composition-patterns/rules/state-decouple-implementation.md`: The provider component should be the only place that knows how state is managed. UI components consume the context interface—they don't know if state comes from useState, Zustand, or a server sync.
- `.claude/skills/vercel-composition-patterns/rules/state-lift-state.md`: Move state management into dedicated provider components. This allows sibling components outside the main UI to access and modify state without prop drilling or awkward refs.

## Vercel React Best Practices

React and Next.js performance optimization guidelines from Vercel Engineering. This skill should be used when writing, reviewing, or refactoring React/Next.js code to ensure optimal performance patterns. Triggers on tasks involving React components, Next.js pages, data fetching, bundle optimizati...

- `.claude/skills/vercel-react-best-practices/SKILL.md`
- `.claude/skills/vercel-react-best-practices/AGENTS.md`: **Version 1.0.0** Vercel Engineering January 2026
- `.claude/skills/vercel-react-best-practices/README.md`: A structured repository for creating and maintaining React Best Practices optimized for agents and LLMs.
- `.claude/skills/vercel-react-best-practices/rules/_sections.md`: This file defines all sections, their ordering, impact levels, and descriptions. The section ID (in parentheses) is the filename prefix used to group rules.
- `.claude/skills/vercel-react-best-practices/rules/_template.md`: **Impact: MEDIUM (optional impact description)**
- `.claude/skills/vercel-react-best-practices/rules/advanced-effect-event-deps.md`: Effect Event functions do not have a stable identity. Their identity intentionally changes on every render. Do not include the function returned by `useEffectEvent` in a `useEffect` dependency array. Keep the actual reactive values as dependencies and call the Effect Event from inside the effect...
- `.claude/skills/vercel-react-best-practices/rules/advanced-event-handler-refs.md`: Store callbacks in refs when used in effects that shouldn't re-subscribe on callback changes.
- `.claude/skills/vercel-react-best-practices/rules/advanced-init-once.md`: Do not put app-wide initialization that must run once per app load inside `useEffect([])` of a component. Components can remount and effects will re-run. Use a module-level guard or top-level init in the entry module instead.
- `.claude/skills/vercel-react-best-practices/rules/advanced-use-latest.md`: Access latest values in callbacks without adding them to dependency arrays. Prevents effect re-runs while avoiding stale closures.
- `.claude/skills/vercel-react-best-practices/rules/async-api-routes.md`: In API routes and Server Actions, start independent operations immediately, even if you don't await them yet.
- `.claude/skills/vercel-react-best-practices/rules/async-cheap-condition-before-await.md`: When a branch uses `await` for a flag or remote value and also requires a **cheap synchronous** condition (local props, request metadata, already-loaded state), evaluate the cheap condition **first**. Otherwise you pay for the async call even when the compound condition can never be true.
- `.claude/skills/vercel-react-best-practices/rules/async-defer-await.md`: Move `await` operations into the branches where they're actually used to avoid blocking code paths that don't need them.
- `.claude/skills/vercel-react-best-practices/rules/async-dependencies.md`: For operations with partial dependencies, use `better-all` to maximize parallelism. It automatically starts each task at the earliest possible moment.
- `.claude/skills/vercel-react-best-practices/rules/async-parallel.md`: When async operations have no interdependencies, execute them concurrently using `Promise.all()`.
- `.claude/skills/vercel-react-best-practices/rules/async-suspense-boundaries.md`: Instead of awaiting data in async components before returning JSX, use Suspense boundaries to show the wrapper UI faster while data loads.
- `.claude/skills/vercel-react-best-practices/rules/bundle-barrel-imports.md`: Import directly from source files instead of barrel files to avoid loading thousands of unused modules. **Barrel files** are entry points that re-export multiple modules (e.g., `index.js` that does `export * from './module'`).
- `.claude/skills/vercel-react-best-practices/rules/bundle-conditional.md`: Load large data or modules only when a feature is activated.
- `.claude/skills/vercel-react-best-practices/rules/bundle-defer-third-party.md`: Analytics, logging, and error tracking don't block user interaction. Load them after hydration.
- `.claude/skills/vercel-react-best-practices/rules/bundle-dynamic-imports.md`: Use `next/dynamic` to lazy-load large components not needed on initial render.
- `.claude/skills/vercel-react-best-practices/rules/bundle-preload.md`: Preload heavy bundles before they're needed to reduce perceived latency.
- `.claude/skills/vercel-react-best-practices/rules/client-event-listeners.md`: Use `useSWRSubscription()` to share global event listeners across component instances.
- `.claude/skills/vercel-react-best-practices/rules/client-localstorage-schema.md`: Add version prefix to keys and store only needed fields. Prevents schema conflicts and accidental storage of sensitive data.
- `.claude/skills/vercel-react-best-practices/rules/client-passive-event-listeners.md`: Add `{ passive: true }` to touch and wheel event listeners to enable immediate scrolling. Browsers normally wait for listeners to finish to check if `preventDefault()` is called, causing scroll delay.
- `.claude/skills/vercel-react-best-practices/rules/client-swr-dedup.md`: SWR enables request deduplication, caching, and revalidation across component instances.
- `.claude/skills/vercel-react-best-practices/rules/js-batch-dom-css.md`: Avoid interleaving style writes with layout reads. When you read a layout property (like `offsetWidth`, `getBoundingClientRect()`, or `getComputedStyle()`) between style changes, the browser is forced to trigger a synchronous reflow.
- `.claude/skills/vercel-react-best-practices/rules/js-cache-function-results.md`: Use a module-level Map to cache function results when the same function is called repeatedly with the same inputs during render.
- `.claude/skills/vercel-react-best-practices/rules/js-cache-property-access.md`: Cache object property lookups in hot paths.
- `.claude/skills/vercel-react-best-practices/rules/js-cache-storage.md`: **Incorrect (reads storage on every call):**
- `.claude/skills/vercel-react-best-practices/rules/js-combine-iterations.md`: Multiple `.filter()` or `.map()` calls iterate the array multiple times. Combine into one loop.
- `.claude/skills/vercel-react-best-practices/rules/js-early-exit.md`: Return early when result is determined to skip unnecessary processing.
- `.claude/skills/vercel-react-best-practices/rules/js-flatmap-filter.md`: **Impact: LOW-MEDIUM (eliminates intermediate array)**
- `.claude/skills/vercel-react-best-practices/rules/js-hoist-regexp.md`: Don't create RegExp inside render. Hoist to module scope or memoize with `useMemo()`.
- `.claude/skills/vercel-react-best-practices/rules/js-index-maps.md`: Multiple `.find()` calls by the same key should use a Map.
- `.claude/skills/vercel-react-best-practices/rules/js-length-check-first.md`: When comparing arrays with expensive operations (sorting, deep equality, serialization), check lengths first. If lengths differ, the arrays cannot be equal.
- `.claude/skills/vercel-react-best-practices/rules/js-min-max-loop.md`: Finding the smallest or largest element only requires a single pass through the array. Sorting is wasteful and slower.
- `.claude/skills/vercel-react-best-practices/rules/js-request-idle-callback.md`: **Impact: MEDIUM (keeps UI responsive during background tasks)**
- `.claude/skills/vercel-react-best-practices/rules/js-set-map-lookups.md`: Convert arrays to Set/Map for repeated membership checks.
- `.claude/skills/vercel-react-best-practices/rules/js-tosorted-immutable.md`: **Incorrect (mutates original array):**
- `.claude/skills/vercel-react-best-practices/rules/rendering-activity.md`: Use React's `<Activity>` to preserve state/DOM for expensive components that frequently toggle visibility.
- `.claude/skills/vercel-react-best-practices/rules/rendering-animate-svg-wrapper.md`: Many browsers don't have hardware acceleration for CSS3 animations on SVG elements. Wrap SVG in a `<div>` and animate the wrapper instead.
- `.claude/skills/vercel-react-best-practices/rules/rendering-conditional-render.md`: Use explicit ternary operators (`? :`) instead of `&&` for conditional rendering when the condition can be `0`, `NaN`, or other falsy values that render.
- `.claude/skills/vercel-react-best-practices/rules/rendering-content-visibility.md`: Apply `content-visibility: auto` to defer off-screen rendering.
- `.claude/skills/vercel-react-best-practices/rules/rendering-hoist-jsx.md`: Extract static JSX outside components to avoid re-creation.
- `.claude/skills/vercel-react-best-practices/rules/rendering-hydration-no-flicker.md`: When rendering content that depends on client-side storage (localStorage, cookies), avoid both SSR breakage and post-hydration flickering by injecting a synchronous script that updates the DOM before React hydrates.
- `.claude/skills/vercel-react-best-practices/rules/rendering-hydration-suppress-warning.md`: In SSR frameworks (e.g., Next.js), some values are intentionally different on server vs client (random IDs, dates, locale/timezone formatting). For these *expected* mismatches, wrap the dynamic text in an element with `suppressHydrationWarning` to prevent noisy warnings. Do not use this to hide r...
- `.claude/skills/vercel-react-best-practices/rules/rendering-resource-hints.md`: **Impact: HIGH (reduces load time for critical resources)**
- `.claude/skills/vercel-react-best-practices/rules/rendering-script-defer-async.md`: **Impact: HIGH (eliminates render-blocking)**
- `.claude/skills/vercel-react-best-practices/rules/rendering-svg-precision.md`: Reduce SVG coordinate precision to decrease file size. The optimal precision depends on the viewBox size, but in general reducing precision should be considered.
- `.claude/skills/vercel-react-best-practices/rules/rendering-usetransition-loading.md`: Use `useTransition` instead of manual `useState` for loading states. This provides built-in `isPending` state and automatically manages transitions.
- `.claude/skills/vercel-react-best-practices/rules/rerender-defer-reads.md`: Don't subscribe to dynamic state (searchParams, localStorage) if you only read it inside callbacks.
- `.claude/skills/vercel-react-best-practices/rules/rerender-dependencies.md`: Specify primitive dependencies instead of objects to minimize effect re-runs.
- `.claude/skills/vercel-react-best-practices/rules/rerender-derived-state-no-effect.md`: If a value can be computed from current props/state, do not store it in state or update it in an effect. Derive it during render to avoid extra renders and state drift. Do not set state in effects solely in response to prop changes; prefer derived values or keyed resets instead.
- `.claude/skills/vercel-react-best-practices/rules/rerender-derived-state.md`: Subscribe to derived boolean state instead of continuous values to reduce re-render frequency.
- `.claude/skills/vercel-react-best-practices/rules/rerender-functional-setstate.md`: When updating state based on the current state value, use the functional update form of setState instead of directly referencing the state variable. This prevents stale closures, eliminates unnecessary dependencies, and creates stable callback references.
- `.claude/skills/vercel-react-best-practices/rules/rerender-lazy-state-init.md`: Pass a function to `useState` for expensive initial values. Without the function form, the initializer runs on every render even though the value is only used once.
- `.claude/skills/vercel-react-best-practices/rules/rerender-memo-with-default-value.md`: When memoized component has a default value for some non-primitive optional parameter, such as an array, function, or object, calling the component without that parameter results in broken memoization. This is because new value instances are created on every rerender, and they do not pass strict...
- `.claude/skills/vercel-react-best-practices/rules/rerender-memo.md`: Extract expensive work into memoized components to enable early returns before computation.
- `.claude/skills/vercel-react-best-practices/rules/rerender-move-effect-to-event.md`: If a side effect is triggered by a specific user action (submit, click, drag), run it in that event handler. Do not model the action as state + effect; it makes effects re-run on unrelated changes and can duplicate the action.
- `.claude/skills/vercel-react-best-practices/rules/rerender-no-inline-components.md`: **Impact: HIGH (prevents remount on every render)**
- `.claude/skills/vercel-react-best-practices/rules/rerender-simple-expression-in-memo.md`: When an expression is simple (few logical or arithmetical operators) and has a primitive result type (boolean, number, string), do not wrap it in `useMemo`. Calling `useMemo` and comparing hook dependencies may consume more resources than the expression itself.
- `.claude/skills/vercel-react-best-practices/rules/rerender-split-combined-hooks.md`: When a hook contains multiple independent tasks with different dependencies, split them into separate hooks. A combined hook reruns all tasks when any dependency changes, even if some tasks don't use the changed value.
- `.claude/skills/vercel-react-best-practices/rules/rerender-transitions.md`: Mark frequent, non-urgent state updates as transitions to maintain UI responsiveness.
- `.claude/skills/vercel-react-best-practices/rules/rerender-use-deferred-value.md`: When user input triggers expensive computations or renders, use `useDeferredValue` to keep the input responsive. The deferred value lags behind, allowing React to prioritize the input update and render the expensive result when idle.
- `.claude/skills/vercel-react-best-practices/rules/rerender-use-ref-transient-values.md`: When a value changes frequently and you don't want a re-render on every update (e.g., mouse trackers, intervals, transient flags), store it in `useRef` instead of `useState`. Keep component state for UI; use refs for temporary DOM-adjacent values. Updating a ref does not trigger a re-render.
- `.claude/skills/vercel-react-best-practices/rules/server-after-nonblocking.md`: Use Next.js's `after()` to schedule work that should execute after a response is sent. This prevents logging, analytics, and other side effects from blocking the response.
- `.claude/skills/vercel-react-best-practices/rules/server-auth-actions.md`: **Impact: CRITICAL (prevents unauthorized access to server mutations)**
- `.claude/skills/vercel-react-best-practices/rules/server-cache-lru.md`: **Implementation:**
- `.claude/skills/vercel-react-best-practices/rules/server-cache-react.md`: Use `React.cache()` for server-side request deduplication. Authentication and database queries benefit most.
- `.claude/skills/vercel-react-best-practices/rules/server-dedup-props.md`: **Impact: LOW (reduces network payload by avoiding duplicate serialization)**
- `.claude/skills/vercel-react-best-practices/rules/server-hoist-static-io.md`: **Impact: HIGH (avoids repeated file/network I/O per request)**
- `.claude/skills/vercel-react-best-practices/rules/server-no-shared-module-state.md`: For React Server Components and client components rendered during SSR, avoid using mutable module-level variables to share request-scoped data. Server renders can run concurrently in the same process. If one render writes to shared module state and another render reads it, you can get race condit...
- `.claude/skills/vercel-react-best-practices/rules/server-parallel-fetching.md`: React Server Components execute sequentially within a tree. Restructure with composition to parallelize data fetching.
- `.claude/skills/vercel-react-best-practices/rules/server-parallel-nested-fetching.md`: When fetching nested data in parallel, chain dependent fetches within each item's promise so a slow item doesn't block the rest.
- `.claude/skills/vercel-react-best-practices/rules/server-serialization.md`: The React Server/Client boundary serializes all object properties into strings and embeds them in the HTML response and subsequent RSC requests. This serialized data directly impacts page weight and load time, so **size matters a lot**. Only pass fields that the client actually uses.

## Core

Vitest fast unit testing framework powered by Vite with Jest-compatible API. Use when writing tests, mocking, configuring coverage, or working with test filtering and fixtures.

- `.claude/skills/vitest/SKILL.md`
- `.claude/skills/vitest/GENERATION.md`
- `.claude/skills/vitest/references/advanced-environments.md`: Configure environments like jsdom, happy-dom for browser APIs
- `.claude/skills/vitest/references/advanced-projects.md`: Multi-project configuration for monorepos and different test types
- `.claude/skills/vitest/references/advanced-type-testing.md`: Test TypeScript types with expectTypeOf and assertType
- `.claude/skills/vitest/references/advanced-vi.md`: vi helper for mocking, timers, utilities
- `.claude/skills/vitest/references/core-cli.md`: Command line interface commands and options
- `.claude/skills/vitest/references/core-config.md`: Configure Vitest with vite.config.ts or vitest.config.ts
- `.claude/skills/vitest/references/core-describe.md`: describe/suite for grouping tests into logical blocks
- `.claude/skills/vitest/references/core-expect.md`: Assertions with matchers, asymmetric matchers, and custom matchers
- `.claude/skills/vitest/references/core-hooks.md`: beforeEach, afterEach, beforeAll, afterAll, and around hooks
- `.claude/skills/vitest/references/core-test-api.md`: test/it function for defining tests with modifiers
- `.claude/skills/vitest/references/features-concurrency.md`: Concurrent tests, parallel execution, and sharding
- `.claude/skills/vitest/references/features-context.md`: Test context, custom fixtures with test.extend
- `.claude/skills/vitest/references/features-coverage.md`: Code coverage with V8 or Istanbul providers
- `.claude/skills/vitest/references/features-filtering.md`: Filter tests by name, file patterns, and tags
- `.claude/skills/vitest/references/features-mocking.md`: Mock functions, modules, timers, and dates with vi utilities
- `.claude/skills/vitest/references/features-snapshots.md`: Snapshot testing with file, inline, and file snapshots

<!-- autoskills:end -->
