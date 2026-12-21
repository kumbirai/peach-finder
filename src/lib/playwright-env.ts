import { existsSync, readFileSync } from 'node:fs';

const DEFAULT_E2E_PORT = 5173;

/** Live UI E2E is the only supported Playwright mode (`E2E_LIVE=0` is refused). */
export function isLiveUiE2eEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
	return env.E2E_LIVE !== '0';
}

export function liveUiE2eBlockedReason(env: NodeJS.ProcessEnv = process.env): string | null {
	if (!isLiveUiE2eEnabled(env)) {
		return 'Playwright requires a live UI (do not set E2E_LIVE=0)';
	}
	return null;
}

/** Load `.env` so the Playwright webServer subprocess gets DATABASE_URL when CI env is unset. */
export function loadDotEnv(path = '.env'): Record<string, string> {
	if (!existsSync(path)) return {};
	const env: Record<string, string> = {};
	for (const line of readFileSync(path, 'utf8').split('\n')) {
		const trimmed = line.trim();
		if (!trimmed || trimmed.startsWith('#')) continue;
		const eq = trimmed.indexOf('=');
		if (eq === -1) continue;
		env[trimmed.slice(0, eq)] = trimmed.slice(eq + 1);
	}
	return env;
}

export function resolveE2ePort(raw = process.env.E2E_PORT): number {
	if (raw === undefined || raw === '') return DEFAULT_E2E_PORT;
	const port = Number(raw);
	if (!Number.isInteger(port) || port < 1 || port > 65535) {
		throw new Error(`Invalid E2E_PORT "${raw}": must be an integer between 1 and 65535`);
	}
	return port;
}

export function resolveE2eBaseUrl(port: number, raw = process.env.E2E_BASE_URL): string {
	return raw ?? `http://127.0.0.1:${port}`;
}

export function buildDatabasePrepCommand(): string {
	// CI injects DATABASE_URL and friends into the environment and does not commit .env.
	// --env-file fails closed when the file is absent; --env-file-if-exists keeps that path working.
	const node = 'node --env-file-if-exists=.env --import tsx';
	return `npm run db:migrate && SEED_PACK=seed-core npm run db:seed && ${node} scripts/seed-blocking.ts && ${node} scripts/seed-verification.ts && ${node} scripts/seed-reports.ts && ${node} scripts/seed-reviews.ts && ${node} scripts/reconcile-search-projection.ts`;
}

export function buildWebServerCommand(port: number): string {
	return `ALLOW_DEV_HELPERS=1 npm run dev -- --host 127.0.0.1 --port ${port} --bypass-lock`;
}

export function definedEnv(source: Record<string, string | undefined>): Record<string, string> {
	return Object.fromEntries(
		Object.entries(source).filter((entry): entry is [string, string] => entry[1] !== undefined)
	);
}

/** Pin the Playwright webServer to the same origin as `baseURL` so gated links never leak to a foreign :5173 app. */
export function e2eWebServerEnv(
	baseURL: string,
	source: Record<string, string | undefined>
): Record<string, string> {
	return definedEnv({
		...source,
		E2E_LIVE: '1',
		PUBLIC_APP_ORIGIN: baseURL,
		ALLOW_DEV_HELPERS: '1',
		PAYSTACK_SECRET_KEY: '',
		SMTP_HOST: source.SMTP_HOST ?? '127.0.0.1',
		SMTP_PORT: source.SMTP_PORT ?? '1025',
		SMTP_FROM: source.SMTP_FROM ?? 'Peach Finder <noreply@peachfinder.local>',
		MAILHOG_URL: source.MAILHOG_URL ?? 'http://127.0.0.1:8025'
	});
}
