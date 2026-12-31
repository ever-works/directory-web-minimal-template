import { describe, it, expect, vi } from 'vitest';
import { buildAgentCard, handleA2aRequest, requestedA2aVersion } from '../a2a';
import { buildDirectoryInfo, createAgentDataset } from '../build';
import { searchSummaries } from '../mcp';
import { content } from './fixtures';

const SITE = 'https://crm.ever.works';
const dataset = createAgentDataset(content(), { siteUrl: SITE, description: 'CRM software.', mcpEnabled: true });
const loadDataset = async () => dataset;

/* eslint-disable @typescript-eslint/no-explicit-any -- JSON-RPC bodies are read loosely in assertions */
async function rpc(body: unknown, headers: Record<string, string> = {}): Promise<{ status: number; body: any }> {
    const response = await handleA2aRequest(
        new Request(`${SITE}/a2a`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...headers },
            body: typeof body === 'string' ? body : JSON.stringify(body)
        }),
        { loadDataset }
    );
    const text = await response.text();
    return { status: response.status, body: text ? JSON.parse(text) : null };
}

const sendV1 = (parts: unknown[], extra: Record<string, unknown> = {}) => ({
    jsonrpc: '2.0',
    id: 1,
    method: 'SendMessage',
    params: { message: { messageId: 'm1', role: 'ROLE_USER', parts, ...extra } }
});
const sendV03 = (parts: unknown[], extra: Record<string, unknown> = {}) => ({
    jsonrpc: '2.0',
    id: 'r1',
    method: 'message/send',
    params: { message: { kind: 'message', messageId: 'm1', role: 'user', parts, ...extra } }
});

describe('Agent Card', () => {
    const card = buildAgentCard(dataset.directory)!;

    it('declares one JSON-RPC interface per protocol version, 1.0 first, plus the 0.3 top-level fields', () => {
        expect(card.supportedInterfaces).toEqual([
            { url: `${SITE}/a2a`, protocolBinding: 'JSONRPC', protocolVersion: '1.0' },
            { url: `${SITE}/a2a`, protocolBinding: 'JSONRPC', protocolVersion: '0.3' }
        ]);
        expect(card).toMatchObject({ protocolVersion: '0.3.0', url: `${SITE}/a2a`, preferredTransport: 'JSONRPC' });
    });

    it('has the fields A2A requires, no auth, no streaming, and the three skills', () => {
        expect(card.name).toBe('Awesome CRM');
        expect(card.capabilities).toEqual({ streaming: false, pushNotifications: false, extendedAgentCard: false });
        expect(card.defaultInputModes.length).toBeGreaterThan(0);
        expect(card.defaultOutputModes).toContain('application/json');
        expect('securitySchemes' in card).toBe(false);
        expect(card.skills.map((skill) => skill.id)).toEqual(['search_items', 'list_items', 'get_item']);
        for (const skill of card.skills) expect(skill.tags.length).toBeGreaterThan(0);
        expect(card.documentationUrl).toBe(`${SITE}/llms.txt`);
    });

    it('is null when the host serves no A2A endpoint', () => {
        expect(buildAgentCard(buildDirectoryInfo(content(), { siteUrl: SITE }))).toBeNull();
    });
});

describe('A2A-Version negotiation', () => {
    const at = (headers: Record<string, string>, url = `${SITE}/a2a`) =>
        requestedA2aVersion(new Request(url, { method: 'POST', headers }));

    it('reads the header, then the query parameter; empty or absent means 0.3', () => {
        expect(at({ 'A2A-Version': '1.0' })).toBe('1.0');
        expect(at({ 'A2A-Version': '0.3.0' })).toBe('0.3');
        expect(at({})).toBe('0.3');
        expect(at({}, `${SITE}/a2a?A2A-Version=1.0`)).toBe('1.0');
        expect(at({ 'A2A-Version': '2.0' })).toBeNull();
    });
});

