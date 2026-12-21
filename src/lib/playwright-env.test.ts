import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execSync } from 'node:child_process';
import { afterEach, describe, expect, it } from 'vitest';
import {
	buildDatabasePrepCommand,
	buildWebServerCommand,
	e2eWebServerEnv,
	isLiveUiE2eEnabled,
	liveUiE2eBlockedReason,
	loadDotEnv,
	resolveE2eBaseUrl,
	resolveE2ePort
} from './playwright-env';

describe('playwright-env', () => {
	const dirs: string[] = [];

	afterEach(() => {
		for (const dir of dirs.splice(0)) {
			rmSync(dir, { recursive: true, force: true });
		}
	});

	it('parses simple key=value lines from .env', () => {
		const dir = mkdtempSync(join(tmpdir(), 'pf-dotenv-'));
		dirs.push(dir);
		const envPath = join(dir, '.env');
		writeFileSync(
			envPath,
			['# comment', '', 'DATABASE_URL=postgres://app@localhost/db', 'FLAG=true'].join('\n')
		);

		expect(loadDotEnv(envPath)).toEqual({
			DATABASE_URL: 'postgres://app@localhost/db',
			FLAG: 'true'
		});
	});

	it('returns an empty object when .env is missing', () => {
		expect(loadDotEnv('/tmp/does-not-exist-peach-finder.env')).toEqual({});
	});

	it('defaults E2E port to 5173', () => {
		expect(resolveE2ePort(undefined)).toBe(5173);
		expect(resolveE2ePort('')).toBe(5173);
	});

	it('rejects invalid E2E_PORT values', () => {
		expect(() => resolveE2ePort('abc')).toThrow(/Invalid E2E_PORT/);
		expect(() => resolveE2ePort('0')).toThrow(/Invalid E2E_PORT/);
		expect(() => resolveE2ePort('70000')).toThrow(/Invalid E2E_PORT/);
	});

	it('keeps webServer port aligned with resolved E2E port', () => {
		const port = resolveE2ePort('5199');
		expect(buildWebServerCommand(port)).toBe(
			`ALLOW_DEV_HELPERS=1 npm run dev -- --host 127.0.0.1 --port ${port} --bypass-lock`
		);
		const prep = buildDatabasePrepCommand();
		expect(prep).toContain('npm run db:migrate');
		expect(prep).toContain('seed-reviews.ts');
		expect(prep).toContain('reconcile-search-projection.ts');
		expect(prep.split(/\s+/)).toContain('--env-file-if-exists=.env');
		expect(prep.split(/\s+/)).not.toContain('--env-file=.env');
		expect(resolveE2eBaseUrl(port)).toBe('http://127.0.0.1:5199');
	});

	it('honors E2E_BASE_URL when set', () => {
		expect(resolveE2eBaseUrl(5173, 'http://localhost:3000')).toBe('http://localhost:3000');
	});

	it('refuses Playwright when E2E_LIVE=0', () => {
		expect(isLiveUiE2eEnabled({ E2E_LIVE: '1' })).toBe(true);
		expect(isLiveUiE2eEnabled({})).toBe(true);
		expect(isLiveUiE2eEnabled({ E2E_LIVE: '0' })).toBe(false);
		expect(liveUiE2eBlockedReason({ E2E_LIVE: '0' })).toMatch(/live UI/i);
	});

	it('pins E2E_LIVE=1 and PUBLIC_APP_ORIGIN on the Playwright webServer env', () => {
		const env = e2eWebServerEnv('http://127.0.0.1:4177', { E2E_LIVE: '0' });
		expect(env.E2E_LIVE).toBe('1');
		expect(env.PUBLIC_APP_ORIGIN).toBe('http://127.0.0.1:4177');
	});

	it('pins PUBLIC_APP_ORIGIN to the Playwright base URL even when .env points at 5173', () => {
		const env = e2eWebServerEnv('http://127.0.0.1:4177', {
			PUBLIC_APP_ORIGIN: 'http://127.0.0.1:5173',
			DATABASE_URL: 'postgres://app@localhost/db'
		});
		expect(env.PUBLIC_APP_ORIGIN).toBe('http://127.0.0.1:4177');
		expect(env.ALLOW_DEV_HELPERS).toBe('1');
		expect(env.PAYSTACK_SECRET_KEY).toBe('');
		expect(env.DATABASE_URL).toBe('postgres://app@localhost/db');
		expect(env.SMTP_HOST).toBe('127.0.0.1');
		expect(env.SMTP_PORT).toBe('1025');
		expect(env.MAILHOG_URL).toBe('http://127.0.0.1:8025');
	});

	it('registers seekers through the sign-up form, not sign-in?/register POST shortcuts', () => {
		const session = readFileSync(
			join(process.cwd(), 'testing/playwright/seeker-session.ts'),
			'utf8'
		);
		expect(session).toContain("getByRole('button', { name: 'Create account' })");
		expect(session).not.toMatch(/post\(['`]\/sign-in\?\/register/);
	});

	it('forbids admin API login shortcuts outside contract-negative specs', () => {
		let matches: string;
		try {
			matches = execSync(
				`rg -n "post\\(['\\"]/admin/api/identity/login" ${join(
					process.cwd(),
					'testing/playwright'
				)} --glob '*.ts' --glob '!admin-console.e2e.ts'`,
				{ encoding: 'utf8' }
			);
		} catch (error) {
			const status = (error as { status?: number }).status;
			expect(status).toBe(1);
			return;
		}
		expect(matches.trim()).toBe('');
	});

	it('forbids availability POST shortcuts in Playwright e2e specs', () => {
		let matches: string;
		try {
			matches = execSync(
				`rg -n "post\\(['\\"]/api/availability/status" ${join(
					process.cwd(),
					'testing/playwright'
				)} --glob '*.e2e.ts'`,
				{ encoding: 'utf8' }
			);
		} catch (error) {
			const status = (error as { status?: number }).status;
			expect(status).toBe(1);
			return;
		}
		expect(matches.trim()).toBe('');
	});

	it('forbids messaging thread POST shortcuts in Playwright e2e specs', () => {
		let matches: string;
		try {
			matches = execSync(
				`rg -n "post\\(['\\"]/api/messaging/threads" ${join(
					process.cwd(),
					'testing/playwright'
				)} --glob '*.e2e.ts'`,
				{ encoding: 'utf8' }
			);
		} catch (error) {
			const status = (error as { status?: number }).status;
			expect(status).toBe(1);
			return;
		}
		expect(matches.trim()).toBe('');
	});

	it('forbids profile photo API upload shortcuts in Playwright e2e specs', () => {
		let matches: string;
		try {
			matches = execSync(
				`rg -n "post\\(['\\"]/api/media/uploads|post\\(['\\"]/api/provider/profile/photos" ${join(
					process.cwd(),
					'testing/playwright'
				)} --glob '*.e2e.ts'`,
				{ encoding: 'utf8' }
			);
		} catch (error) {
			const status = (error as { status?: number }).status;
			expect(status).toBe(1);
			return;
		}
		expect(matches.trim()).toBe('');
	});

	it('seeds providers through onboarding PhotoUploader, not bare media API', () => {
		const listing = readFileSync(
			join(process.cwd(), 'testing/playwright/seeding/modules/provider-listing.ts'),
			'utf8'
		);
		expect(listing).toContain('registerAndPublishProviderViaUi');
		const session = readFileSync(
			join(process.cwd(), 'testing/playwright/provider-session.ts'),
			'utf8'
		);
		expect(session).toContain('uploadProfilePhotosViaUi');
		expect(session).toContain('setInputFiles');
		expect(session).toContain('This photo is already in your gallery.');
	});

	it('keeps Playwright specs on live UI fixtures and forbids route stubs', () => {
		const e2e = readFileSync(join(process.cwd(), 'testing/playwright/e2e-fixtures.ts'), 'utf8');
		expect(e2e).toContain('attachLiveRouteGuard');
		const setup = readFileSync(join(process.cwd(), 'testing/playwright/global-setup.ts'), 'utf8');
		expect(setup).toContain('assertPostgresReady');
		expect(setup).not.toContain('/api/discovery/search');
		expect(setup).not.toContain('assertLiveAppHtml');
		const stack = readFileSync(
			join(process.cwd(), 'testing/playwright/live-stack-assert.ts'),
			'utf8'
		);
		expect(stack).toContain('assertLiveAppHtml');
		const guard = readFileSync(
			join(process.cwd(), 'testing/playwright/live-route-guard.ts'),
			'utf8'
		);
		expect(guard).toContain('route.fulfill');
		const routes = readFileSync(join(process.cwd(), 'testing/playwright/package.json'), 'utf8');
		expect(routes).toContain('--project=chromium');
	});

	it('keeps the Playwright live-listing helper bound to seed profile + search', () => {
		const source = readFileSync(
			join(process.cwd(), 'testing/playwright/live-backend-assert.ts'),
			'utf8'
		);
		expect(source).toContain('SEED_CORE_PRIMARY_PROFILE_ID');
		expect(source).toContain('/api/discovery/search');
	});

	it('loads a local .env only when the file exists so CI can inject the environment', () => {
		const pkg = JSON.parse(readFileSync(join(process.cwd(), 'package.json'), 'utf8')) as {
			scripts: Record<string, string>;
		};
		for (const name of ['dev', 'start', 'worker', 'db:migrate', 'db:seed'] as const) {
			const args = pkg.scripts[name]?.split(/\s+/) ?? [];
			expect(args).toContain('--env-file-if-exists=.env');
			expect(args).not.toContain('--env-file=.env');
		}
	});

	it('keeps Playwright seeding scripts on the chromium-seeding project', () => {
		const pkg = JSON.parse(
			readFileSync(join(process.cwd(), 'testing/playwright/package.json'), 'utf8')
		) as { scripts: Record<string, string> };
		expect(pkg.scripts.test).toContain('--project=chromium');
		expect(pkg.scripts['test:seeding']).toContain('--project=chromium-seeding');
		expect(pkg.scripts['test:seeding:verify']).toContain('seeding/live-ui-journeys.spec.ts');
	});

	it('keeps docker compose MailHog as the local SMTP2GO stand-in', () => {
		const compose = readFileSync(join(process.cwd(), 'docker-compose.yml'), 'utf8');
		expect(compose).toContain('mailhog/mailhog');
		expect(compose).toContain('mail.smtp2go.com');
		expect(compose).toContain("'1025:1025'");
		expect(compose).toContain("'8025:8025'");
	});

	it('bypasses seeker login rate limits when ALLOW_DEV_HELPERS is enabled', () => {
		const source = readFileSync(join(process.cwd(), 'src/routes/sign-in/+page.server.ts'), 'utf8');
		expect(source).toContain("process.env.ALLOW_DEV_HELPERS === '1'");
		expect(source).toMatch(/login:[\s\S]*ALLOW_DEV_HELPERS === '1'/);
	});

	it('bypasses verify-email rate limits when ALLOW_DEV_HELPERS is enabled', () => {
		const source = readFileSync(
			join(process.cwd(), 'src/routes/verify-email/+page.server.ts'),
			'utf8'
		);
		expect(source).toMatch(/confirm:[\s\S]*ALLOW_DEV_HELPERS === '1'/);
		expect(source).toMatch(/resend:[\s\S]*ALLOW_DEV_HELPERS === '1'/);
		expect(source).toContain("bucketSpec('verify_email')");
	});

	it('keeps the projection-repair e2e bound to the live reconcile helper', () => {
		const source = readFileSync(
			join(process.cwd(), 'testing/playwright/availability-projection-repair.e2e.ts'),
			'utf8'
		);
		expect(source).toContain('/api/dev/search-projection-reconcile');
		expect(source).toContain('corrupt_availability');
	});
});
