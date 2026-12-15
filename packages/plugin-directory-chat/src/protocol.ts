/** A safe, plain-text card. An optional path opens a directory page. */
export interface ChatCard {
    title: string;
    description?: string;
    path?: string;
}

/** The two canvas actions supported by the browser. */
export type CanvasAction =
    | { type: 'page'; path: string; title?: string; description?: string }
    | { type: 'list'; title: string; items: ChatCard[] };

/** A public chat response, after validation. */
export interface ChatReply {
    sources?: { slug: string; title: string }[];
    work_si_release?: string;
    answer: string;
    cursor?: string;
    canvas?: CanvasAction;
}

function record(value: unknown): value is Record<string, unknown> {
    return !!value && typeof value === 'object' && !Array.isArray(value);
}

function text(value: unknown, limit: number): value is string {
    return typeof value === 'string' && value.trim().length > 0 && value.length <= limit;
}

/** Keep previews on public, read-only directory routes. No URL decoding or normalization. */
export function isDirectoryPath(value: unknown): value is string {
    return (
        text(value, 256) &&
        /^\/(?:(?:categories|tags|collections|comparisons)|(?:item|category|tag|collection|comparison|alternatives|pages)\/[a-zA-Z0-9_-]+)\/?$/.test(
            value
        )
    );
}

/** Discard unsupported actions while keeping any valid answer. */
export function readCanvas(value: unknown): CanvasAction | undefined {
    if (!record(value)) return;
    if (value['type'] === 'page' && isDirectoryPath(value['path'])) {
        return { type: 'page', path: value['path'] };
    }
    if (value['type'] !== 'list' || !text(value['title'], 200) || !Array.isArray(value['items'])) return;
    const items: ChatCard[] = [];
    for (const item of value['items'].slice(0, 20)) {
        if (!record(item) || !text(item['title'], 200)) continue;
        const card: ChatCard = { title: item['title'] };
        if (text(item['description'], 2000)) card.description = item['description'];
        if (isDirectoryPath(item['path'])) card.path = item['path'];
        items.push(card);
    }
    return items.length ? { type: 'list', title: value['title'], items } : undefined;
}

/** Validate both HTTP responses and any restored tab state before rendering. */
export function readReply(value: unknown): ChatReply {
    if (!record(value) || !text(value['answer'], 32000)) throw new Error('Invalid chat answer');
    const reply: ChatReply = { answer: value['answer'] };
    if (text(value['cursor'], 4096)) reply.cursor = value['cursor'];
    const canvas = readCanvas(value['canvas']);
    if (canvas) reply.canvas = canvas;
    return reply;
}

/** Submit an explicit visitor question to the configured public service. */
export async function askDirectory(
    endpoint: string,
    question: string,
    locale: string,
    cursor: string | undefined,
    signal: AbortSignal
): Promise<ChatReply> {
    const response = await fetch(endpoint, {
        method: 'POST',
        credentials: 'omit',
        redirect: 'error',
        referrerPolicy: 'no-referrer',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ question, locale, cursor }),
        signal
    });
    if (!response.ok) throw new Error('Chat request failed');
    return readReply(await response.json());
}
