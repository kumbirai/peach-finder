import { describe, expect, it } from 'vitest';
import { renewalPromptFor } from './renewal-prompt';

const expiresAt = '2026-12-16T12:00:00.000Z';
const leadMinutes = 15;

describe('renewalPromptFor', () => {
	it('shows the prompt for a persisted expiry warning before wall-clock enters the lead', () => {
		const now = new Date('2026-12-16T10:00:00.000Z');
		expect(renewalPromptFor({ state: 'expiry_warned', expiresAt }, now, leadMinutes)).toEqual({
			expiresAt
		});
	});

	it('hides the prompt once the window has ended', () => {
		const now = new Date('2026-12-16T12:00:00.000Z');
		expect(renewalPromptFor({ state: 'expiry_warned', expiresAt }, now, leadMinutes)).toBeNull();
	});

	it('shows an available window only inside the reminder lead', () => {
		const beforeLead = new Date('2026-12-16T11:00:00.000Z');
		const insideLead = new Date('2026-12-16T11:50:00.000Z');
		expect(renewalPromptFor({ state: 'available', expiresAt }, beforeLead, leadMinutes)).toBeNull();
		expect(renewalPromptFor({ state: 'available', expiresAt }, insideLead, leadMinutes)).toEqual({
			expiresAt
		});
	});

	it('never prompts when the provider is not available', () => {
		expect(
			renewalPromptFor(
				{ state: 'not_available', expiresAt },
				new Date('2026-12-16T11:50:00.000Z'),
				leadMinutes
			)
		).toBeNull();
	});
});
