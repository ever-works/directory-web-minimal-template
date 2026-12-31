import { afterEach, describe, expect, it, vi } from 'vitest';
import { chatFor, directoryChatPlugin, resolveChat } from './index';
import { askDirectory, isDirectoryPath, readCanvas, readReply } from './protocol';

const enabled = { enabled: true, endpoint: '/api/questions' };

describe('directory chat settings', () => {
    it.each([undefined, null, {}, { ...enabled, enabled: 'true' }, { ...enabled, position: 'centre' }])(
        'fails closed for %j',
        (value) => expect(resolveChat(value)).toBeNull()
    );
    it.each(['', '/', '//host/api', 'http://host', '/\\host', 'https://a:b@host', 'https://', '/api?key=x', '/a#b'])(
        'rejects %s',
        (endpoint) => expect(resolveChat({ ...enabled, endpoint })).toBeNull()
    );
    it.each(['sidebar-left', 'sidebar-right', 'floating-left', 'floating-right', 'page', 'canvas'])(
        'allows %s',
        (position) => expect(resolveChat({ ...enabled, position, showCategories: true })).toEqual({
            position, endpoint: enabled.endpoint, showCategories: true
        })
    );
    it('defaults to the right launcher for a public HTTPS service', () => {
        expect(resolveChat({ enabled: true, endpoint: 'https://example.com/ask' })?.position).toBe('floating-right');
    });
    it('only enables chat after the plugin runs and keeps the opt-in local to the config', async () => {
        const config = { aiChat: enabled, company_name: 'Site', item_name: 'Tool', items_name: 'Tools', copyright_year: 2026 };
        expect(chatFor(config)).toBeNull();
        const hook = directoryChatPlugin().hooks?.onDataLoaded;
        const data = await hook?.(
            { config, items: [], categories: [], tags: [], collections: [], comparisons: [], pages: [], total: 0 },
            {} as Parameters<NonNullable<typeof hook>>[1]
        );
        expect(chatFor({ ...data?.config })?.endpoint).toBe('/api/questions');
        expect(chatFor(config)).toBeNull();
    });
});

describe('directory reply boundary', () => {
    it.each(['/categories', '/item/a-b', '/category/a_1/', '/collection/good', '/pages/about'])(
        'accepts a known public route %s', (path) => expect(isDirectoryPath(path)).toBe(true)
    );
    it.each(['/chat', '/chat/canvas', 'https://other.invalid', '//example.org', '/item/../admin', '/item/%2E%2E', '/item/evil%2F', '/item/x?go=evil', '/item/x#x', '/item/x\\y', '/api/token', 'javascript:alert(1)'])(
        'drops an unsafe preview %s without losing the answer', (path) => {
            expect(readReply({ answer: 'ok', canvas: { type: 'page', path } })).toEqual({ answer: 'ok' });
        }
    );
    it('drops arbitrary fields, unsafe links, empty cards and oversized replies', () => {
        expect(readCanvas({ type: 'list', title: 'Result', items: [{}, { title: 'A', path: '//x', html: '<b>' }] }))
            .toEqual({ type: 'list', title: 'Result', items: [{ title: 'A' }] });
        expect(() => readReply({ answer: ' '.repeat(5) })).toThrow();
        expect(() => readReply({ answer: 'a'.repeat(32001) })).toThrow();
        expect(readReply({ answer: '<img>', cursor: 9, claims: [1] })).toEqual({ answer: '<img>' });
    });
    afterEach(() => vi.unstubAllGlobals());
    it('sends only the public fields and refuses credentials and redirects', async () => {
        const response = { answer: 'ok', cursor: 'next', canvas: { type: 'page', path: '/categories' } };
        const fetcher = vi.fn().mockResolvedValue(Response.json(response));
        vi.stubGlobal('fetch', fetcher);
        const signal = new AbortController().signal;
        expect(await askDirectory('/api', 'hello', 'en', 'prior', signal)).toEqual(response);
        expect(fetcher).toHaveBeenCalledWith('/api', expect.objectContaining({
            method: 'POST', signal, credentials: 'omit', redirect: 'error',
            body: JSON.stringify({ question: 'hello', locale: 'en', cursor: 'prior' })
        }));
    });
    it('rejects unavailable services', async () => {
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 503 })));
        await expect(askDirectory('/api', 'hi', 'en', undefined, new AbortController().signal)).rejects.toThrow();
    });
});
