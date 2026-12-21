import { eq } from 'drizzle-orm';
import type { Database } from '../../../db';
import { hashToken } from './auth-commands';
import {
	type PasswordResetTokenState,
	isPasswordResetTokenTerminal,
	passwordResetTokenTerminalMessage
} from '../domain/password-reset-token-state';
import { passwordResetTokens } from './schema';

export async function inspectPasswordResetToken(
	db: Database,
	rawToken: string,
	now: Date
): Promise<PasswordResetTokenState> {
	const trimmed = rawToken.trim();
	if (!trimmed) return 'missing';

	const tokenHash = hashToken(trimmed);
	const rows = await db
		.select({
			expiresAt: passwordResetTokens.expiresAt,
			consumedAt: passwordResetTokens.consumedAt
		})
		.from(passwordResetTokens)
		.where(eq(passwordResetTokens.tokenHash, tokenHash))
		.limit(1);

	const row = rows[0];
	if (!row) return 'missing';
	if (row.consumedAt) return 'used';
	if (row.expiresAt < now) return 'expired';
	return 'ready';
}

export { isPasswordResetTokenTerminal, passwordResetTokenTerminalMessage };
