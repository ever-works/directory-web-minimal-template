import { defineConfig } from '@playwright/test';

// The test owns two loopback servers. It needs no browser, directory build or external service.
export default defineConfig({ testDir: './hosted', workers: 1 });
