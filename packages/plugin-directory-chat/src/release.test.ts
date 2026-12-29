import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import { askHosted, fetchManifest, readManifest, readHostedReply, releaseSettings } from './release';
import { releaseDataset, hostedSummary, releaseText } from './discovery';

const service = 'https://service.example';
const origin = 'https://directory.example';
const pins = { service, origin };
const record = {
    slug: 'calendar',
    title: 'Calendar',
    description: 'Plan a week.',
    path: '/item/calendar',
    digest: 'e22b4d72eba5ab18be8c580a8f6b72cc54c7633b5cf592816c4769bdb5db77fd'
};
const manifest = { origin, work_si_release: '07fa2e34-a3a1-4f89-875e-4e8f22984309', sources: [record] };
const other = { ...manifest, work_si_release: 'b6f3a5a9-4269-40d3-bc42-715b2cfd115f' };
const claim = { source: record.slug, path: record.path, digest: record.digest };
const reply = { answer: 'Try Calendar.', work_si_release: manifest.work_si_release, claims: [claim], cursor: 'next' };

function manifestRequest(url: unknown) {
    const request = new URL(String(url));
    assert.equal(request.origin + request.pathname, service + '/api/work-si/manifest');
    assert.match(request.search, /^\?request_id=[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    const id = request.searchParams.get('request_id');
    assert(id);
    return id;
}

describe('public release boundaries', () => {
    it('refuses complete earlier responses before asking or showing an answer, then recovers', async () => {
        const original = globalThis.fetch;
        const reads = new Set<string>();
        let captured: unknown;
        let questions = 0;
        let cleared = 0;
        let replayAt = 0;
        const clear = () => {
            cleared++;
        };
        try {
            globalThis.fetch = (url, init) => {
                if (init?.body) {
                    assert.equal(url, service + '/api/work-si/ask');
                    assert.deepEqual(JSON.parse(String(init.body)), { question: 'Hours?', locale: 'en' });
                    questions++;
                    return Promise.resolve(Response.json(reply));
                }
                const requestId = manifestRequest(url);
                assert(!reads.has(requestId));
                reads.add(requestId);
                const publication = { ...manifest, request_id: requestId };
                captured ??= publication;
                return Promise.resolve(Response.json(reads.size === replayAt ? captured : publication));
            };
            const ask = () => askHosted(pins, 'Hours?', 'en', undefined, clear);
            assert.deepEqual(await fetchManifest(pins), manifest);
            replayAt = 2;
            await assert.rejects(ask(), /manifest request/);
            assert.equal(questions, 0);
            assert.equal(cleared, 1);
            replayAt = 4;
            await assert.rejects(ask(), /manifest request/);
            assert.equal(questions, 1);
            assert.equal(cleared, 2);
            assert.equal((await ask()).answer, reply.answer);
            assert.equal(questions, 2);
            assert.equal(reads.size, 6);
        } finally {
            globalThis.fetch = original;
        }
    });

    it('requires an exact response ID even when all row digests match', async () => {
        const original = globalThis.fetch;
        try {
            for (const requestId of [undefined, null, '', true, ['invalid']]) {
                globalThis.fetch = () => Promise.resolve(Response.json({ ...manifest, request_id: requestId }));
                await assert.rejects(fetchManifest(pins), /manifest request/);
            }
        } finally {
            globalThis.fetch = original;
        }
    });

    it('refuses the whole release when a later row has a mismatched public digest', async () => {
        const original = globalThis.fetch;
        const second = {
            slug: 'next',
            title: 'Calendar',
            description: 'Plan 🌍 now.',
            path: '/item/next',
            digest: 'de6a435f87fa81082748cb8b20d37d43e440ba380a8bc426632740d9dae20325'
        };
        try {
            const serve = (row: typeof second) => {
                globalThis.fetch = (url) =>
                    Promise.resolve(
                        Response.json({ ...manifest, sources: [record, row], request_id: manifestRequest(url) })
                    );
            };
            serve(second);
            assert.deepEqual((await fetchManifest(pins)).sources, [record, second]);
            for (const change of [{ title: 'Old' }, { description: 'Old' }, { slug: 'old', path: '/item/old' }]) {
                serve({ ...second, ...change });
                await assert.rejects(fetchManifest(pins), /digest/);
            }
        } finally {
            globalThis.fetch = original;
        }
    });

    it('keeps bounded public description spans across JSON round trips and accepts older claims', () => {
        const source = { ...record, description: 'Plan 🌍 now.' };
        const published = { ...manifest, sources: [source] };
        const span = { field: 'description', start: 5, end: 7 };
        const quoted = { ...reply, claims: [{ ...claim, span: { ...span, metadata: 'ignored' } }] };
        const result = readHostedReply(quoted, published);
        assert.deepEqual(result.claims, [{ ...claim, span }]);
        assert.deepEqual(readHostedReply(JSON.parse(JSON.stringify(result)), published).claims, result.claims);
        assert.deepEqual(readHostedReply(reply, published).claims, [claim]);
        const entire = { field: 'description', start: 0, end: source.description.length };
        const whole = { ...reply, claims: [{ ...claim, span: entire }] };
        assert.deepEqual(readHostedReply(whole, published).claims, whole.claims);
    });

    it('rejects invalid offsets on any cited row, including a split UTF-16 pair', () => {
        const row = { ...record, slug: 'next', path: '/item/next', description: '🌍x', digest: 'e'.repeat(64) };
        const published = { ...manifest, sources: [record, row] };
        const cited = { source: row.slug, path: row.path, digest: row.digest };
        const valid = { field: 'description', start: 0, end: 2 };
        for (const span of [
            null,
            [],
            {},
            { ...valid, field: 'title' },
            { ...valid, start: -1 },
            { ...valid, start: 1 },
            { ...valid, end: 1 },
            { ...valid, start: 2 },
            { ...valid, start: 3 },
            { ...valid, end: 4 },
            { ...valid, end: 2.5 },
            { ...valid, start: '0' }
        ]) {
            const invalid = { ...reply, claims: [claim, { ...cited, span }] };
            assert.throws(() => readHostedReply(invalid, published), /span/);
        }
        const selected = [{ ...cited, span: valid }, claim];
        assert.deepEqual(readHostedReply({ ...reply, claims: selected }, published).claims, selected);
    });

    it('requires independently pinned origins and rejects duplicates and unsafe paths', () => {
        assert.equal(releaseSettings(), undefined);
        assert.deepEqual(releaseSettings(service, origin), pins);
        for (const bad of [
            undefined,
            '/ask',
            'https://user@domain',
            service + '/',
            'http://example.org',
            service + '?x'
        ]) {
            assert.throws(() => releaseSettings(bad, origin));
        }
        for (const value of [
            { origin: service },
            { work_si_release: 'wrong' },
            { sources: [record, record] },
            { sources: [{ ...record, digest: 'x' }] },
            { sources: [{ ...record, path: '/items/calendar' }] },
            { sources: [{ ...record, slug: '..', path: '/item/..' }] }
        ])
            assert.throws(() => readManifest({ ...manifest, ...value }, origin));
    });

    it('rejects unknown claims and rebuilds previews from the cited public rows only', () => {
        const canvas = {
            type: 'list',
            title: 'untrusted',
            items: [{ path: record.path, title: 'forged' }, { path: '//outside.example' }]
        };
        const answer = readHostedReply({ ...reply, canvas }, manifest);
        assert.deepEqual(answer.sources, [{ slug: record.slug, title: record.title }]);
        assert.deepEqual(answer.canvas, {
            type: 'list',
            title: 'Directory matches',
            items: [{ title: record.title, description: record.description, path: record.path }]
        });
        assert.equal(
            readHostedReply({ ...reply, canvas: { type: 'page', path: '/item/foreign' } }, manifest).canvas,
            undefined
        );
        assert.equal(readHostedReply({ ...reply, claims: [], canvas }, manifest).canvas, undefined);
        assert.throws(() => readHostedReply(answer, other));
        for (const bad of [{ source: 'other' }, { digest: '0'.repeat(64) }, { path: '//outside.example' }]) {
            assert.throws(() => readHostedReply({ ...reply, claims: [{ ...claim, ...bad }] }, manifest));
        }
    });

    it('does not resume stale cursors or accept responses that raced a replacement', async () => {
        const old = globalThis.fetch;
        const bodies: unknown[] = [];
        const queue = [manifest, reply, manifest, manifest, reply, manifest, manifest, reply, other];
        globalThis.fetch = (url, init) => {
            assert.equal(init?.credentials, 'omit');
            assert.equal(init?.cache, 'no-store');
            assert.equal(init?.redirect, 'error');
            assert.equal(init?.referrerPolicy, 'no-referrer');
            if (init?.body) {
                assert.equal(url, service + '/api/work-si/ask');
                bodies.push(JSON.parse(String(init.body)));
                return Promise.resolve(Response.json(queue.shift()));
            }
            assert.equal(new Headers(init?.headers).get('Origin'), origin);
            return Promise.resolve(Response.json({ ...queue.shift(), request_id: manifestRequest(url) }));
        };
        try {
            let cleared = 0;
            const clear = () => {
                cleared++;
            };
            const first = await askHosted(pins, 'A', 'en', { ...other, cursor: 'stale' }, clear);
            assert.equal(cleared, 1);
            await askHosted(pins, 'B', 'en', first, clear);
            assert.deepEqual(bodies, [
                { question: 'A', locale: 'en' },
                { question: 'B', locale: 'en', cursor: 'next' }
            ]);
            await assert.rejects(askHosted(pins, 'C', 'en', first, clear), /changed/);
            assert.equal(cleared, 2);
        } finally {
            globalThis.fetch = old;
        }
    });

    it('exposes the same release through summaries and tool records, with no enrichment or cached fallback', async () => {
        const safe = readManifest({ ...manifest, sources: [{ ...record, privateNote: 'DO_NOT_PUBLISH' }] }, origin);
        const dataset = releaseDataset(safe);
        assert.equal(dataset.directory.work_si_release, manifest.work_si_release);
        assert.equal(await dataset.getItem('unlisted'), null);
        const detail = await dataset.getItem(record.slug);
        assert.equal(detail?.markdown, null);
        assert.equal(detail?.url, origin + '/item/calendar');
        assert.equal(detail?.digest, record.digest);
        const response = releaseText(safe, true);
        assert.equal(response.headers.get('Cache-Control'), 'no-store');
        assert.equal(response.headers.get('X-Work-SI-Release'), manifest.work_si_release);
        const body = await response.text();
        assert.ok(body.includes(origin + '/item/calendar') && body.includes(record.description));
        assert.ok(!JSON.stringify({ dataset, body }).includes('DO_NOT_PUBLISH'));
        const original = globalThis.fetch;
        globalThis.fetch = async () => new Response(null, { status: 404 });
        try {
            const unavailable = await hostedSummary(pins, false);
            assert.equal(unavailable.status, 503);
            assert.ok(!(await unavailable.text()).includes('Calendar'));
            const fallback = await hostedSummary(pins, true, true);
            assert.ok(!(await fallback.text()).includes('Calendar'));
        } finally {
            globalThis.fetch = original;
        }
    });
});
