/**
 * RSS 2.0 feed at /feed.xml (`.specify/features/open-data-feeds.md`): the same entries as /rss.xml, under the address
 * feed readers try first. /rss.xml stays as it is; only the feed's self link differs between the two files.
 */

import type { APIRoute } from 'astro';
import { getContent } from '../lib/content';
import { buildFeedEntries, generateRss, resolveRssConfig } from '@ever-works/plugin-rss';

export const GET: APIRoute = async () => {
    const { items, config: siteConfig } = await getContent();

    const rssConfig = resolveRssConfig(
        { siteUrl: siteConfig.app_url, rssFilename: 'feed.xml' },
        siteConfig.company_name
    );

    const entries = buildFeedEntries(items, rssConfig);
    const xml = generateRss(entries, rssConfig);

    return new Response(xml, {
        headers: {
            'Content-Type': 'application/rss+xml; charset=utf-8',
            'Cache-Control': 'public, max-age=3600',
        },
    });
};
