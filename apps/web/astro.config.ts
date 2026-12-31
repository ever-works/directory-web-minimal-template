import { defineConfig } from 'astro/config';
import type { AstroIntegration } from 'astro';
import preact from '@astrojs/preact';
import sitemap from '@astrojs/sitemap';
import vercel from '@astrojs/vercel';
import tailwindcss from '@tailwindcss/vite';
import { everWorksIntegration } from '@ever-works/astro-integration';
import { getPluginRunner, getContent } from './src/lib/content';
import { resolveBuildConcurrency } from './scripts/build-concurrency';

/**
 * Astro Configuration
 *
 * ISR mode (default): static output with Vercel adapter for on-demand page regeneration.
 * Static mode (ENABLE_ISR=false): pure static output, no server runtime (Cloudflare, nginx, S3).
 *
 * Preact for interactive islands (compat: true enables react → preact aliasing for shadcn).
 * Tailwind v4 via Vite plugin (not @astrojs/tailwind which is v3-only).
 * Sitemap for SEO (with `lastmod` from item `updated_at`; alias / empty taxonomy URLs left out).
 * Ever Works integration for plugin build lifecycle hooks (Pagefind, etc.).
 * Agent endpoints (`/mcp`, `/a2a`, `/.well-known/search`): on-demand routes in ISR mode; static Cloudflare deploys
 * serve them from a Worker (src/worker/mcp-worker.ts).
 */

const isISR = process.env['ENABLE_ISR'] !== 'false';
const hostedBuild = Boolean(process.env['WORK_SI_SERVICE_ORIGIN'] || process.env['WORK_SI_DIRECTORY_ORIGIN']);
const agentsDisabled = process.env['MCP_ENABLED'] === 'false';

/** Per-build lookup used by the sitemap: canonical taxonomy ids and item last-modified dates. */
let sitemapLookup: Promise<{ categories: Set<string>; tags: Set<string>; items: Map<string, string> }> | null = null;
function getSitemapLookup() {
	sitemapLookup ??= getContent().then(({ categories, tags, items }) => ({
		categories: new Set(categories.filter((c) => c.count > 0).map((c) => c.id)),
		tags: new Set(tags.filter((t) => t.count > 0).map((t) => t.id)),
		items: new Map(
			items
				.map((item) => {
					const match = typeof item.updated_at === 'string' ? item.updated_at.match(/^(\d{4}-\d{2}-\d{2})(?:[ T](\d{2}:\d{2}))?/) : null;
					return [item.slug, match ? `${match[1]}T${match[2] ?? '00:00'}:00Z` : ''] as [string, string];
				})
				.filter(([, date]) => date !== '')
		)
	}));
	return sitemapLookup;
}

/**
 * Mounts the on-demand agent endpoints when a server adapter is present: `/mcp` (MCP), `/a2a` (A2A agent) and
 * `/.well-known/search` (agent search, Markdown). They are served together (`MCP_ENABLED=false` turns all three off).
 */
function mcpEndpoint(): AstroIntegration {
	return {
		name: 'ever-works-mcp-endpoint',
		hooks: {
			'astro:route:setup': ({ route }) => {
				if (!isISR || !hostedBuild) return;
				const discovery = [
					'src/pages/llms.txt.ts',
					'src/pages/llms-full.txt.ts',
					'src/pages/.well-known/mcp.json.ts',
					'src/pages/.well-known/[card].json.ts',
				];
				if (discovery.includes(route.component)) route.prerender = false;
			},
			'astro:config:setup': ({ injectRoute }) => {
				if (!isISR || agentsDisabled) return;
				injectRoute({ pattern: '/mcp', entrypoint: new URL('./src/endpoints/mcp.ts', import.meta.url), prerender: false });
				injectRoute({ pattern: '/a2a', entrypoint: new URL('./src/endpoints/a2a.ts', import.meta.url), prerender: false });
				injectRoute({
					pattern: '/.well-known/search',
					entrypoint: new URL('./src/endpoints/agent-search.ts', import.meta.url),
					prerender: false,
				});
			},
		},
	};
}

export default defineConfig({
	// In Astro 6, output: 'static' is the default and supports per-page opt-out
	// via `export const prerender = false`. The Vercel adapter enables ISR
	// for prerendered pages automatically.
	// Set ENABLE_ISR=false to skip the Vercel adapter entirely (pure static).
	output: 'static',

	// Pages rendered at once: BUILD_CONCURRENCY, else the CPU count capped at 4 (see scripts/build-concurrency.ts).
	build: { concurrency: resolveBuildConcurrency(process.env['BUILD_CONCURRENCY']) },

	// Vercel adapter enables ISR for prerendered pages
	...(isISR ? { adapter: vercel() } : {}),

	// Site URL for sitemap and canonical links
	site: process.env.SITE_URL || 'https://example.com',

	integrations: [
		// Preact for lightweight interactive islands
		// compat: true aliases react → preact/compat so shadcn/ui components work as-is
		preact({ compat: true }),

		// Auto-generate sitemap.xml. Alias taxonomy URLs (they canonicalize to /category/<id>, /tag/<id>), empty
		// tags and the 404 page are left out; item URLs get `lastmod` from `updated_at`.
		sitemap({
			filter: (page) => !/^\/(?:404|chat(?:\/canvas)?)\/?$/.test(new URL(page).pathname),
			serialize: async (entry) => {
				const lookup = await getSitemapLookup();
				const path = new URL(entry.url).pathname;
				const category = path.match(/^\/category\/([^/]+)\/?$/);
				if (category?.[1] && !lookup.categories.has(decodeURIComponent(category[1]))) return undefined;
				const tag = path.match(/^\/tag\/([^/]+)\/?$/);
				if (tag?.[1] && !lookup.tags.has(decodeURIComponent(tag[1]))) return undefined;
				const item = path.match(/^\/item\/([^/]+)\/?$/);
				const lastmod = item?.[1] ? lookup.items.get(decodeURIComponent(item[1])) : undefined;
				return lastmod ? { ...entry, lastmod } : entry;
			},
		}),

		// Ever Works plugin build hooks (onBeforeBuild, onAfterBuild)
		// + webhook endpoint injection when ISR is enabled
		everWorksIntegration({
			getRunner: () => getPluginRunner(),
			getContent: () => getContent(),
			sync: {
				isr: isISR,
				webhook: isISR && !!process.env['WEBHOOK_SECRET'],
				webhookSecret: process.env['WEBHOOK_SECRET'],
			},
		}),

		mcpEndpoint(),
	],

	// Vite configuration
	vite: {
		define: {
			__EVER_WORKS_HOSTED_BUILD__: hostedBuild,
			__EVER_WORKS_AGENTS_DISABLED__: agentsDisabled,
		},
		plugins: [
			// Tailwind CSS v4 via Vite plugin
			tailwindcss(),
		],
		// Optimize dependency pre-bundling
		optimizeDeps: {
			include: ['preact', 'yaml'],
		},
		// Bundle workspace packages through Vite instead of Node's ESM resolver
		// so extensionless TypeScript imports resolve correctly during SSR.
		// Externalize isomorphic-git to avoid Vite module runner timeout on Windows
		// (Vite 7.3.x bug — deep dependency chain resolution exceeds 60s timeout).
		ssr: {
			noExternal: [/^@ever-works\//],
			external: ['isomorphic-git'],
		},
	},
});
