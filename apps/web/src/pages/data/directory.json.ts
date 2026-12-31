/**
 * `/data/directory.json` — directory metadata, counts and endpoint map (Agent Access Contract v1).
 */
import type { APIRoute } from 'astro';
import { buildDirectoryInfo } from '@ever-works/agent-api';
import { agentOptions, jsonResponse } from '../../lib/agent';
import { getSite } from '../../lib/site';

export const GET: APIRoute = async () => {
    const site = await getSite();
    const directory = buildDirectoryInfo(site.content, agentOptions(site));
    // Keep the public read API intact, while preventing an unconfigured Worker from serving it through hosted MCP.
    const hosted = process.env['WORK_SI_SERVICE_ORIGIN'] || process.env['WORK_SI_DIRECTORY_ORIGIN'];
    return jsonResponse(hosted ? { ...directory, hosted: true } : directory);
};
