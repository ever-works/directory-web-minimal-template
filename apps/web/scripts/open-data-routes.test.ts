import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Wiring of the open data routes (`.specify/features/open-data-feeds.md`). The routes need Astro and the content
 * repository to run, so these checks read their source.
 */

const PAGES = join(__dirname, '..', 'src', 'pages');

function page(name: string): string {
    return readFileSync(join(PAGES, name), 'utf8');
}

describe('/feed.xml', () => {
    it('builds its links from the site URL the pages use, so they stay absolute without an app_url', () => {
        const feed = page('feed.xml.ts');
        expect(feed).toMatch(/const \{ siteUrl \} = await getSite\(\);/);
        expect(feed).toMatch(/resolveRssConfig\(\{ siteUrl, rssFilename: 'feed\.xml' \}/);
        expect(feed).not.toMatch(/siteUrl: siteConfig\.app_url/);
    });
});
