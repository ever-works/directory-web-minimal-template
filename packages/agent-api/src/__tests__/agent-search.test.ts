import { describe, it, expect } from 'vitest';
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
