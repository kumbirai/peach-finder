export type PasswordResetTokenState = 'ready' | 'missing' | 'expired' | 'used';

export function passwordResetTokenTerminalMessage(state: PasswordResetTokenState): string {
	switch (state) {
		case 'missing':
			return 'This reset link is missing or invalid.';
		case 'expired':
		case 'used':
			return 'This reset link is invalid or has expired.';
		default:
			return 'This reset link is invalid or has expired.';
	}
}

export function isPasswordResetTokenTerminal(state: PasswordResetTokenState): boolean {
	return state !== 'ready';
}
