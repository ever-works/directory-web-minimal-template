/**
 * Cloudflare Worker entry for static deploys (`.github/workflows/deploy_cloudflare.yaml`).
 *
 * The Worker is configured with `assets.run_worker_first: ["/mcp", "/mcp/*", "/a2a", "/.well-known/search"]`, so it
 * only runs for the agent endpoints — MCP (`/mcp`), the A2A agent (`/a2a`) and the agent search
 * (`/.well-known/search`): every other request is served straight from Workers Static Assets (no Worker invocation,
 * no cost). A hosted deployment must also send the live summaries and discovery cards to this Worker before
 * static assets. See the hosted deployment guide in docs/guides/directory-chat.md.
 *
 * The agent dataset is read from the site's own static read API through the `ASSETS` binding
 * (`/data/directory.json`, `/data/items.json`, `/data/categories.json`, `/data/tags.json`; item details on demand
 * from `/data/items/<slug>.json`) and cached per isolate for a few minutes. See `.specify/features/agent-access.md`.
 */

import { hostedSummary, releaseDataset, unavailable } from '@ever-works/plugin-directory-chat/discovery';
import { fetchManifest, releaseSettings, type PublicPins } from '@ever-works/plugin-directory-chat/release';
import { directoryAgentCard, directoryCard } from '../lib/hosted';
import { handleA2aRequest } from '@ever-works/agent-api/a2a';
import { handleAgentSearchRequest, HostedPublicationRequired } from '@ever-works/agent-api/agent-search';
import { handleMcpRequest } from '@ever-works/agent-api/mcp';
import type {
    AgentDataset,
    CategoriesDocument,
    DirectoryInfo,
    ItemDetail,
    ItemsDocument,
    TagsDocument
} from '@ever-works/agent-api/types';

/** Minimal shape of the Workers Static Assets binding. */
interface AssetsBinding {
    fetch(request: Request): Promise<Response>;
}

/** Worker environment bindings. */
export interface WorkerEnv {
    ASSETS: AssetsBinding;
    MCP_ENABLED?: string;
    WORK_SI_SERVICE_ORIGIN?: string;
    WORK_SI_DIRECTORY_ORIGIN?: string;
}

const CACHE_TTL_MS = 5 * 60 * 1000;
interface LocalCache {
    assets: AssetsBinding;
    origin: string;
    directory: string;
    at: number;
    dataset: Promise<AgentDataset>;
}
let cached: LocalCache | null = null;

async function readJson<T>(env: WorkerEnv, origin: string, path: string): Promise<T> {
    const response = await env.ASSETS.fetch(new Request(new URL(path, origin)));
    if (!response.ok) throw new Error(`${path} returned HTTP ${response.status}`);
    return (await response.json()) as T;
}

/**
 * Load the MCP dataset from the static read API.
 *
 * @param env - Worker bindings
 * @param origin - Request origin (used to build asset URLs)
 */
export async function loadDatasetFromAssets(env: WorkerEnv, origin: string): Promise<AgentDataset> {
    return localDataset(env, origin, await localDirectory(env, origin));
}

async function localDirectory(env: WorkerEnv, origin: string): Promise<DirectoryInfo> {
    const directory = await readJson<DirectoryInfo>(env, origin, '/data/directory.json');
    if ('hosted' in directory || 'work_si_release' in directory) throw new HostedPublicationRequired();
    if (directory.version !== 1) throw new Error('Local directory unavailable');
    return directory;
}

async function localDataset(env: WorkerEnv, origin: string, directory: DirectoryInfo): Promise<AgentDataset> {
    const [items, categories, tags] = await Promise.all([
        readJson<ItemsDocument>(env, origin, '/data/items.json'),
        readJson<CategoriesDocument>(env, origin, '/data/categories.json'),
        readJson<TagsDocument>(env, origin, '/data/tags.json')
    ]);
    const known = new Set(items.items.map((item) => item.slug));
    return {
        directory,
        items: items.items,
        categories: categories.categories,
        tags: tags.tags,
        async getItem(slug: string): Promise<ItemDetail | null> {
            if (!known.has(slug)) return null;
            return readJson<ItemDetail>(env, origin, `/data/items/${encodeURIComponent(slug)}.json`);
        }
    };
}

async function dataset(env: WorkerEnv, origin: string): Promise<AgentDataset> {
    // Bindings can disappear between requests. A warm isolate must still honor a hosted replacement.
    const directory = await localDirectory(env, origin).catch((error: unknown) => {
        if (cached?.origin === origin && cached.assets === env.ASSETS) cached = null;
        throw error;
    });
    const key = JSON.stringify(directory);
    const now = Date.now();
    if (
        !cached ||
        cached.assets !== env.ASSETS ||
        cached.origin !== origin ||
        cached.directory !== key ||
        now - cached.at > CACHE_TTL_MS
    ) {
        const promise = localDataset(env, origin, directory);
        cached = { assets: env.ASSETS, origin, directory: key, at: now, dataset: promise };
        promise.catch(() => {
            if (cached?.dataset === promise) cached = null;
        });
    }
    return cached.dataset;
}

const agentCards = new Set(['/.well-known/agent-card.json', '/.well-known/agent.json']);
const agentRoutes = new Set(['/mcp', '/mcp/', '/a2a', '/a2a/', '/.well-known/search', ...agentCards]);

function discovery(path: string, pins: PublicPins, enabled: boolean) {
    if (path === '/llms.txt' || path === '/llms-full.txt') {
        return hostedSummary(pins, path === '/llms-full.txt', false, enabled);
    }
    if (path === '/.well-known/mcp.json') return directoryCard(pins, false, enabled);
    if (agentCards.has(path)) return directoryAgentCard(pins, false, enabled);
    return;
}

export default {
    async fetch(request: Request, env: WorkerEnv): Promise<Response> {
        const url = new URL(request.url);
        const enabled = env.MCP_ENABLED !== 'false';
        if (!enabled && agentRoutes.has(url.pathname)) {
            return new Response(null, {
                status: 404,
                headers: { 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' }
            });
        }
        const search = url.pathname === '/.well-known/search';
        const hosted = Boolean(env.WORK_SI_SERVICE_ORIGIN || env.WORK_SI_DIRECTORY_ORIGIN);
        let pins: ReturnType<typeof releaseSettings>;
        try {
            pins = releaseSettings(env.WORK_SI_SERVICE_ORIGIN, env.WORK_SI_DIRECTORY_ORIGIN);
        } catch {
            // Search handles HEAD and preflight before loading data, even on a partial binding.
            if (!search) return unavailable();
        }
        const response = pins && discovery(url.pathname, pins, enabled);
        if (response) return response;
        const loadDataset = async () => {
            if (pins) return releaseDataset(await fetchManifest(pins));
            if (hosted) throw new Error('Public release bindings required');
            return dataset(env, url.origin);
        };
        if (url.pathname === '/mcp' || url.pathname === '/mcp/') {
            return handleMcpRequest(request, { loadDataset });
        }
        if (url.pathname === '/a2a' || url.pathname === '/a2a/') {
            return handleA2aRequest(request, { loadDataset });
        }
        if (search) {
            return handleAgentSearchRequest(request, { loadDataset, hosted });
        }
        return env.ASSETS.fetch(request);
    }
};
