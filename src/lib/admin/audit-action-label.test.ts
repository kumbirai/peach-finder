import { describe, expect, it } from 'vitest';
import { auditActionLabel } from './audit-action-label';

describe('auditActionLabel', () => {
	it('names moderation actions in plain words', () => {
		expect(auditActionLabel('moderation.unpublish')).toBe('Unpublish profile');
	});

	it('falls back to a readable form of an unknown code', () => {
		expect(auditActionLabel('platform-configuration.config_change')).toBe('Change setting');
	});
});
