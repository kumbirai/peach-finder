import { execSync } from 'node:child_process';
import path from 'node:path';
import { liveUiE2eBlockedReason, loadDotEnv } from '../../src/lib/playwright-env';
import { productionTargetReason } from './seeding/production-guard';

function blockedReason(): string | null {
	return liveUiE2eBlockedReason() ?? productionTargetReason();
}

function assertPostgresReady(repoRoot: string): void {
	const env = loadDotEnv(path.join(repoRoot, '.env'));
	const host = env.PGHOST ?? '127.0.0.1';
	const port = env.PGPORT ?? '5432';
	const user = env.PGUSER ?? 'postgres';
	const database = env.PGDATABASE ?? 'peach_finder';
	const password = env.PGPASSWORD ?? 'secret';
	try {
		execSync(`pg_isready -h ${host} -p ${port} -U ${user} -d ${database}`, {
			env: { ...process.env, PGPASSWORD: password },
			stdio: 'pipe'
		});
	} catch {
		throw new Error(
			`Playwright requires live Postgres at ${host}:${port}/${database}. Run docker compose up -d from the repo root.`
		);
	}
}

async function assertMinioReady(): Promise<void> {
	const minioHealth = await fetch('http://127.0.0.1:9000/minio/health/live', {
		signal: AbortSignal.timeout(8_000)
	});
	if (!minioHealth.ok) {
		throw new Error(
			'Playwright requires MinIO at http://127.0.0.1:9000. Run docker compose up -d.'
		);
	}
}

/** Runs before webServer starts — infra only; HTTP checks live in `00-live-stack-smoke.e2e.ts`. */
export default async function globalSetup(): Promise<void> {
	const blocked = blockedReason();
	if (blocked) throw new Error(blocked);

	const repoRoot = path.resolve(__dirname, '../..');
	assertPostgresReady(repoRoot);
	await assertMinioReady();
}
