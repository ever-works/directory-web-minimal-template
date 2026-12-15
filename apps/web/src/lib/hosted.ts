import { buildMcpServerCard } from '@ever-works/agent-api';
import { fetchManifest, releaseSettings, type PublicPins } from '@ever-works/plugin-directory-chat/release';
import { hostedSummary, releaseDataset, unavailable } from '@ever-works/plugin-directory-chat/discovery';

export function directoryPins() {
    return releaseSettings(process.env['WORK_SI_SERVICE_ORIGIN'], process.env['WORK_SI_DIRECTORY_ORIGIN']);
}

/** Never fall back to an independently built catalog when the operator selected live discovery. */
export async function directorySummary(full: boolean, isStatic: boolean, mcp: boolean) {
    try {
        const pins = directoryPins();
        if (pins) return await hostedSummary(pins, full, isStatic, mcp);
        return;
    } catch {
        return unavailable();
    }
}

export async function directoryCard(pins: PublicPins, isStatic: boolean, mcp: boolean): Promise<Response> {
    const headers = { 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' };
    if (isStatic || !mcp) return Response.json({ name: 'ever-works-directory', available: false }, { headers });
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
