import { test, expect } from '@playwright/test';

test('hosted releases bind local citations and retire old cursors', async ({ page }, testInfo) => {
    test.skip(process.env['E2E_HOSTED_CHAT_FIXTURE'] !== 'true', 'Requires the hosted visitor fixture.');
    const first = '07fa2e34-a3a1-4f89-875e-4e8f22984309';
    let release = first;
    let revoked = false;
    const source = {
        slug: 'radix-ui',
        title: 'Radix UI',
        path: '/item/radix-ui',
        digest: 'f2e876ebf5b1186baa5fce199a68c8e9171bb4440935613f26d97c9e6ac6ff09',
        description: 'Accessible, unstyled components for React.'
    };
    const requests: unknown[] = [];
    await page.route(/^https:\/\//, (route) => route.abort());
    await page.route('https://fixture.example/api/work-si/**', async (route) => {
        const request = route.request();
        const headers = {
            'access-control-allow-origin': new URL(page.url()).origin,
            'access-control-allow-methods': 'GET, POST, OPTIONS',
            'access-control-allow-headers': 'content-type',
            'cache-control': 'no-store'
        };
        if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
        const sent = await request.allHeaders();
        for (const header of ['cookie', 'authorization', 'referer']) expect(sent[header]).toBeUndefined();
        const url = new URL(request.url());
        if (url.pathname === '/api/work-si/manifest') {
            const requestId = url.searchParams.get('request_id');
            expect(requestId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
            if (revoked) return route.fulfill({ status: 404, headers });
            return route.fulfill({
                headers,
                json: {
                    request_id: requestId,
                    origin: new URL(page.url()).origin,
                    work_si_release: release,
                    sources: [source]
                }
            });
        }
        requests.push(request.postDataJSON());
        return route.fulfill({
            headers,
            json: {
                answer:
                    release === first
                        ? 'Radix UI provides accessible components you can style yourself.'
                        : 'The directory has been updated.',
                work_si_release: release,
                cursor: 'resume',
                claims: [{ source: source.slug, path: source.path, digest: source.digest }],
                canvas: {
                    type: 'list',
                    title: 'Injected label',
                    items: [{ path: source.path }, { path: '//outside.example' }]
                }
            }
        });
    });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/chat/canvas', { waitUntil: 'domcontentloaded' });
    const composer = page.locator('[data-directory-chat][data-ready] textarea:visible');
    const ask = async (value: string) => {
        await composer.fill(value);
        await composer.press('Enter');
    };
    const citation = page.locator('[data-chat-log] ol a');
    await ask('Which library has accessible React controls?');
    await expect(citation).toHaveText('Radix UI');
    await expect(citation).toHaveAttribute('href', '/item/radix-ui');
    await expect(page.getByText('Injected label')).toHaveCount(0);
    await expect(page.getByText('Accessible, unstyled components for React.', { exact: true }).first()).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath('hosted.png') });
    await page.setViewportSize({ width: 390, height: 844 });

    await expect(citation).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await page.screenshot({ path: testInfo.outputPath('hosted-mobile.png') });
    await page.setViewportSize({ width: 1440, height: 900 });
    release = 'b6f3a5a9-4269-40d3-bc42-715b2cfd115f';
    // Reopening a result is a separate action. A retired item must disappear before another question.
    await page.getByRole('button', { name: 'Preview page' }).first().click();
    await expect(citation).toHaveCount(0);
    await expect(page.getByText('Radix UI provides accessible components you can style yourself.')).toHaveCount(0);
    await expect(page.locator('[data-canvas-content]')).not.toContainText(source.description);
    expect(requests).toHaveLength(1);
    await ask('What changed?');
    await expect(page.getByText('The directory has been updated.')).toBeVisible();
    await expect(page.getByText('Radix UI provides accessible components you can style yourself.')).toHaveCount(0);
    expect(requests).toEqual([
        { question: 'Which library has accessible React controls?', locale: 'en' },
        { question: 'What changed?', locale: 'en' }
    ]);
    revoked = true;
    await page.locator('[data-chat-log] > a').click();
    await expect(citation).toHaveCount(0);
    await expect(page.getByText('The directory has been updated.')).toHaveCount(0);
    await expect(page.locator('[data-canvas-content]')).not.toContainText(source.description);
    await ask('One more thing');
    await expect(citation).toHaveCount(0);
    await expect(page.getByText('The directory has been updated.')).toHaveCount(0);
    expect(requests).toHaveLength(2);
    await page.reload();
    await expect(page.locator('[data-directory-chat][data-ready]')).toBeVisible();
    await expect(citation).toHaveCount(0);

    // CHAT_POSITION=sidebar-left and floating placements also have a compact conversation on the home page.
    const position = process.env['CHAT_POSITION'] ?? 'sidebar-left';
    if (position === 'canvas' || position === 'page') return;
    revoked = false;
    release = first;
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const launcher = page.locator('[data-open-chat]');
    const close = page.locator('[data-chat-close]');
    await launcher.click();
    await ask('Compare libraries');
    await expect(citation).toHaveText('Radix UI');
    await close.click();
    await launcher.click();
    await expect(citation).toBeVisible();

    // Finish a pending answer while the reopen check is held. Appending a turn must not skip that check.
    const manifestUrl = /^https:\/\/fixture\.example\/api\/work-si\/manifest\?request_id=[0-9a-f-]{36}$/;
    const askUrl = 'https://fixture.example/api/work-si/ask';
    await page.route(askUrl, async (route) => {
        if (route.request().method() === 'POST') await page.waitForRequest(manifestUrl);
        await route.fallback();
    });
    const sending = page.waitForRequest((request) => request.url() === askUrl && request.method() === 'POST');
    await ask('Compare those libraries again');
    await sending;
    await close.click();
    await page.route(
        manifestUrl,
        async (route) => {
            await expect(citation).toHaveCount(2);
            await expect(citation.first()).toBeHidden();
            revoked = true;
            await route.fallback();
        },
        { times: 1 }
    );
    await launcher.click();
    await expect(composer).toBeVisible();
    await expect(page.locator('[data-chat-status]')).toContainText('Chat history unavailable');
    await expect(citation).toHaveCount(0);
    await expect(page.getByText('Radix UI provides accessible components you can style yourself.')).toHaveCount(0);
    expect(requests).toHaveLength(4);
});
