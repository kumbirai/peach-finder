import { test } from './e2e-fixtures';
import { resolveE2eBaseUrl, resolveE2ePort } from '../../src/lib/playwright-env';
import { assertLiveStackReady } from './live-stack-assert';

test('live stack serves seeded discovery data and the SvelteKit HTML shell', async () => {
	const baseURL = resolveE2eBaseUrl(resolveE2ePort());
	await assertLiveStackReady(baseURL);
});
