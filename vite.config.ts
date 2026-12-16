import { sveltekit } from '@sveltejs/kit/vite';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';
import { peachFinderKitOptions } from './sveltekit.options';
import { wsUpgradePlugin } from './vite.ws-plugin';

export default defineConfig(({ mode }) => {
	const loaded = loadEnv(mode, process.cwd(), '');
	for (const [key, value] of Object.entries(loaded)) {
		process.env[key] ??= value;
	}

	return {
		plugins: [sveltekit(peachFinderKitOptions()), wsUpgradePlugin()],
		server: {
			watch: {
				// Photo bytes, test logs, and seeding output sit in the repo.
				ignored: (watchedPath: string) =>
					watchedPath.includes('/.media-local/') ||
					watchedPath.includes('/logs/') ||
					watchedPath.includes('/seeding/.out/')
			}
		},
		test: {
			expect: { requireAssertions: true },
			environment: 'node',
			include: ['src/**/*.test.ts', 'testing/playwright/seeding/**/*.test.ts'],
			exclude: ['src/**/*.integration.test.ts', 'src/**/*.svelte.{test,spec}.{js,ts}']
		}
	};
});
