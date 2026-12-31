import { test, expect } from '@playwright/test';

const position = process.env['CHAT_POSITION'] ?? 'sidebar-left';
const standalone = position === 'page' || position === 'canvas';
const endpoint = '**/api/directory-chat';

for (const [device, width, height] of [['desktop', 1440, 930], ['mobile', 390, 844]] as const) {
    test(`${position} on ${device}`, async ({ page }, testInfo) => {
        await page.setViewportSize({ width, height });
        const errors: string[] = [];
        page.on('pageerror', (error) => errors.push(error.message));
        await page.route(/^https:\/\//, (route) => route.abort());
        const snapshot = async (label: string) => {
            const path = testInfo.outputPath(`${position}-${device}-${label}.png`);
            await page.screenshot({ path });
            expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        };
        let calls = 0;
        await page.route(endpoint, async (route) => {
            const payload = route.request().postDataJSON();
            calls++;
            expect(route.request().method()).toBe('POST');
            if (calls === 1) return route.fulfill({ status: 503 });
            if (calls === 2) {
                expect(payload).toEqual({ question: 'Show libraries', locale: 'en' });
                return route.fulfill({ json: {
                    answer: 'Compare <script> and other options',
                    cursor: 'next',
                    canvas: { type: 'list', title: 'Two libraries', items: [
                        { title: 'Radix UI', path: '/item/radix-ui' },
                        { title: 'Headless UI', path: '//outside.invalid' }
                    ] }
                } });
            }
            expect(payload.cursor).toBe('next');
            return route.fulfill({ json: {
                answer: 'Here are the categories.',
                canvas: { type: 'page', path: '/categories' }
            } });
        });
        await page.goto('/');
        const search = page.locator('[data-open-search]').first();
        const dialog = page.locator('[data-component="search-dialog"]');
        const input = dialog.getByRole('combobox');
        await expect(search).toBeVisible();
        await expect(dialog).toHaveAttribute('data-ready', 'true');
        if (!standalone && position !== 'off') await expect(page.locator('[data-directory-chat]')).toHaveAttribute('data-ready', 'true');
        await snapshot('home');
        await search.click();
        await input.fill('radix');
        await expect(dialog.getByRole('option').first()).toContainText('Radix');
        await input.fill('>');
        await expect(dialog.getByText('Browse categories', { exact: true })).toBeVisible();
        await snapshot('commands');
        if (position === 'off') {
            await expect(dialog.getByText(/AI chat/)).toHaveCount(0);
            await expect(page.locator('[data-chat-trigger], [data-directory-chat]')).toHaveCount(0);
            for (const route of ['/chat', '/chat/canvas']) {
                expect((await page.goto(route))?.status()).toBe(404);
            }
            expect(calls).toBe(0);
            return;
        }
        await expect(dialog.getByText('Open AI chat with canvas')).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(dialog).not.toBeVisible();
        const launcher = page.locator('[data-open-chat]');
        if (standalone) {
            await page.locator('[data-chat-trigger]').click();
            await expect(page).toHaveURL(new RegExp(position === 'canvas' ? '/chat/canvas/?$' : '/chat/?$'));
        } else if (position.startsWith('floating') || device === 'mobile') {
            await expect(launcher).toBeVisible();
            const rect = (await launcher.boundingBox())!;
            expect(rect.x < width / 2).toBe(position.endsWith('left'));
            expect(rect.y).toBeGreaterThan(height / 2);
            await launcher.click();
            await expect(page.locator('.dw-chat-dialog')).toBeVisible();
            await page.keyboard.press('Escape');
            await expect(launcher).toBeFocused();
            await launcher.click();
        } else {
            const panel = page.locator('.dw-conversation');
            await expect(panel).toBeVisible();
            const rect = (await panel.boundingBox())!;
            expect(rect.x < width / 2).toBe(position.endsWith('left'));
            await expect(page.locator('.dw-sidebar')).toBeVisible({ visible: position === 'sidebar-left' });
            await page.locator('#listing').evaluate((listing) => listing.scrollIntoView());
            await snapshot('listing');
            await page.locator('[data-chat-close]').click();
            await expect(panel).toBeHidden();
            await page.keyboard.press('Control+k');
            await input.fill('>chat');
            await expect(dialog.getByRole('option').first()).toHaveText(/Open AI chat/);
            await input.press('Enter');
            await expect(panel).toBeVisible();
        }
        await expect(page.locator('[data-directory-chat]')).toHaveAttribute('data-ready', 'true');
        await snapshot('open');
        const field = page.getByRole('textbox', { name: 'Ask a question' });
        await page.locator('[data-chat-prompt]').first().click();
        await expect(field).not.toHaveValue('');
        expect(calls).toBe(0);
        await field.fill('Show libraries');
        await field.press('Enter');
        await expect(page.locator('[data-chat-status]')).toContainText('unavailable');
        await field.press('Enter');
        await expect(page.locator('[data-chat-log]')).toContainText('Compare <script>');
        await page.getByText('Two libraries', { exact: true }).first().click();
        await expect(page).toHaveURL(/\/chat\/canvas\/?(?:#preview-\d)?$/);
        await expect(page.locator('[data-directory-chat][data-position="canvas"]')).toHaveAttribute('data-ready', 'true');
        await expect(page.getByText('Headless UI', { exact: true })).toBeVisible();
        await expect(page.getByText('Preview page', { exact: true })).toHaveCount(1);
        await snapshot('list');
        await page.getByText('Preview page', { exact: true }).click();
        await expect(page.frameLocator('iframe').locator('#main-content')).toContainText('Radix UI');
        if (device === 'mobile') await page.locator('[data-show-chat]').click();
        await field.fill('Open categories');
        await field.press('Enter');
        await expect(page.locator('[data-chat-log]')).toContainText('Here are the categories.');
        if (device === 'mobile') await page.locator('[data-show-canvas]').click();
        await expect(page.frameLocator('iframe').locator('#main-content')).toContainText('Categories');
        await expect(page.locator('iframe')).toHaveAttribute('sandbox', 'allow-same-origin');
        await expect(search).toBeVisible();
        await snapshot('preview');
        if (device === 'mobile') await page.locator('[data-show-chat]').click();
        await page.locator('[data-chat-reset]').click();
        await expect(page.locator('[data-chat-log]')).toBeEmpty();
        await expect(page.locator('iframe')).toHaveCount(0);
        expect(errors).toEqual([]);
    });
}
