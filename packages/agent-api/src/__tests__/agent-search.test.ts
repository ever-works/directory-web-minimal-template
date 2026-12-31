import { describe, it, expect, vi } from 'vitest';
import {
    buildAgentSearchMeta,
    handleAgentSearchRequest,
    quotedText,
    runAgentSearch,
    searchLimit
} from '../agent-search';
import { buildDirectoryInfo, createAgentDataset } from '../build';
import { content } from './fixtures';

const SITE = 'https://crm.ever.works';
const dataset = createAgentDataset(content(), { siteUrl: SITE, description: 'CRM software.', mcpEnabled: true });
const search = (query: string, init: RequestInit = {}) =>
    handleAgentSearchRequest(new Request(`${SITE}/.well-known/search${query}`, init), {
        loadDataset: async () => dataset
    });

describe('agent:* meta tags', () => {
    it('point at /.well-known/search with a {query} placeholder and GET', () => {
        const meta = buildAgentSearchMeta(dataset.directory);
        expect(meta).toMatchObject({
            endpoint: `${SITE}/.well-known/search?q={query}`,
            method: 'GET',
            documentation: `${SITE}/llms.txt`
        });
        expect(meta?.instructions).toContain('Results are returned in Markdown');
    });

    it('are absent when the host serves no search', () => {
        expect(buildAgentSearchMeta(buildDirectoryInfo(content(), { siteUrl: SITE }))).toBeNull();
    });
});

describe('/.well-known/search', () => {
    it('answers Markdown with page, website, Markdown-twin and JSON links', async () => {
        const response = await search('?q=hubspot');
        expect(response.status).toBe(200);
        expect(response.headers.get('cache-control')).toBe('public, max-age=300, s-maxage=900');
        expect(response.headers.get('content-type')).toBe('text/markdown; charset=utf-8');
        expect(response.headers.get('access-control-allow-origin')).toBe('*');
        const body = await response.text();
        expect(body.startsWith('# Search results for: "hubspot"\n')).toBe(true);
        expect(body).toContain(`## 1. [HubSpot CRM](${SITE}/item/hubspot)`);
        expect(body).toContain(`- Details: ${SITE}/item/hubspot.md (Markdown), ${SITE}/data/items/hubspot.json (JSON)`);
    });

    it('honours limit, says so when nothing matches, and answers 400 without q', async () => {
        expect(await (await search('?query=crm&limit=1')).text()).not.toContain('## 2.');
        expect(await (await search('?q=zzzz')).text()).toContain('No tools in Awesome CRM match');
        expect((await search('')).status).toBe(400);
    });

    it('answers a query with no letter or digit as no match, not the whole directory', async () => {
        for (const query of ['?q=-', '?q=%3F', '?q=%2B%2B%2B']) {
            const response = await search(query);
            expect(response.status).toBe(200);
            const body = await response.text();
            expect(body).toContain('No tools in Awesome CRM match');
            expect(body).not.toContain('best match first');
            expect(body).not.toContain('## 1.');
        }
        expect(runAgentSearch(dataset, '?!', 10)).toEqual({ query: '?!', total: 0, items: [] });
    });

    it('escapes the echoed query so it cannot form a link or an HTML tag', async () => {
        const body = await (await search(`?q=${encodeURIComponent('[text](https://evil.example) <b> \\ "x"')}`)).text();
        expect(body.split('\n')[0]).toBe(
            '# Search results for: "\\[text\\](https://evil.example) \\<b\\> \\\\ \\"x\\""'
        );
        expect(quotedText('a\n [b]')).toBe('a \\[b\\]');
    });

    it('searches only the first 500 characters of q', async () => {
        const body = await (await search(`?q=hubspot${'%20'.repeat(495)}zzzz`)).text();
        expect(body).toContain('## 1. [HubSpot CRM]');
    });

    it('answers 405 to POST, 204 to OPTIONS and an empty body to HEAD', async () => {
        const post = await search('?q=x', { method: 'POST' });
        expect(post.status).toBe(405);
        expect(post.headers.get('allow')).toBe('GET, HEAD, OPTIONS');
        expect((await search('?q=x', { method: 'OPTIONS' })).status).toBe(204);
        const head = await search('?q=crm', { method: 'HEAD' });
        expect(head.status).toBe(200);
        expect(await head.text()).toBe('');
    });

    it('clamps limit to 1-50, default 10', () => {
        expect([searchLimit(null), searchLimit('x'), searchLimit('0'), searchLimit('99'), searchLimit('3.7')]).toEqual([
            10, 10, 1, 50, 3
        ]);
    });
});

