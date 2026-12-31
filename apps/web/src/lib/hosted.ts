import { buildAgentCard, buildMcpServerCard } from '@ever-works/agent-api';
import { fetchManifest, releaseSettings, type PublicPins } from '@ever-works/plugin-directory-chat/release';
import { hostedSummary, releaseDataset, unavailable } from '@ever-works/plugin-directory-chat/discovery';

// Vite embeds only these build decisions. Runtime origins still have to be supplied and validated.
declare const __EVER_WORKS_HOSTED_BUILD__: boolean;
declare const __EVER_WORKS_AGENTS_DISABLED__: boolean;

export function hostedDirectory(): boolean {
    return (
        (typeof __EVER_WORKS_HOSTED_BUILD__ !== 'undefined' && __EVER_WORKS_HOSTED_BUILD__) ||
        Boolean(process.env['WORK_SI_SERVICE_ORIGIN'] || process.env['WORK_SI_DIRECTORY_ORIGIN'])
    );
}

export function directoryToolsEnabled(enabled: boolean): boolean {
    return enabled && !(typeof __EVER_WORKS_AGENTS_DISABLED__ !== 'undefined' && __EVER_WORKS_AGENTS_DISABLED__);
}

export function directoryPins() {
    const pins = releaseSettings(process.env['WORK_SI_SERVICE_ORIGIN'], process.env['WORK_SI_DIRECTORY_ORIGIN']);
    if (!pins && hostedDirectory()) throw new Error('Public release bindings required');
    return pins;
}

/** Never fall back to an independently built catalog when the operator selected live discovery. */
export async function directorySummary(full: boolean, isStatic: boolean, mcp: boolean) {
    try {
        const pins = directoryPins();
        if (pins) return await hostedSummary(pins, full, isStatic, directoryToolsEnabled(mcp));
        return;
    } catch {
        return unavailable();
    }
}

export async function directoryCard(pins: PublicPins, isStatic: boolean, mcp: boolean): Promise<Response> {
    const headers = { 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' };
    if (isStatic || !directoryToolsEnabled(mcp))
        return Response.json({ name: 'ever-works-directory', available: false }, { headers });
    try {
        const { directory } = releaseDataset(await fetchManifest(pins));
        return Response.json(
            { ...buildMcpServerCard(directory), work_si_release: directory.work_si_release },
            { headers }
        );
    } catch {
        return unavailable();
    }
}

/** Both A2A aliases describe only the current public release. Never prerender a hosted card. */
export async function directoryAgentCard(pins: PublicPins, isStatic: boolean, enabled: boolean): Promise<Response> {
    const headers = { 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' };
    if (isStatic || !directoryToolsEnabled(enabled)) return new Response(null, { status: 404, headers });
    try {
        const { directory } = releaseDataset(await fetchManifest(pins));
        const card = buildAgentCard(directory);
        if (!card) return new Response(null, { status: 404, headers });
        return Response.json(card, {
            headers: {
                ...headers,
                'X-Work-SI-Release': directory.work_si_release,
                'Access-Control-Expose-Headers': 'X-Work-SI-Release'
            }
        });
    } catch {
        return unavailable();
    }
}
