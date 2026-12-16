import { describe, expect, it } from 'vitest';
import {
	actionsForReportTarget,
	auditActionForModeration,
	MODERATION_ACTION_KINDS
} from './moderation-actions';

describe('moderation action domain', () => {
	it('lists every FR-ADM-05 action kind', () => {
		expect(MODERATION_ACTION_KINDS).toEqual([
			'remove_photo',
			'remove_review',
			'unpublish',
			'suspend',
			'reinstate',
			'revoke_badge'
		]);
	});

	it('offers only actions that apply to the reported target', () => {
		expect(actionsForReportTarget('profile')).toEqual(['unpublish', 'suspend', 'revoke_badge']);
		expect(actionsForReportTarget('photo')).toEqual(['remove_photo', 'suspend']);
		expect(actionsForReportTarget('review')).toEqual(['remove_review', 'suspend']);
		expect(actionsForReportTarget('thread')).toEqual(['suspend']);
		expect(actionsForReportTarget('profile')).not.toContain('reinstate');
	});

	it('maps revoke badge to identity.revoke audit action', () => {
		expect(auditActionForModeration('revoke_badge')).toBe('identity.revoke');
		expect(auditActionForModeration('suspend')).toBe('moderation.suspend');
	});
});
