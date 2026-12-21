/**
 * `/.well-known/search?q=<query>` for server (ISR / Vercel) builds — the agent search (Markdown), advertised by the
 * `agent:*` meta tags of every page. Injected by `astro.config.ts` next to `/mcp`; static Cloudflare deploys serve it
 * from `src/worker/mcp-worker.ts`. See `.specify/features/agent-access.md`.
 */
import type { APIRoute } from 'astro';
import { handleAgentSearchRequest } from '@ever-works/agent-api';
import { loadAgentDataset } from '../lib/agent';

export const prerender = false;

export const ALL: APIRoute = ({ request }) =>
    handleAgentSearchRequest(request, {
        loadDataset: loadAgentDataset,
        hosted: Boolean(process.env['WORK_SI_SERVICE_ORIGIN'] || process.env['WORK_SI_DIRECTORY_ORIGIN'])
    });
