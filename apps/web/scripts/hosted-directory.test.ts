import { afterEach, describe, it, expect, vi } from 'vitest';
import worker from '../src/worker/mcp-worker';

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
    digest: 'c'.repeat(64)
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

describe('the hosted directory worker', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
        vi.clearAllMocks();
    });

    it('serves the same release through tools, server card and summaries without using static files', async () => {
        const fetcher = vi.fn(async (url: string, init: RequestInit) => {
            expect(url).toBe(service + '/api/work-si/manifest');
            expect(new Headers(init.headers).get('Origin')).toBe(origin);
            return Response.json({ work_si_release: release, origin, sources: [source] });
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

    it('does not load item files if a hosted build lost its Worker bindings', async () => {
        const assets = vi.fn(async () => Response.json({ hosted: true }));
        const response = await worker.fetch(new Request(origin + '/mcp', {
            method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
            body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'list_items' } })
        }), { ASSETS: { fetch: assets } });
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
