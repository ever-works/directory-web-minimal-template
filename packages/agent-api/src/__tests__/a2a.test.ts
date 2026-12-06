import { describe, it, expect } from 'vitest';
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
const sendV03 = (parts: unknown[]) => ({
    jsonrpc: '2.0',
    id: 'r1',
    method: 'message/send',
    params: { message: { kind: 'message', messageId: 'm1', role: 'user', parts } }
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
        expect(found.parts[1].data.item.slug).toBe('hubspot');
        expect(found.parts[1].data.json).toBe(`${SITE}/data/items/hubspot.json`);
        const missing = (await rpc(sendV1([{ data: { slug: 'nope' } }]))).body.result.message;
        expect(missing.parts[1].data.error).toBe('not_found');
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
        expect((await rpc({ jsonrpc: '2.0', id: 1, method: 'SendMessage', params: {} })).body.error.code).toBe(-32602);
        expect((await rpc({ jsonrpc: '2.0', method: 'SendMessage', params: {} })).status).toBe(202);
        expect((await handleA2aRequest(new Request(`${SITE}/a2a`), { loadDataset })).status).toBe(405);
        const options = await handleA2aRequest(new Request(`${SITE}/a2a`, { method: 'OPTIONS' }), { loadDataset });
        expect(options.status).toBe(204);
        expect(options.headers.get('access-control-allow-headers')).toContain('A2A-Version');
    });
});
