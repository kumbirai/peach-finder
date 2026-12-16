import adapter from '@sveltejs/adapter-node';
import type { Config } from '@sveltejs/kit/vite';

/** SvelteKit options shared by the app and the integration-test Vite config. */
export function peachFinderKitOptions(): Config {
	return {
		adapter: adapter(),
		compilerOptions: {
			runes: ({ filename }) =>
				filename.split(/[/\\]/).includes('node_modules') ? undefined : true
		},
		// Kit 3 no longer generates $lib. This alias keeps extension-less imports working.
		alias: {
			$lib: 'src/lib'
		},
		csp: {
			mode: 'hash',
			directives: {
				'default-src': ['self'],
				// Svelte SSR captures img load/error with onload/onerror="this.__e=event".
				// Hash-only CSP ignores event-handler hashes unless unsafe-hashes is set.
				'script-src': [
					'self',
					'unsafe-hashes',
					'sha256-7dQwUgLau1NFCCGjfn9FsYptB6ZtWxJin6VohGIu20I='
				],
				'style-src': ['self', 'unsafe-inline'],
				'img-src': ['self', 'data:', 'blob:'],
				'font-src': ['self'],
				'connect-src': ['self', 'ws:', 'wss:'],
				'frame-ancestors': ['none'],
				'base-uri': ['self'],
				'form-action': ['self']
			}
		},
		// Kit 3 polls for a new deployment every hour unless this is 0.
		version: {
			pollInterval: 0
		}
	};
}
