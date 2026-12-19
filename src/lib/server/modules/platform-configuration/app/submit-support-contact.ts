import { z } from 'zod';
import { SUPPORT_EMAIL } from '../../../../seo/site';
import { sendTransactionalEmail } from '../../../shared/mailer';
import { Err, Ok, type Result, type UseCaseError } from '../../../shared/result';

const SupportContactSchema = z.object({
	name: z
		.string()
		.trim()
		.min(1, 'Enter your name.')
		.max(80, 'Name must be at most 80 characters.'),
	email: z.string().trim().email('Enter a valid email address.'),
	message: z
		.string()
		.trim()
		.min(20, 'Tell us a bit more (at least 20 characters).')
		.max(2000, 'Message must be at most 2000 characters.')
});

export type SubmitSupportContactInput = {
	name: string;
	email: string;
	message: string;
	/** Hidden field — bots that fill it are ignored without error. */
	honeypot?: string;
};

export async function submitSupportContact(
	input: SubmitSupportContactInput
): Promise<Result<{ sent: true }, UseCaseError>> {
	if (input.honeypot?.trim()) {
		return Ok({ sent: true });
	}

	const parsed = SupportContactSchema.safeParse({
		name: input.name,
		email: input.email,
		message: input.message
	});
	if (!parsed.success) {
		return Err({
			kind: 'validation_failed',
			issues: parsed.error.issues.map((issue) => ({
				path: String(issue.path[0] ?? 'form'),
				message: issue.message
			}))
		});
	}

	const { name, email, message } = parsed.data;
	const text = [
		'Support contact form',
		'',
		`From: ${name}`,
		`Reply-To: ${email}`,
		'',
		message
	].join('\n');

	try {
		await sendTransactionalEmail({
			to: SUPPORT_EMAIL,
			subject: `Peach Finder contact — ${name}`,
			text
		});
	} catch {
		return Err({ kind: 'conflict', reason: 'support_email_delivery_failed' });
	}

	return Ok({ sent: true });
}