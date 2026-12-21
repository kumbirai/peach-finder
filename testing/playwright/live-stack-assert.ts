/** HTTP checks that need the Playwright webServer running (global setup runs before webServer on CI). */
export async function assertDevHelpersReady(baseURL: string): Promise<void> {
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
}

export async function assertDiscoveryFixtures(baseURL: string): Promise<void> {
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

export async function assertLiveAppHtml(baseURL: string): Promise<void> {
	const home = await fetch(new URL('/', baseURL), { signal: AbortSignal.timeout(15_000) });
	if (!home.ok) {
		throw new Error(`Playwright could not load the live UI at ${baseURL} (HTTP ${home.status}).`);
	}
	const html = await home.text();
	if (!html.includes('data-app-ready="true"') && !html.includes('Find a massage therapist')) {
		throw new Error(
			`Playwright base URL ${baseURL} did not return the SvelteKit app HTML. Use E2E_PORT to avoid a foreign Vite process on :5173.`
		);
	}
}

export async function assertLiveStackReady(baseURL: string): Promise<void> {
	await assertDevHelpersReady(baseURL);
	await assertDiscoveryFixtures(baseURL);
	await assertLiveAppHtml(baseURL);
}
