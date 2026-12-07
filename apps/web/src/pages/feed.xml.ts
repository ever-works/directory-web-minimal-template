/**
 * RSS 2.0 feed at /feed.xml (`.specify/features/open-data-feeds.md`): the same entries as /rss.xml, under the address
 * feed readers try first. /rss.xml stays as it is. The two differ in the self link and in the base of the links:
 * this feed uses the site URL the pages use (SITE_URL, then app_url), /rss.xml uses app_url.
 */

import type { APIRoute } from 'astro';
import { getContent } from '../lib/content';
import { getSite } from '../lib/site';
import { buildFeedEntries, generateRss, resolveRssConfig } from '@ever-works/plugin-rss';

export const GET: APIRoute = async () => {
    const { items, config: siteConfig } = await getContent();
    // The pages' own site URL (SITE_URL, then app_url), so every link stays absolute when works.yml has no app_url.
    const { siteUrl } = await getSite();

    const rssConfig = resolveRssConfig({ siteUrl, rssFilename: 'feed.xml' }, siteConfig.company_name);

    const entries = buildFeedEntries(items, rssConfig);
    const xml = generateRss(entries, rssConfig);

    return new Response(xml, {
        headers: {
            'Content-Type': 'application/rss+xml; charset=utf-8',
            'Cache-Control': 'public, max-age=3600',
        },
    });
};