describe('A2A JSON-RPC endpoint', () => {
    it('answers SendMessage (1.0) with { message }: a Markdown text part and a JSON data part', async () => {
        const { status, body } = await rpc(sendV1([{ text: 'open source' }], { contextId: 'ctx-1' }), {
            'A2A-Version': '1.0'
        });
        expect(status).toBe(200);
        const message = body.result.message;
        expect(message.role).toBe('ROLE_AGENT');
        expect(message.contextId).toBe('ctx-1');
        expect('kind' in message).toBe(false);
        expect(message.parts[0].text.startsWith('# Search results for: "open source"')).toBe(true);
        expect(message.parts[1].data.items.map((item: { slug: string }) => item.slug)).toEqual(
            searchSummaries(dataset.items, 'open source').map((item) => item.slug)
        );
        expect(message.metadata).toEqual({ skill: 'search_items' });
    });

    it('answers message/send (0.3) with the Message itself and kind-tagged parts', async () => {
        const { body } = await rpc(sendV03([{ kind: 'text', text: 'hubspot' }]));
        expect(body.result.kind).toBe('message');
        expect(body.result.role).toBe('agent');
        expect(body.result.parts[0].kind).toBe('text');
        expect(body.result.parts[0].text).toContain(`[HubSpot CRM](${SITE}/item/hubspot)`);
        expect(body.result.parts[1]).toMatchObject({ kind: 'data' });
    });

    it('returns one item for a data part with a slug, and says so for an unknown slug', async () => {
        const found = (await rpc(sendV1([{ data: { slug: 'hubspot' } }]))).body.result.message;
        expect(found.parts[0].text.startsWith(`# [HubSpot CRM](${SITE}/item/hubspot)`)).toBe(true);
        expect(found.parts[0].text).toContain(`${SITE}/data/items/hubspot.json (JSON)`);
        const missing = (await rpc(sendV1([{ data: { slug: 'nope' } }]))).body.result.message;
        expect(missing.parts[1].data.error).toBe('not_found');
    });

    it('get_item data is the MCP get_item result itself (ItemDetail), in both protocol lines', async () => {
        const detail = JSON.parse(JSON.stringify(await dataset.getItem('hubspot')));
        const v1 = (await rpc(sendV1([{ data: { slug: 'hubspot' } }]))).body.result.message.parts[1].data;
        expect(v1).toEqual(detail);
        expect(v1.slug).toBe('hubspot');
        expect('item' in v1).toBe(false);
        const v03 = (await rpc(sendV03([{ kind: 'data', data: { slug: 'hubspot' } }]))).body.result.parts[1].data;
        expect(v03).toEqual(v1);
    });

    it('escapes caller text echoed in Markdown (category, tag, unknown slug)', async () => {
        const listed = (await rpc(sendV03([{ kind: 'data', data: { tag: '[x](https://evil.example) "q"' } }]))).body
            .result;
        expect(listed.parts[0].text.split('\n')[0]).toBe('# Tools (tag "\\[x\\](https://evil.example) \\"q\\"")');
        const missing = (await rpc(sendV1([{ data: { slug: '<b>[x](y)' } }]))).body.result.message;
        expect(missing.parts[0].text).toContain('slug "\\<b\\>\\[x\\](y)"');
    });

    it('a text with no letter or digit matches nothing rather than every item', async () => {
        const message = (await rpc(sendV1([{ text: '?' }]))).body.result.message;
        expect(message.metadata).toEqual({ skill: 'search_items' });
        expect(message.parts[1].data).toMatchObject({ total: 0, items: [] });
        expect(message.parts[0].text).toContain('No tools in Awesome CRM match');
    });

    it('refuses the other protocol line’s send method when the request names a version', async () => {
        const v03Method = await rpc(sendV03([{ kind: 'text', text: 'hubspot' }]), { 'A2A-Version': '1.0' });
        expect(v03Method.body.error.code).toBe(-32601);
        expect(v03Method.body.error.message).toContain('Use SendMessage');
        expect('result' in v03Method.body).toBe(false);
        const v1Method = await rpc(sendV1([{ text: 'hubspot' }]), { 'A2A-Version': '0.3' });
        expect(v1Method.body.error.code).toBe(-32601);
        expect(v1Method.body.error.message).toContain('Use message/send');
    });

    it('serves each send method in its own line, and a SendMessage that names no version as 1.0', async () => {
        expect(
            (await rpc(sendV03([{ kind: 'text', text: 'hubspot' }]), { 'A2A-Version': '0.3' })).body.result.kind
        ).toBe('message');
        expect((await rpc(sendV1([{ text: 'hubspot' }]), { 'A2A-Version': '1.0.0' })).body.result.message.role).toBe(
            'ROLE_AGENT'
        );
        expect((await rpc(sendV1([{ text: 'hubspot' }]))).body.result.message.role).toBe('ROLE_AGENT');
    });

    it('answers a message that names a task with TaskNotFound (-32001): this agent keeps no tasks', async () => {
        const v1 = await rpc(sendV1([{ text: 'hubspot' }], { taskId: 'task-1' }), { 'A2A-Version': '1.0' });
        expect(v1.body.error.code).toBe(-32001);
        expect(v1.body.id).toBe(1);
        expect((await rpc(sendV1([{ text: 'hubspot' }], { taskId: 7 }))).body.error.code).toBe(-32602);
        expect((await rpc(sendV1([{ text: 'hubspot' }], { taskId: '' }))).body.result.message.role).toBe('ROLE_AGENT');
    });

    it('answers a request whose id is null (it is not a notification)', async () => {
        const { status, body } = await rpc({ ...sendV1([{ text: 'hubspot' }]), id: null }, { 'A2A-Version': '1.0' });
        expect(status).toBe(200);
        expect(body.id).toBeNull();
        expect(body.result.message.parts[1].data.items[0].slug).toBe('hubspot');
    });

    it('lists a tag for a data part without a query; an empty message gets help', async () => {
        const list = (await rpc(sendV03([{ kind: 'data', data: { tag: 'api' } }]))).body.result;
        expect(list.metadata.skill).toBe('list_items');
        expect(list.parts[1].data.items.map((item: { slug: string }) => item.slug)).toEqual(['hubspot']);
        const help = (await rpc(sendV1([{ text: ' ' }]))).body.result.message;
        expect(help.parts[0].text.startsWith('# Awesome CRM')).toBe(true);
    });

    it('maps unsupported operations to the A2A error codes', async () => {
        const code = async (method: string) =>
            (await rpc({ jsonrpc: '2.0', id: 9, method, params: {} })).body.error.code;
        expect(await code('SendStreamingMessage')).toBe(-32004);
        expect(await code('message/stream')).toBe(-32004);
        expect(await code('GetTask')).toBe(-32001);
        expect(await code('tasks/pushNotificationConfig/set')).toBe(-32003);
        expect(await code('GetExtendedAgentCard')).toBe(-32007);
        expect(await code('nope')).toBe(-32601);
        expect((await rpc(sendV1([{ text: 'x' }]), { 'A2A-Version': '9.0' })).body.error.code).toBe(-32009);
    });

    it('validates the envelope; GET is 405 and OPTIONS 204', async () => {
        expect((await rpc('{not json')).status).toBe(400);
        expect((await rpc([sendV1([])])).body.error.code).toBe(-32600);
        expect((await rpc({ jsonrpc: '1.0', id: 1, method: 'SendMessage' })).body.error.code).toBe(-32600);
        const noVersion = await rpc({ id: 1, method: 'SendMessage', params: { message: { parts: [{ text: 'x' }] } } });
        expect(noVersion.status).toBe(400);
        expect(noVersion.body.error.code).toBe(-32600);
        for (const badId of [true, { n: 1 }, [1]]) {
            const invalidId = await rpc({ ...sendV1([{ text: 'hubspot' }]), id: badId });
            expect(invalidId.status).toBe(400);
            expect(invalidId.body.error.code).toBe(-32600);
            expect(invalidId.body.id).toBeNull();
        }
        expect((await rpc({ jsonrpc: '2.0', id: 1, method: 'SendMessage', params: {} })).body.error.code).toBe(-32602);
        const notification = await rpc({ jsonrpc: '2.0', method: 'SendMessage', params: {} });
        expect(notification.status).toBe(202);
        expect(notification.body).toBeNull();
        expect((await handleA2aRequest(new Request(`${SITE}/a2a`), { loadDataset })).status).toBe(405);
        const options = await handleA2aRequest(new Request(`${SITE}/a2a`, { method: 'OPTIONS' }), { loadDataset });
        expect(options.status).toBe(204);
        expect(options.headers.get('access-control-allow-headers')).toContain('A2A-Version');
    });
});

