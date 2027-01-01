import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * The static response headers exist twice: `public/_headers` for Cloudflare and Netlify, and the `headers` block of
 * `vercel.json` for Vercel, which ignores `_headers`. Without the Vercel copy a site on Vercel serves `/data/*`, the
 * Agent Card and the other agent-facing files with no CORS header, so a browser agent on another site cannot read
 * them. This keeps the two copies the same rule for rule.
 */

const WEB = join(__dirname, '..');

interface HeaderRule {
    source: string;
    headers: { key: string; value: string }[];
}

/** A `_headers` path pattern as a Vercel `source`: the `*` splat becomes `(.*)`; everything else is literal. */
function toVercelSource(pattern: string): string {
    return pattern.replace(/\*/g, '(.*)');
}

/** The rules of a `_headers` file, in file order: an unindented path line, then its indented `Name: value` lines. */
function parseHeadersFile(text: string): HeaderRule[] {
    const rules: HeaderRule[] = [];
    for (const line of text.split(/\r?\n/)) {
        if (!line.trim() || line.trimStart().startsWith('#')) continue;
        if (!/^\s/.test(line)) {
            rules.push({ source: toVercelSource(line.trim()), headers: [] });
            continue;
        }
        const colon = line.indexOf(':');
        const rule = rules.at(-1);
        if (!rule || colon < 0) throw new Error(`Unexpected _headers line: ${line}`);
        rule.headers.push({ key: line.slice(0, colon).trim(), value: line.slice(colon + 1).trim() });
    }
    return rules;
}

describe('vercel.json headers', () => {
    const fromHeadersFile = parseHeadersFile(readFileSync(join(WEB, 'public', '_headers'), 'utf8'));
    const vercel = JSON.parse(readFileSync(join(WEB, 'vercel.json'), 'utf8')) as { headers?: HeaderRule[] };

    it('reads the rules of public/_headers', () => {
        expect(fromHeadersFile.length).toBeGreaterThan(0);
        expect(fromHeadersFile.find((rule) => rule.source === '/data/(.*)')?.headers).toContainEqual({
            key: 'Access-Control-Allow-Origin',
            value: '*'
        });
    });

    it.each(['agent-card', 'agent'])('never overrides the %s release check with a shared cache', (alias) => {
        const path = '/.well-known/' + alias + '.json';
        expect(fromHeadersFile.find((rule) => rule.source === path)?.headers).toContainEqual({
            key: 'Cache-Control',
            value: 'no-store'
        });
    });

    it('mirrors public/_headers rule for rule, so Vercel deploys send the same CORS and cache headers', () => {
        expect(vercel.headers).toEqual(fromHeadersFile);
    });
});
