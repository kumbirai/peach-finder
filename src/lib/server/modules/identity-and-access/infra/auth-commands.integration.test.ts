import { afterEach, describe, expect, it } from 'vitest';
import { withTestDatabase } from '../../../db/test-harness';
import { setEmailSenderForTests, type EmailMessage } from '../../../shared/mailer';
import { seedPlatform, loadConfigCache } from '../../platform-configuration';
import { registerSeeker } from './auth-commands';

describe('registerSeeker', () => {
	const previousDevHelpers = process.env.ALLOW_DEV_HELPERS;

	afterEach(() => {
		setEmailSenderForTests(null);
		if (previousDevHelpers === undefined) delete process.env.ALLOW_DEV_HELPERS;
		else process.env.ALLOW_DEV_HELPERS = previousDevHelpers;
	});

	it('awaits verification email delivery when dev helpers are enabled', async () => {
		process.env.ALLOW_DEV_HELPERS = '1';
		const delivered: EmailMessage[] = [];
		setEmailSenderForTests({
			async send(message) {
				delivered.push(message);
			}
		});

		await withTestDatabase(async (db) => {
			await seedPlatform(db);
			await loadConfigCache(db);

			const email = `reg-smtp-${Date.now()}@example.com`;
			const result = await registerSeeker(
				db,
				{
					email,
					password: 'password123',
					displayName: 'SMTP Registrant',
					acceptedTerms: true
				},
				new Date(),
				'test-corr-smtp'
			);
			expect(result.ok).toBe(true);
			expect(delivered).toHaveLength(1);
			expect(delivered[0]?.to).toBe(email);
			expect(delivered[0]?.subject).toBe('Verify your Peach Finder email');
		});
	});

	it('does not return userId when email already exists (anti-enumeration)', async () => {
		await withTestDatabase(async (db) => {
			await seedPlatform(db);
			await loadConfigCache(db);

			const now = new Date();
			const email = `dup-${Date.now()}@example.com`;
			const first = await registerSeeker(
				db,
				{
					email,
					password: 'password123',
					displayName: 'First User',
					acceptedTerms: true
				},
				now,
				'test-corr-1'
			);
			expect(first.ok).toBe(true);
			if (!first.ok) return;
			expect(first.value.accountCreated).toBe(true);
			expect(first.value.userId).toBeTruthy();

			const second = await registerSeeker(
				db,
				{
					email,
					password: 'different-password',
					displayName: 'Attacker',
					acceptedTerms: true
				},
				now,
				'test-corr-2'
			);
			expect(second.ok).toBe(true);
			if (!second.ok) return;
			expect(second.value.accountCreated).toBe(false);
			expect(second.value.userId).toBeUndefined();
			expect(second.value.emailVerificationSent).toBe(true);
		});
	});
});
