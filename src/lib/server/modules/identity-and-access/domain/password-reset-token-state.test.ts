import { describe, expect, it } from 'vitest';
import {
	isPasswordResetTokenTerminal,
	passwordResetTokenTerminalMessage
} from './password-reset-token-state';

describe('password-reset-token-state', () => {
	it('marks non-ready states as terminal', () => {
		expect(isPasswordResetTokenTerminal('ready')).toBe(false);
		expect(isPasswordResetTokenTerminal('used')).toBe(true);
	});

	it('uses a single recovery message for expired and used tokens', () => {
		expect(passwordResetTokenTerminalMessage('used')).toMatch(/invalid or has expired/i);
		expect(passwordResetTokenTerminalMessage('missing')).toMatch(/missing or invalid/i);
	});
});
