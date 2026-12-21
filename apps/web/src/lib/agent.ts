/**
 * Agent Access glue for the web app: build options for `@ever-works/agent-api`, the dataset of the on-demand agent
 * endpoints and a JSON response helper.
 * See `.specify/features/agent-access.md`.
 */

import { releaseDataset } from '@ever-works/plugin-directory-chat/discovery';
import { fetchManifest } from '@ever-works/plugin-directory-chat/release';
import { directoryPins, directoryToolsEnabled } from './hosted';
import { createAgentDataset } from '@ever-works/agent-api';
import type { AgentBuildOptions, AgentDataset } from '@ever-works/agent-api';
import type { ContentData } from '@ever-works/core';
import { getSite } from './site';
import type { SiteContext } from './site';

/** Options for the agent-api builders, derived from the site context. */
export function agentOptions(site: SiteContext): AgentBuildOptions {
    return {
        siteUrl: site.siteUrl,
        description: site.description,
        dataRepository: site.dataRepository?.url ?? null,
        submitUrl: site.submitHref,
        mcpEnabled: site.mcpEnabled,
        generator: 'ever-works-minimal'
    };
}

let datasetCache: { content: ContentData; dataset: AgentDataset } | null = null;

/**
 * The agent dataset of the on-demand endpoints (`/mcp`, `/a2a`, `/.well-known/search` in ISR builds), rebuilt only
 * when the content cache hands out new content (e.g. after an ISR refresh).
 */
export async function loadAgentDataset(): Promise<AgentDataset> {
    const pins = directoryPins();
    if (pins) {
        if (!directoryToolsEnabled(process.env['MCP_ENABLED'] !== 'false'))
            throw new Error('Public agent access disabled');
        return releaseDataset(await fetchManifest(pins));
    }
    const site = await getSite();
    if (!datasetCache || datasetCache.content !== site.content) {
        datasetCache = { content: site.content, dataset: createAgentDataset(site.content, agentOptions(site)) };
    }
    return datasetCache.dataset;
}

/** JSON response for public, cacheable, CORS-enabled data endpoints. */
export function jsonResponse(body: unknown, contentType = 'application/json; charset=utf-8'): Response {
    return new Response(JSON.stringify(body), {
        status: 200,
        headers: {
            'Content-Type': contentType,
            'Cache-Control': 'public, max-age=300, s-maxage=900',
            'Access-Control-Allow-Origin': '*'
        }
    });
}
