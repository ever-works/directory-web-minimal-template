import { test, expect } from '@playwright/test';
import { createServer, type Server } from 'node:http';
import { once } from 'node:events';

const first = '07fa2e34-a3a1-4f89-875e-4e8f22984309';
const replacement = 'b906b4d2-8b10-4033-ae41-d9a104ae0cbf';
const item = {
    slug: 'clock',
    title: 'Clock',
    description: 'Plan an hour.',
    path: '/item/clock',
    digest: '835e2559d17d7b4465585c92267f599616b1d6c586f9da22f0a103f5b14024b5',
    private_note: 'unpublished'
};

async function listen(server: Server) {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Missing local server address');
    return 'http://127.0.0.1:' + address.port;
}

async function stop(server: Server) {
    if (!server.listening) return;
    const closed = once(server, 'close');
    server.close();
    server.closeAllConnections();
    await closed;
}

test('hosted Worker discovery and search change with the public release and stop after withdrawal', async ({
    request
}) => {
    // Load the app through Playwright's TS loader, outside this package's compilation root.
    const entry = '../../web/src/worker/mcp-worker.ts';
    const { default: worker } = await import(entry);
    let release: string | null = first;
    let origin = '';
    let service = '';
    let assets = 0;
    let reads = 0;
    const requestIds = new Set<string>();
    const manifest = createServer((req, res) => {
        const requestId = /^\/api\/work-si\/manifest\?request_id=([0-9a-f-]{36})$/.exec(req.url ?? '')?.[1];
        if (
            !requestId ||
            requestIds.has(requestId) ||
            req.headers.origin !== origin ||
            req.headers.cookie ||
            req.headers.authorization
        ) {
            res.writeHead(400).end();
            return;
        }
        requestIds.add(requestId);
        reads++;
        if (!release) {
            res.writeHead(410).end('unpublished');
            return;
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
            JSON.stringify({
                request_id: requestId,
                work_si_release: release,
                origin,
                sources: release === first ? [item] : []
            })
        );
    });
    const site = createServer(async (req, res) => {
        try {
            const response: Response = await worker.fetch(new Request(origin + req.url, { method: req.method }), {
                WORK_SI_SERVICE_ORIGIN: service,
                WORK_SI_DIRECTORY_ORIGIN: origin,
                ASSETS: {
                    fetch() {
                        assets++;
                        throw new Error('Unexpected asset read');
                    }
                }
            });
            res.writeHead(response.status, Object.fromEntries(response.headers));
            res.end(Buffer.from(await response.arrayBuffer()));
        } catch {
            res.writeHead(500).end();
        }
    });
    try {
        service = await listen(manifest);
        origin = await listen(site);
        const search = origin + '/.well-known/search?q=clock';
        const cards = ['agent-card', 'agent'].map((name) => origin + '/.well-known/' + name + '.json');
        for (const url of cards) {
            const response = await request.get(url);
            expect(response.status()).toBe(200);
            expect(response.headers()['cache-control']).toBe('no-store');
            expect(response.headers()['x-work-si-release']).toBe(first);
            expect(await response.json()).toMatchObject({ url: origin + '/a2a' });
        }
        const invalid = await request.get(origin + '/.well-known/search');
        expect(invalid.status()).toBe(400);
        expect(invalid.headers()['cache-control']).toBe('no-store');
        const result = await request.get(search);
        expect(result.status()).toBe(200);
        expect(result.headers()['cache-control']).toBe('no-store');
        expect(result.headers()['x-work-si-release']).toBe(first);
        const body = await result.text();
        expect(body).toContain(first);
        expect(body).toContain(origin + '/item/clock');
        expect(body).not.toContain('unpublished');
        const head = await request.head(search);
        expect(head.headers()['x-work-si-release']).toBe(first);
        expect(await head.text()).toBe('');
        release = replacement;
        const empty = await request.get(search);
        expect(empty.status()).toBe(200);
        expect(empty.headers()['cache-control']).toBe('no-store');
        expect(empty.headers()['x-work-si-release']).toBe(replacement);
        expect(await empty.text()).not.toContain('/item/clock');
        release = null;
        for (const url of [...cards, search]) {
            const denied = await request.get(url);
            expect(denied.status()).toBe(503);
            expect(denied.headers()['cache-control']).toBe('no-store');
            expect(denied.headers()['x-work-si-release']).toBeUndefined();
            expect(await denied.text()).not.toContain('unpublished');
        }
        expect(assets).toBe(0);
        expect(reads).toBe(8);
    } finally {
        await Promise.all([stop(site), stop(manifest)]);
    }
});
