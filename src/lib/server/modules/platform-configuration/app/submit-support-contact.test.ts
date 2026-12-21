import { describe, expect, it, vi, afterEach } from 'vitest';
import { setEmailSenderForTests, type EmailMessage } from '../../../shared/mailer';
import { submitSupportContact } from './submit-support-contact';

describe('submitSupportContact', () => {
	afterEach(() => {
		setEmailSenderForTests(null);
	});

	it('delivers to the support inbox with sender details in the body', async () => {
		const sent: EmailMessage[] = [];
		setEmailSenderForTests({
			async send(message) {
				sent.push(message);
			}
		});

		const result = await submitSupportContact({
			name: 'Sam Seeker',
			email: 'sam@example.com',
			message: 'I have a question about privacy and my account data.'
		});

		expect(result.ok).toBe(true);
		expect(sent).toHaveLength(1);
		expect(sent[0]?.to).toBe('support@peach-finder.com');
		expect(sent[0]?.subject).toContain('Sam Seeker');
		expect(sent[0]?.text).toContain('sam@example.com');
		expect(sent[0]?.text).toContain('privacy and my account');
	});

	it('returns validation issues for short messages', async () => {
		const result = await submitSupportContact({
			name: 'Sam',
			email: 'not-an-email',
			message: 'Hi'
		});
		expect(result.ok).toBe(false);
		if (result.ok) return;
		expect(result.error.kind).toBe('validation_failed');
		if (result.error.kind !== 'validation_failed') return;
		expect(result.error.issues.some((i) => i.path === 'email')).toBe(true);
		expect(result.error.issues.some((i) => i.path === 'message')).toBe(true);
	});

	it('silently accepts honeypot submissions without sending mail', async () => {
		const send = vi.fn(async () => {});
		setEmailSenderForTests({ send });

		const result = await submitSupportContact({
			name: 'Bot',
			email: 'bot@spam.example',
			message: 'Buy cheap watches now please ignore',
			honeypot: 'https://spam.example'
		});

		expect(result.ok).toBe(true);
		expect(send).not.toHaveBeenCalled();
	});
});
