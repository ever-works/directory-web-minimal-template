import { defineConfig } from '@playwright/test';
import { appendFileSync, cpSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const position = process.env['CHAT_POSITION'] ?? 'sidebar-left';
const positions = ['off', 'sidebar-left', 'sidebar-right', 'floating-left', 'floating-right', 'page', 'canvas'];
if (!positions.includes(position)) throw new Error('Unknown CHAT_POSITION');
const port = 4570 + positions.indexOf(position);
const baseURL = `http://127.0.0.1:${port}`;
const fixture = mkdtempSync(join(tmpdir(), 'directory-chat-'));
cpSync(resolve('../sample-basic/.content'), fixture, { recursive: true });
appendFileSync(join(fixture, '.works/works.yml'), `
aiChat:
  enabled: ${position !== 'off'}
  position: ${position}
  endpoint: /api/directory-chat
  showCategories: ${position === 'sidebar-left'}
`);

export default defineConfig({
    testDir: './chat',
    workers: 1,
    timeout: 90000,
    use: {
        baseURL,
        browserName: 'chromium',
        ...(process.env['CHAT_BROWSER'] ? { channel: process.env['CHAT_BROWSER'] } : {})
    },
    webServer: {
        command: `node ./node_modules/astro/bin/astro.mjs dev --config astro.chat-e2e.config.ts --host 127.0.0.1 --port ${port}`,
        cwd: resolve('../web'),
        env: { CONTENT_PATH: fixture, ENABLE_ISR: 'false', ASTRO_TELEMETRY_DISABLED: '1', CHAT_TEST_PORT: String(port) },
        url: baseURL,
        timeout: 300000
    }
});
