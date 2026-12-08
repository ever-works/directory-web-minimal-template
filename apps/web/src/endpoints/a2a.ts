/**
 * `/a2a` for server (ISR / Vercel) builds — the A2A agent (JSON-RPC, protocol 1.0 and 0.3), injected by
 * `astro.config.ts` next to `/mcp` only when an adapter is present. Static Cloudflare deploys serve `/a2a` from
 * `src/worker/mcp-worker.ts` instead. See `.specify/features/agent-access.md`.
 */
import type { APIRoute } from 'astro';
import { handleA2aRequest } from '@ever-works/agent-api';
import { loadAgentDataset } from '../lib/agent';

export const prerender = false;

export const ALL: APIRoute = ({ request }) => handleA2aRequest(request, { loadDataset: loadAgentDataset });
