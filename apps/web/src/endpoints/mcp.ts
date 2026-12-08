/**
 * `/mcp` for server (ISR / Vercel) builds — injected by `astro.config.ts` only when an adapter is present
 * (`ENABLE_ISR` not `false`). Static Cloudflare deploys serve `/mcp` from `src/worker/mcp-worker.ts` instead.
 */
import type { APIRoute } from 'astro';
import { handleMcpRequest } from '@ever-works/agent-api';
import { loadAgentDataset } from '../lib/agent';

export const prerender = false;

export const ALL: APIRoute = ({ request }) => handleMcpRequest(request, { loadDataset: loadAgentDataset });
