import { afterEach, describe, it, expect, vi } from 'vitest';
import worker from '../src/worker/mcp-worker';
import { releaseDataset } from '@ever-works/plugin-directory-chat/discovery';

const origin = 'https://directory.example';
const service = 'https://service.example';
const release = '07fa2e34-a3a1-4f89-875e-4e8f22984309';
const asset = vi.fn(async () => Response.json({ name: 'private' }));
const env = { WORK_SI_SERVICE_ORIGIN: service, WORK_SI_DIRECTORY_ORIGIN: origin, ASSETS: { fetch: asset } };
const source = {
    slug: 'calendar',
    title: 'Calendar',
    description: 'Plan a week.',
    path: '/item/calendar',
    digest: 'e22b4d72eba5ab18be8c580a8f6b72cc54c7633b5cf592816c4769bdb5db77fd'
};

const call = (name: string, args: Record<string, string> = {}) =>
    worker.fetch(
        new Request(origin + '/mcp', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
            body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } })
        }),
        env
    );

function publication(url: string, value: object) {
    const request = new URL(url);
    expect(request.origin + request.pathname).toBe(service + '/api/work-si/manifest');
    const requestId = request.searchParams.get('request_id');
    expect(requestId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    return Promise.resolve(Response.json({ ...value, request_id: requestId }));
}

describe('the hosted directory worker', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
        vi.clearAllMocks();
    });

    it('serves the same release through tools, server card and summaries without using static files', async () => {
        const fetcher = vi.fn((url: string, init: RequestInit) => {
            expect(new Headers(init.headers).get('Origin')).toBe(origin);
            return publication(url, { work_si_release: release, origin, sources: [source] });
        });
        vi.stubGlobal('fetch', fetcher);
        for (const path of ['/llms.txt', '/llms-full.txt', '/.well-known/mcp.json']) {
            const response = await worker.fetch(new Request('https://caller.example' + path), env);
            expect(response.headers.get('Cache-Control')).toBe('no-store');
            expect(await response.text()).toContain(release);
        }
        const list = await call('list_items');
        expect(await list.json()).toMatchObject({
            result: {
                structuredContent: {
                    work_si_release: release,
                    items: [{ name: 'Calendar', digest: source.digest }]
                }
            }
        });
        const missing = await call('get_item', { slug: 'unlisted' });
        expect(await missing.json()).toMatchObject({ result: { isError: true } });
        expect(fetcher).toHaveBeenCalledTimes(5);
        expect(asset).not.toHaveBeenCalled();
    });

    it('only advertises enabled endpoints on the pinned public origin', async () => {
        const manifest = { work_si_release: release, origin, sources: [source] };
        vi.stubGlobal('fetch', (url: string) => publication(url, manifest));
        const result = await call('get_directory_info');
        expect(await result.json()).toMatchObject({
            result: {
                structuredContent: {
                    work_si_release: release,
                    endpoints: {
                        mcp: origin + '/mcp',
                        a2a: origin + '/a2a',
                        agent_card: origin + '/.well-known/agent-card.json',
                        search: origin + '/.well-known/search?q={query}'
                    }
                }
            }
        });
        expect(releaseDataset(manifest, false).directory.endpoints).toMatchObject({
            mcp: null,
            a2a: null,
            agent_card: null,
            search: null
        });
        expect(asset).not.toHaveBeenCalled();
    });

    it.each(['agent-card', 'agent'])(
        'checks the release on every %s request and omits local-only skills',
        async (alias) => {
            const request = new Request('https://caller.example/.well-known/' + alias + '.json');
            const manifest = { work_si_release: release, origin, sources: [source] };
            const fetcher = vi
                .fn()
                .mockImplementationOnce((url: string) => publication(url, manifest))
                .mockImplementationOnce((url: string) =>
                    publication(url, { ...manifest, origin: 'https://other.example' })
                )
                .mockResolvedValueOnce(new Response(null, { status: 410 }));
            vi.stubGlobal('fetch', fetcher);
            const response = await worker.fetch(request, env);
            expect(response.status).toBe(200);
            expect(response.headers.get('Cache-Control')).toBe('no-store');
            expect(response.headers.get('X-Work-SI-Release')).toBe(release);
            expect(response.headers.get('Access-Control-Expose-Headers')).toContain('X-Work-SI-Release');
            const card = await response.json();
            expect(card).toMatchObject({ url: origin + '/a2a', provider: { url: origin } });
            expect(JSON.stringify(card)).not.toMatch(/category|featured|"tag"|related|write-up|private/i);
            for (const bindings of [env, env, { ...env, WORK_SI_SERVICE_ORIGIN: '' }]) {
                const denied = await worker.fetch(request, bindings);
                expect(denied.status).toBe(503);
                expect(denied.headers.get('Cache-Control')).toBe('no-store');
                expect(denied.headers.get('Access-Control-Allow-Origin')).toBe('*');
                expect(await denied.text()).not.toContain(release);
            }
            expect(fetcher).toHaveBeenCalledTimes(3);
            expect(asset).not.toHaveBeenCalled();
        }
    );

    it('serves no card or tools when disabled and preserves ordinary static cards', async () => {
        const fetcher = vi.fn();
        vi.stubGlobal('fetch', fetcher);
        const path = '/.well-known/agent-card.json';
        for (const route of [path, '/.well-known/agent.json', '/a2a', '/mcp', '/.well-known/search']) {
            const response = await worker.fetch(new Request(origin + route), { ...env, MCP_ENABLED: 'false' });
            expect(response.status).toBe(404);
            expect(response.headers.get('Access-Control-Allow-Origin')).toBe('*');
            expect(response.headers.get('Cache-Control')).toBe('no-store');
        }
        const mcp = await worker.fetch(new Request(origin + '/.well-known/mcp.json'), { ...env, MCP_ENABLED: 'false' });
        expect(await mcp.json()).toMatchObject({ available: false });
        expect(fetcher).not.toHaveBeenCalled();
        expect(asset).not.toHaveBeenCalled();
        await worker.fetch(new Request(origin + path), { ASSETS: env.ASSETS });
        expect(asset).toHaveBeenCalledOnce();
    });

    it('rechecks static publication mode on a warm cache before search, A2A or MCP', async () => {
        const { directory, items } = releaseDataset({ origin, work_si_release: release, sources: [source] });
        let mode: 'local' | 'hosted' | 'unavailable' = 'local';
        let reads = 0;
        const fetch = vi.fn(async (request: Request) => {
            const path = new URL(request.url).pathname;
            if (path === '/data/directory.json') {
                if (mode === 'unavailable') return new Response(null, { status: 404 });
                return Response.json({
                    ...directory,
                    work_si_release: undefined,
                    hosted: mode === 'hosted' || undefined
                });
            }
            if (path === '/data/items.json') {
                reads++;
                return Response.json({ items: items.map((item) => ({ ...item, work_si_release: undefined })) });
            }
            if (path === '/data/categories.json') return Response.json({ categories: [] });
            if (path === '/data/tags.json') return Response.json({ tags: [] });
            throw new Error('Unexpected asset read');
        });
        const bindings = { ASSETS: { fetch } };
        const search = () => worker.fetch(new Request(origin + '/.well-known/search?q=Calendar'), bindings);
        for (let i = 0; i < 2; i++) {
            const local = await search();
            expect(local.status).toBe(200);
            expect(await local.text()).toContain(source.description);
        }
        expect(reads).toBe(1);

        mode = 'hosted';
        const result = await search();
        expect(result.status).toBe(503);
        expect(result.headers.get('Cache-Control')).toBe('no-store');
        expect(await result.text()).not.toContain(source.description);
        for (const [route, method, params] of [
            ['/mcp', 'tools/call', { name: 'list_items' }],
            [
                '/a2a',
                'message/send',
                {
                    message: {
                        role: 'user',
                        kind: 'message',
                        messageId: 'synthetic',
                        parts: [{ kind: 'text', text: 'Calendar' }]
                    }
                }
            ]
        ] as const) {
            const response = await worker.fetch(
                new Request(origin + route, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
                    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params })
                }),
                bindings
            );
            expect(await response.json()).toHaveProperty('error');
        }
        mode = 'unavailable';
        expect((await search()).ok).toBe(false);
        expect(reads).toBe(1);
        mode = 'local';
        expect((await search()).status).toBe(200);
        expect(reads).toBe(2);
    });

    it('does not load item files if a hosted build lost its Worker bindings', async () => {
        const assets = vi.fn(async () => Response.json({ hosted: true }));
        const response = await worker.fetch(
            new Request(origin + '/mcp', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
                body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'list_items' } })
            }),
            { ASSETS: { fetch: assets } }
        );
        expect(await response.json()).toHaveProperty('error');
        expect(assets).toHaveBeenCalledTimes(1);
    });

    it('fails closed after revocation and on incomplete pins', async () => {
        vi.stubGlobal('fetch', async () => new Response(null, { status: 404 }));
        expect((await worker.fetch(new Request(origin + '/llms.txt'), env)).status).toBe(503);
        expect(
            (await worker.fetch(new Request(origin + '/mcp'), { ...env, WORK_SI_DIRECTORY_ORIGIN: '' })).status
        ).toBe(503);
        expect(await (await call('get_directory_info')).json()).toHaveProperty('error');
        expect(asset).not.toHaveBeenCalled();
    });
});
