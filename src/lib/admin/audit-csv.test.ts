import { describe, expect, it } from 'vitest';
import { auditEntriesToCsv } from './audit-csv';

describe('auditEntriesToCsv', () => {
	it('quotes reasons that contain commas', () => {
		const csv = auditEntriesToCsv([
			{
				occurredAt: '2026-12-16T13:20:00.000Z',
				actorDisplayName: 'Platform Admin',
				actorRole: 'admin',
				action: 'moderation.unpublish',
				targetType: 'provider_profile',
				targetId: '01900000-0000-7000-8000-000000000101',
				reason: 'Photos, not the provider'
			}
		]);
		expect(csv).toContain('"Photos, not the provider"');
		expect(csv.startsWith('Time,Actor,Role,Action,Target type,Target ID,Reason\n')).toBe(true);
	});

	const row = {
		occurredAt: '2026-12-16T13:20:00.000Z',
		actorDisplayName: 'Platform Admin',
		actorRole: 'admin',
		action: 'moderation.unpublish',
		targetType: 'provider_profile',
		targetId: '01900000-0000-7000-8000-000000000101',
		reason: null
	};

	it.each(['=HYPERLINK("http://x")', '+1+1', '-2+3', '@SUM(A1)', '\tcmd'])(
		'neutralises a formula-leading cell %j',
		(name) => {
			const csv = auditEntriesToCsv([{ ...row, actorDisplayName: name }]);
			const dataLine = csv.split('\n')[1]!;
			const actorCell = dataLine.split(',')[1]!;
			expect(actorCell.replace(/^"/, '').startsWith("'")).toBe(true);
		}
	);

	it('quotes a reason containing a carriage return', () => {
		const csv = auditEntriesToCsv([{ ...row, reason: 'line one\rline two' }]);
		expect(csv).toContain('"line one\rline two"');
	});

	it('leaves ordinary text untouched', () => {
		const csv = auditEntriesToCsv([{ ...row, reason: 'Spam listing' }]);
		expect(csv.split('\n')[1]!.endsWith(',Spam listing')).toBe(true);
	});

	it('emits only the header when there are no rows', () => {
		expect(auditEntriesToCsv([]).trim().split('\n')).toHaveLength(1);
	});
});
