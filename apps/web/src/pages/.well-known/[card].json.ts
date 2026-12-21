/**
 * `/.well-known/agent-card.json` and `/.well-known/agent.json` — the A2A Agent Card (the second path is the one A2A
 * used before 0.3; same body). Emitted only when this host runs the agent endpoints (`site.mcpEnabled`: ISR builds
 * and Cloudflare deploys), because the card points at `/a2a`; a pure static host gets no card rather than a false one.
 * See `.specify/features/agent-access.md`.
 */
import type { APIRoute, GetStaticPaths } from 'astro';
import { buildAgentCard, buildDirectoryInfo } from '@ever-works/agent-api';
import { agentOptions, jsonResponse } from '../../lib/agent';
import { getSite, isMcpEnabled } from '../../lib/site';
import { directoryAgentCard, directoryPins, hostedDirectory } from '../../lib/hosted';
import { unavailable } from '@ever-works/plugin-directory-chat/discovery';

export const getStaticPaths: GetStaticPaths = async () => {
    if (hostedDirectory()) return [];
    const site = await getSite();
    return site.mcpEnabled ? [{ params: { card: 'agent-card' } }, { params: { card: 'agent' } }] : [];
};

export const GET: APIRoute = async ({ params, isPrerendered }) => {
    if (params['card'] !== 'agent-card' && params['card'] !== 'agent') {
        return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
    }
    try {
        const pins = directoryPins();
        if (pins) return await directoryAgentCard(pins, isPrerendered, isMcpEnabled());
    } catch {
        return unavailable();
    }
    const site = await getSite();
    const response = jsonResponse(buildAgentCard(buildDirectoryInfo(site.content, agentOptions(site))));
    response.headers.set('Cache-Control', 'no-store');
    return response;
};
