import { REGISTERED_DOMAIN } from '$lib/seo/site';
import { parseSmtpSettings } from './shared/smtp-settings';

/** Settings that must exist before a production process reports readiness. */
export const PRODUCTION_REQUIRED_ENV = [
	'DATABASE_URL',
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
] as const;

export type ProductionEnvName = (typeof PRODUCTION_REQUIRED_ENV)[number];

function parseSmtpFromAddress(from: string): string {
	const bracketed = from.match(/<([^>]+)>/);
	return (bracketed?.[1] ?? from).trim().toLowerCase();
}

export function productionOriginIssue(origin: string | undefined): string | null {
	const raw = origin?.trim();
	if (!raw) return null;
	try {
		const url = new URL(raw);
		if (url.protocol !== 'https:') {
			return `PUBLIC_APP_ORIGIN must use https in production (expected https://${REGISTERED_DOMAIN})`;
		}
		const host = url.hostname.toLowerCase();
		const allowed = new Set([REGISTERED_DOMAIN, `www.${REGISTERED_DOMAIN}`]);
		if (!allowed.has(host)) {
			return `PUBLIC_APP_ORIGIN hostname must be ${REGISTERED_DOMAIN} or www.${REGISTERED_DOMAIN}`;
		}
		if (url.pathname !== '/' || url.search || url.hash) {
			return 'PUBLIC_APP_ORIGIN must be an origin only (no path, query, or fragment)';
		}
		return null;
	} catch {
		return 'PUBLIC_APP_ORIGIN is not a valid URL';
	}
}

export function productionSmtpFromIssue(from: string | undefined): string | null {
	const raw = from?.trim();
	if (!raw) return null;
	const email = parseSmtpFromAddress(raw);
	const suffix = `@${REGISTERED_DOMAIN}`;
	if (!email.endsWith(suffix) || email === suffix) {
		return `SMTP_FROM must use a valid @${REGISTERED_DOMAIN} address`;
	}
	return null;
}

const DEV_SMTP_HOSTS = new Set(['127.0.0.1', 'localhost', 'mailhog']);

export function productionSmtpDeliveryIssue(
	env: Record<string, string | undefined>
): string | null {
	const host = env.SMTP_HOST?.trim().toLowerCase();
	if (!host) return null;
	if (DEV_SMTP_HOSTS.has(host)) {
		return 'SMTP_HOST must be a production relay (not local MailHog) when NODE_ENV=production';
	}
	try {
		if (!parseSmtpSettings(env)) {
			return 'SMTP_HOST must be set in production';
		}
	} catch (error) {
		return error instanceof Error ? error.message : 'Invalid SMTP settings';
	}
	return null;
}

/**
 * Paystack webhooks are verified with the webhook signing secret (`whsec_…`), not the API key; a
 * live key without it would leave every payment webhook unverifiable.
 */
export function productionPaystackIssue(env: Record<string, string | undefined>): string | null {
	const apiKey = env.PAYSTACK_SECRET_KEY?.trim();
	const signingSecret = env.PAYSTACK_WEBHOOK_SECRET?.trim();
	if (!apiKey) return null;
	if (!signingSecret) {
		return 'PAYSTACK_WEBHOOK_SECRET (the whsec_ webhook signing secret from Paystack Developers > API configuration) must be set when PAYSTACK_SECRET_KEY is set';
	}
	if (!signingSecret.startsWith('whsec_')) {
		return 'PAYSTACK_WEBHOOK_SECRET must be the whsec_ webhook signing secret, not the API secret key';
	}
	return null;
}

export function productionConfigIssues(
	env: Record<string, string | undefined> = process.env
): string[] {
	if (env.NODE_ENV !== 'production') return [];
	const issues: string[] = [];
	for (const name of PRODUCTION_REQUIRED_ENV) {
		if (!env[name]?.trim()) {
			issues.push(`Missing required production setting: ${name}`);
		}
	}
	const originIssue = productionOriginIssue(env.PUBLIC_APP_ORIGIN);
	if (originIssue) issues.push(originIssue);
	const smtpFromIssue = productionSmtpFromIssue(env.SMTP_FROM);
	if (smtpFromIssue) issues.push(smtpFromIssue);
	const smtpDeliveryIssue = productionSmtpDeliveryIssue(env);
	if (smtpDeliveryIssue) issues.push(smtpDeliveryIssue);
	const paystackIssue = productionPaystackIssue(env);
	if (paystackIssue) issues.push(paystackIssue);
	return issues;
}

export function missingProductionConfig(
	env: Record<string, string | undefined> = process.env
): ProductionEnvName[] {
	if (env.NODE_ENV !== 'production') return [];
	return PRODUCTION_REQUIRED_ENV.filter((name) => !env[name]?.trim());
}

/** Fail closed before the server accepts traffic when production secrets are absent. */
export function assertProductionConfig(
	env: Record<string, string | undefined> = process.env
): void {
	const issues = productionConfigIssues(env);
	if (issues.length === 0) return;
	throw new Error(
		`${issues.join(' ')} Set them in the deployment environment before starting the server.`
	);
}
