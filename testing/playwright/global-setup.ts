import { resolveE2eBaseUrl, resolveE2ePort } from '../../src/lib/playwright-env';

export default async function globalSetup(): Promise<void> {
	const baseURL = resolveE2eBaseUrl(resolveE2ePort());
	const headers = { 'content-type': 'application/json' };
	const helpers = await fetch(new URL('/api/dev/otp-code', baseURL), {
		method: 'POST',
		headers,
		body: '{}',
		signal: AbortSignal.timeout(10_000)
	});

	if (helpers.status !== 422) {
		throw new Error(`Playwright requires dev helpers at ${baseURL} (received ${helpers.status}).`);
	}

	const search = await fetch(new URL('/api/discovery/search', baseURL), {
		signal: AbortSignal.timeout(10_000)
	});
	if (!search.ok) {
		throw new Error(`Playwright fixture check failed at ${baseURL} (received ${search.status}).`);
	}

	const body: { data?: unknown } = await search.json();
	if (!Array.isArray(body.data) || body.data.length === 0) {
		throw new Error(`Playwright found no discovery fixtures at ${baseURL}.`);
	}
}
