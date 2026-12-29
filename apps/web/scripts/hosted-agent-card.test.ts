import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createContext } from 'astro/middleware';
import { GET, getStaticPaths } from '../src/pages/.well-known/[card].json';
import { ALL as search } from '../src/endpoints/agent-search';
import { getSite } from '../src/lib/site';
import { directorySummary } from '../src/lib/hosted';

vi.mock('../src/lib/site', () => ({
    getSite: vi.fn(),
    isMcpEnabled: () => process.env['MCP_ENABLED'] !== 'false'
}));

const origin = 'https://directory.example';
const service = 'https://service.example';
const release = '07fa2e34-a3a1-4f89-875e-4e8f22984309';
const publication = { work_si_release: release, origin, sources: [] };
const fetcher = vi.fn((url: string) =>
    Promise.resolve(Response.json({ ...publication, request_id: new URL(url).searchParams.get('request_id') }))
);

function card(alias: string, isPrerendered = false) {
    const context = createContext({
        request: new Request(origin + '/.well-known/' + alias + '.json'),
        params: { card: alias },
        defaultLocale: 'en'
    });
    context.isPrerendered = isPrerendered;
    return GET(context);
}

function query() {
    const request = new Request(origin + '/.well-known/search?q=clock');
    return search(createContext({ request, defaultLocale: 'en' }));
}

describe('hosted Astro Agent Card and search', () => {
    beforeEach(() => {
        vi.stubGlobal('fetch', fetcher);
        vi.stubEnv('WORK_SI_DIRECTORY_ORIGIN', origin);
        vi.stubEnv('WORK_SI_SERVICE_ORIGIN', service);
        vi.stubEnv('MCP_ENABLED', 'true');
    });

    afterEach(() => {
        vi.unstubAllEnvs();
        vi.unstubAllGlobals();
        vi.clearAllMocks();
    });

    it('never emits a static hosted card, an arbitrary alias or a disabled tool', async () => {
        expect(await getStaticPaths({} as Parameters<typeof getStaticPaths>[0])).toEqual([]);
        expect((await card('agent-card', true)).status).toBe(404);
        expect((await card('other')).status).toBe(404);
        vi.stubEnv('MCP_ENABLED', 'false');
        expect((await card('agent')).status).toBe(404);
        expect((await query()).status).toBe(503);
        vi.stubEnv('MCP_ENABLED', 'true');
        vi.stubGlobal('__EVER_WORKS_AGENTS_DISABLED__', true);
        expect((await card('agent')).status).toBe(404);
        expect((await query()).status).toBe(503);
        expect(fetcher).not.toHaveBeenCalled();
        expect(getSite).not.toHaveBeenCalled();
    });

    it.each(['agent-card', 'agent'])('checks the current publication before serving %s', async (alias) => {
        const response = await card(alias);
        expect(response.status).toBe(200);
        expect(response.headers.get('Cache-Control')).toBe('no-store');
        expect(response.headers.get('X-Work-SI-Release')).toBe(release);
        expect(await response.json()).toMatchObject({ url: origin + '/a2a' });
        fetcher.mockResolvedValueOnce(new Response(null, { status: 410 }));
        expect((await card(alias)).status).toBe(503);
        expect(fetcher).toHaveBeenCalledTimes(2);
        expect(getSite).not.toHaveBeenCalled();
    });

    it('rejects missing runtime bindings on a hosted build without reading a second dataset', async () => {
        vi.stubGlobal('__EVER_WORKS_HOSTED_BUILD__', true);
        vi.stubEnv('WORK_SI_DIRECTORY_ORIGIN', undefined);
        expect((await card('agent-card')).status).toBe(503);
        vi.stubEnv('WORK_SI_SERVICE_ORIGIN', undefined);
        expect((await card('agent')).status).toBe(503);
        expect((await directorySummary(true, false, true))?.status).toBe(503);
        const denied = await query();
        expect(denied.status).toBe(503);
        expect(denied.headers.get('Cache-Control')).toBe('no-store');
        expect(fetcher).not.toHaveBeenCalled();
        expect(getSite).not.toHaveBeenCalled();
    });

    it('still generates ordinary agent aliases on an enabled local directory', async () => {
        vi.stubEnv('WORK_SI_DIRECTORY_ORIGIN', undefined);
        vi.stubEnv('WORK_SI_SERVICE_ORIGIN', undefined);
        vi.mocked(getSite).mockResolvedValueOnce({ mcpEnabled: true } as Awaited<ReturnType<typeof getSite>>);
        const paths = await getStaticPaths({} as Parameters<typeof getStaticPaths>[0]);
        expect(paths).toEqual([{ params: { card: 'agent-card' } }, { params: { card: 'agent' } }]);
        expect(fetcher).not.toHaveBeenCalled();
        expect(getSite).toHaveBeenCalledOnce();
    });
});
