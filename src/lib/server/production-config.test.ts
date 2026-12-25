import { describe, expect, it } from 'vitest';
import {
	assertProductionConfig,
	missingProductionConfig,
	productionConfigIssues,
	productionOriginIssue,
	productionSmtpDeliveryIssue,
	productionSmtpFromIssue
} from './production-config';
import { SMTP2GO_HOST } from './shared/smtp-settings';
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
		SMTP_HOST: SMTP2GO_HOST,
		SMTP_USER: 'smtp-user',
		SMTP_PASS: 'smtp-pass',
		SMTP_FROM: TRANSACTIONAL_EMAIL_FROM,
		GOOGLE_CLIENT_ID: '123456789.apps.googleusercontent.com',
		GOOGLE_CLIENT_SECRET: 'google-oauth-client-secret',
		APPLE_CLIENT_ID: 'com.peachfinder.web',
		APPLE_TEAM_ID: 'TEAMID1234',
		APPLE_KEY_ID: 'KEYID12345',
		APPLE_PRIVATE_KEY: '-----BEGIN PRIVATE KEY-----\ntest\n-----END PRIVATE KEY-----',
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
			'SMTP_HOST',
			'SMTP_USER',
			'SMTP_PASS',
			'SMTP_FROM',
			'GOOGLE_CLIENT_ID',
			'GOOGLE_CLIENT_SECRET',
			'APPLE_CLIENT_ID',
			'APPLE_TEAM_ID',
			'APPLE_KEY_ID',
			'APPLE_PRIVATE_KEY'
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

	it('rejects local MailHog SMTP hosts in production', () => {
		expect(
			productionSmtpDeliveryIssue({
				SMTP_HOST: '127.0.0.1',
				SMTP_USER: 'u',
				SMTP_PASS: 'p',
				SMTP_FROM: TRANSACTIONAL_EMAIL_FROM
			})
		).toMatch(/MailHog/);
		expect(
			productionSmtpDeliveryIssue({
				SMTP_HOST: SMTP2GO_HOST,
				SMTP_USER: 'smtp-user',
				SMTP_PASS: 'smtp-pass',
				SMTP_FROM: TRANSACTIONAL_EMAIL_FROM
			})
		).toBeNull();
	});

	it('requires the Paystack webhook signing secret whenever the API key is set', () => {
		expect(productionConfigIssues(fullProductionEnv())).toEqual([]);
		expect(productionConfigIssues(fullProductionEnv({ PAYSTACK_SECRET_KEY: 'sk_live_x' }))).toEqual(
			[expect.stringMatching(/PAYSTACK_WEBHOOK_SECRET/)]
		);
		expect(
			productionConfigIssues(
				fullProductionEnv({
					PAYSTACK_SECRET_KEY: 'sk_live_x',
					PAYSTACK_WEBHOOK_SECRET: 'sk_live_x'
				})
			)
		).toEqual([expect.stringMatching(/whsec_/)]);
		expect(
			productionConfigIssues(
				fullProductionEnv({
					PAYSTACK_SECRET_KEY: 'sk_live_x',
					PAYSTACK_WEBHOOK_SECRET: 'whsec_live_x'
				})
			)
		).toEqual([]);
	});
});
