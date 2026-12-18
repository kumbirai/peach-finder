import { describe, expect, it } from 'vitest';
import {
	assertProductionConfig,
	missingProductionConfig,
	productionConfigIssues,
	productionOriginIssue,
	productionSmtpFromIssue
} from './production-config';
import { PRODUCTION_APP_ORIGIN, TRANSACTIONAL_EMAIL_FROM } from '$lib/seo/site';

function fullProductionEnv(
	overrides: Record<string, string | undefined> = {}
): Record<string, string | undefined> {
	return {
		NODE_ENV: 'production',
		DATABASE_URL: 'postgres://localhost/peach',
		PHONE_PEPPER: 'pepper',
		TOTP_ENCRYPTION_KEY: 'a'.repeat(44),
		PUBLIC_APP_ORIGIN: PRODUCTION_APP_ORIGIN,
		SMTP_FROM: TRANSACTIONAL_EMAIL_FROM,
		GOOGLE_CLIENT_ID: '123456789.apps.googleusercontent.com',
		GOOGLE_CLIENT_SECRET: 'google-oauth-client-secret',
		...overrides
	};
}

describe('production configuration', () => {
	it('does not require deployment secrets outside production', () => {
		expect(missingProductionConfig({ NODE_ENV: 'development' })).toEqual([]);
		expect(() => assertProductionConfig({ NODE_ENV: 'test' })).not.toThrow();
	});

	it('names every missing production secret before the process is ready', () => {
		const env = { NODE_ENV: 'production', DATABASE_URL: 'postgres://localhost/peach' };
		expect(missingProductionConfig(env)).toEqual([
			'PHONE_PEPPER',
			'TOTP_ENCRYPTION_KEY',
			'PUBLIC_APP_ORIGIN',
			'SMTP_FROM',
			'GOOGLE_CLIENT_ID',
			'GOOGLE_CLIENT_SECRET'
		]);
		expect(() => assertProductionConfig(env)).toThrow(/PHONE_PEPPER/);
	});

	it('accepts a production environment once the required settings are present', () => {
		expect(missingProductionConfig(fullProductionEnv())).toEqual([]);
		expect(() => assertProductionConfig(fullProductionEnv())).not.toThrow();
	});

	it('requires PUBLIC_APP_ORIGIN to be the registered https origin', () => {
		expect(productionOriginIssue('http://peach-finder.com')).toMatch(/https/);
		expect(productionOriginIssue('https://wrong.example')).toMatch(/peach-finder\.com/);
		expect(productionOriginIssue(PRODUCTION_APP_ORIGIN)).toBeNull();
		expect(productionOriginIssue('https://www.peach-finder.com')).toBeNull();
	});

	it('requires SMTP_FROM to use the registered domain', () => {
		expect(productionSmtpFromIssue('Peach Finder <noreply@peachfinder.com>')).toMatch(
			/peach-finder\.com/
		);
		expect(productionSmtpFromIssue(TRANSACTIONAL_EMAIL_FROM)).toBeNull();
		expect(productionSmtpFromIssue(`Peach Finder <support@peach-finder.com>`)).toBeNull();
	});

	it('lists origin and SMTP issues together with missing keys', () => {
		const issues = productionConfigIssues(
			fullProductionEnv({
				PUBLIC_APP_ORIGIN: 'http://127.0.0.1:5173',
				SMTP_FROM: 'Peach Finder <noreply@localhost>'
			})
		);
		expect(issues.some((line) => line.includes('PUBLIC_APP_ORIGIN'))).toBe(true);
		expect(issues.some((line) => line.includes('SMTP_FROM'))).toBe(true);
	});
});