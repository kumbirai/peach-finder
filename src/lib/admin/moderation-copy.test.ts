import { describe, expect, it } from 'vitest';
import {
	moderationAuditHref,
	moderationConfirmLine,
	moderationConsequence,
	moderationTargetNotFoundMessage,
	reportActionOptionLabel,
	siblingOpenReportsLabel
} from './moderation-copy';

describe('moderation copy', () => {
	it('names the person and the consequence before a suspend', () => {
		expect(
			moderationConfirmLine(
				'suspend',
				{ displayName: 'Amara T.', email: 'amara@example.com' },
				'Policy violation'
			)
		).toBe(
			"Suspend Amara T. (amara@example.com)? Their sessions end now and their profile is hidden. They'll see your reason: “Policy violation”."
		);
		expect(moderationConsequence('unpublish')).toMatch(/hidden from search/);
	});

	it('uses a singular report when one sibling remains', () => {
		expect(siblingOpenReportsLabel('dismiss', 1)).toBe(
			'Also dismiss the other 1 open report on this target'
		);
		expect(siblingOpenReportsLabel('mark', 93)).toBe(
			'Also mark the other 93 open reports on this target'
		);
	});

	it('labels a report action with the reported party', () => {
		expect(reportActionOptionLabel('suspend', 'Amara T.')).toBe(
			"Suspend Amara T.'s account (reported party)"
		);
		expect(reportActionOptionLabel('suspend', '  ')).toBe(
			"Suspend the reported party's account (reported party)"
		);
	});

	it('links each action to the audit target type its record is written under', () => {
		const id = '01900000-0000-7000-8000-000000000101';
		expect(moderationAuditHref('remove_photo', id)).toBe(
			`/admin/audit?targetType=photo&targetId=${id}`
		);
		expect(moderationAuditHref('remove_review', id)).toBe(
			`/admin/audit?targetType=review&targetId=${id}`
		);
		expect(moderationAuditHref('unpublish', id)).toContain('targetType=provider_profile');
		expect(moderationAuditHref('revoke_badge', id)).toContain('targetType=provider_profile');
		expect(moderationAuditHref('suspend', id)).toContain('targetType=user');
		expect(moderationAuditHref('reinstate', id)).toContain('targetType=user');
	});

	it('names the kind of record that was not found', () => {
		expect(moderationTargetNotFoundMessage('remove_review')).toBe('No review matches this ID.');
		expect(moderationTargetNotFoundMessage('suspend')).toBe('No account matches this ID.');
		expect(moderationTargetNotFoundMessage('unpublish')).toBe(
			'No provider profile matches this ID.'
		);
	});
});
