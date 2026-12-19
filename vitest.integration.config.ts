import { sveltekit } from '@sveltejs/kit/vite';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';
import { peachFinderKitOptions } from './sveltekit.options';

const loaded = loadEnv('test', process.cwd(), '');

export default defineConfig({
	plugins: [sveltekit(peachFinderKitOptions())],
	test: {
		expect: { requireAssertions: true },
		environment: 'node',
		setupFiles: ['src/lib/server/db/integration-test-setup.ts'],
		include: ['src/**/*.integration.test.ts'],
		testTimeout: 180_000,
		hookTimeout: 180_000,
		fileParallelism: false,
		env: {
			...loaded,
			ALLOW_DEV_HELPERS: '1',
			SMTP_HOST: loaded.SMTP_HOST || '127.0.0.1',
			SMTP_PORT: loaded.SMTP_PORT || '1025',
			SMTP_FROM: loaded.SMTP_FROM || 'Peach Finder <noreply@peachfinder.local>'
		}
	}
});
