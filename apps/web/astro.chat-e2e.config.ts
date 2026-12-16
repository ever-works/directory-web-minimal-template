import { defineConfig } from 'astro/config';
import app from './astro.config';

// Parallel placement checks must not invalidate each other's Vite dependency cache.
const port = Number(process.env['CHAT_TEST_PORT']);

export default defineConfig({
    ...app,
    devToolbar: { enabled: false },
    cacheDir: `./.astro/chat-${port}`,
    vite: { ...app.vite, cacheDir: `./node_modules/.vite-chat-${port}` }
});
