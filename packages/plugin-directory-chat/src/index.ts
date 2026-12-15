import type { Plugin } from '@ever-works/plugins';

const positions = ['sidebar-left', 'sidebar-right', 'floating-left', 'floating-right', 'page', 'canvas'] as const;

/** Public settings after the site has explicitly opted in. */
export interface ChatSettings {
    endpoint: string;
    position: (typeof positions)[number];
    showCategories: boolean | undefined;
}

/** Accept public HTTPS endpoints and origin-relative paths. Never put secrets in these URLs. */
export function resolveChat(value: unknown): ChatSettings | null {
    if (!value || typeof value !== 'object') return null;
    const { enabled, endpoint, position = 'floating-right', showCategories } = value as Record<string, unknown>;
    if (enabled !== true || typeof endpoint !== 'string' || /[\\\s?#]/.test(endpoint)) return null;
    if (!/^\/(?!\/).+/.test(endpoint) && !/^https:\/\/[^/]/i.test(endpoint)) return null;
    try {
        const url = new URL(endpoint, 'https://directory.invalid');
        if (url.username || url.password) return null;
    } catch {
        return null;
    }
    const placement = positions.find((candidate) => candidate === position);
    return placement ? {
        endpoint,
        position: placement,
        showCategories: typeof showCategories === 'boolean' ? showCategories : undefined
    } : null;
}

// A YAML field cannot impersonate the plugin when it is removed from the registry.
const settings = Symbol('directory-chat');

/** Read the plugin output for this content load. */
export function chatFor(config: object): ChatSettings | null {
    return (config as { [settings]?: ChatSettings | null })[settings] ?? null;
}

/** Resolve the opt-in on each load, including an ISR refresh. */
export function directoryChatPlugin(): Plugin {
    return {
        id: 'directory-chat',
        name: 'Directory Chat',
        version: '0.1.0',
        description: 'Offers a public directory assistant on configured sites.',
        hooks: {
            async onDataLoaded(data) {
                const config = { ...data.config, [settings]: resolveChat(data.config['aiChat']) };
                return { ...data, config };
            }
        }
    };
}