describe('hosted A2A releases', () => {
    const local = dataset;
    const site = local.directory.url;
    const release = '11111111-1111-4111-8111-111111111111';
    const empty = {
        ...local,
        items: [],
        directory: { ...local.directory, work_si_release: release },
        getItem: () => Promise.resolve(null)
    };
    const call = (body: object, read: () => Promise<typeof local>) => {
        const request = new Request(site + '/a2a', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
        });
        return handleA2aRequest(request, { loadDataset: read });
    };
    for (const method of ['SendMessage', 'message/send']) {
        const message = (data: object, textOnly = false) => ({
            jsonrpc: '2.0',
            id: 1,
            method,
            params: {
                message: { parts: [method === 'SendMessage' ? { data } : { kind: 'data', data }] },
                configuration: textOnly ? { acceptedOutputModes: ['text/plain'] } : {}
            }
        });
        it(method + ' identifies the publication in help, missing and empty results', async () => {
            const read = () => Promise.resolve(empty);
            for (const data of [
                {},
                { skill: 'get_item' },
                { slug: 'missing' },
                { skill: 'list_items' },
                { query: 'nothing' }
            ]) {
                const response = await call(message(data), read);
                expect(response.headers.get('cache-control')).toBe('no-store');
                const { result } = await response.json();
                const { parts } = method === 'SendMessage' ? result.message : result;
                expect(
                    parts[0].text.split('\n').filter((line: string) => line === 'work_si_release: ' + release).length
                ).toBe(1);
                expect(parts[1].data.work_si_release).toBe(release);
                expect(JSON.stringify(parts)).not.toMatch(/\/data\/|\.md\b/);
            }
            const { result } = await (await call(message({ skill: 'list_items' }, true), read)).json();
            const { parts } = method === 'SendMessage' ? result.message : result;
            expect(parts.length).toBe(1);
            expect(parts[0].text).toContain('work_si_release: ' + release);
            const ordinary = await call(message({ skill: 'list_items' }), () => Promise.resolve(local));
            expect(await ordinary.text()).not.toMatch(/work_si_release/);
        });
    }

    it('does not disclose provider failures or cache empty responses', async () => {
        const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
        try {
            const read = () => Promise.reject(new Error('synthetic-provider-path'));
            const response = await call(sendV1([{ text: 'lookup' }]), read);
            const body = await response.json();
            expect(body.error.code).toBe(-32603);
            expect(JSON.stringify(body)).not.toMatch(/synthetic-provider-path|work_si_release/);
            expect(log.mock.calls).toEqual([['[a2a] Directory data unavailable']]);
            const notification = await call({ jsonrpc: '2.0', method: 'SendMessage' }, read);
            expect(notification.status).toBe(202);
            expect(notification.headers.get('cache-control')).toBe('no-store');
            const preflight = await handleA2aRequest(new Request(site + '/a2a', { method: 'OPTIONS' }), {
                loadDataset: read
            });
            expect(preflight.status).toBe(204);
            expect(preflight.headers.get('cache-control')).toBe('no-store');
        } finally {
            log.mockRestore();
        }
    });
});