describe('hosted agent search', () => {
    const local = dataset;
    const url = SITE + '/.well-known/search';
    const endpoint = (q = 'hubspot', method = 'GET') => new Request(url + '?q=' + q, { method });
    const first = '00000000-0000-4000-8000-000000000001';
    const next = '00000000-0000-4000-8000-000000000002';
    const release = (id: string) => ({
        ...local,
        directory: { ...local.directory, work_si_release: id },
        items: local.items.map((row) => ({ ...row, description: 'Public [text](https://other.example) <em>' }))
    });
    const request = (req: Request, loadDataset: () => Promise<typeof local>, hosted = true) =>
        handleAgentSearchRequest(req, { loadDataset, hosted });

    it('identifies each release and omits independently published details', async () => {
        let current = first;
        const loadDataset = () => Promise.resolve(release(current));
        const res = await request(endpoint(), loadDataset);
        expect(res.status).toBe(200);
        expect(res.headers.get('cache-control')).toBe('no-store');
        expect(res.headers.get('x-work-si-release')).toBe(first);
        expect(res.headers.get('access-control-expose-headers')).toBe('X-Work-SI-Release');
        const text = await res.text();
        expect(text).toContain('work_si_release: ' + first);
        expect(text).toContain('[HubSpot CRM](' + SITE + '/item/hubspot)');
        expect(text).toContain('Public \\[text\\]\\(https://other.example\\) \\<em\\>');
        expect(text).not.toMatch(/Website:|Details:|Categories:|\.md\b|\/data\/|llms\.txt/);

        current = next;
        const head = await request(endpoint('hubspot', 'HEAD'), loadDataset);
        expect(head.status).toBe(200);
        expect(head.headers.get('cache-control')).toBe('no-store');
        expect(head.headers.get('x-work-si-release')).toBe(next);
        expect(await head.text()).toBe('');
        const empty = await request(endpoint('-'), loadDataset, false);
        expect(empty.status).toBe(200);
        expect(empty.headers.get('cache-control')).toBe('no-store');
        expect(empty.headers.get('x-work-si-release')).toBe(next);
        const body = await empty.text();
        expect(body).toContain('work_si_release: ' + next);
        expect(body).toContain('No tools in ');
        expect(body).not.toMatch(/\/data\/|## 1\./);
    });

    it('never caches early returns or reads a dataset for them', async () => {
        let calls = 0;
        const loadDataset = () => {
            calls++;
            return Promise.resolve(release(first));
        };
        for (const [method, status] of [
            ['GET', 400],
            ['HEAD', 400],
            ['POST', 405],
            ['OPTIONS', 204]
        ] as const) {
            const response = await request(endpoint('', method), loadDataset);
            expect(response.status).toBe(status);
            expect(response.headers.get('cache-control')).toBe('no-store');
            expect(response.headers.get('x-work-si-release')).toBe(null);
        }
        expect(calls).toBe(0);
    });

    it('refuses unavailable releases and local fallback without emitting provider details', async () => {
        const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
        try {
            const offline = () => Promise.reject(new Error('synthetic-provider-path'));
            for (const loadDataset of [offline, () => Promise.resolve(local)]) {
                const res = await request(endpoint(), loadDataset);
                expect(res.status).toBe(503);
                expect(res.headers.get('cache-control')).toBe('no-store');
                expect(res.headers.get('x-work-si-release')).toBe(null);
                expect(await res.text()).not.toMatch(/synthetic-provider-path|HubSpot CRM/);
            }
            const head = await request(endpoint('hubspot', 'HEAD'), offline);
            expect(head.status).toBe(503);
            expect(head.headers.get('cache-control')).toBe('no-store');
            expect(await head.text()).toBe('');
            expect((await request(endpoint(), offline, false)).status).toBe(500);
            expect(log.mock.calls).toEqual([
                ['[agent-search] Hosted publication unavailable'],
                ['[agent-search] Hosted publication unavailable'],
                ['[agent-search] Hosted publication unavailable'],
                ['[agent-search] Local catalog unavailable']
            ]);
        } finally {
            log.mockRestore();
        }
    });
});
