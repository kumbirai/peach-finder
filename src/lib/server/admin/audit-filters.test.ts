import { describe, expect, it } from 'vitest';
import { parseAuditFilters, recentAuditQuery, targetAuditReadOptions } from './audit-filters';

describe('parseAuditFilters', () => {
	it('uses a target lookup only when type and id are both valid', () => {
		const filters = parseAuditFilters(
			new URLSearchParams({
				targetType: 'provider_profile',
				targetId: '01900000-0000-7000-8000-000000000101',
				limit: '1'
			})
		);
		expect(filters.useTargetLookup).toBe(true);
		expect(filters.invalidTargetId).toBe(false);
		expect(filters.limit).toBe(1);
	});

	it('rejects a malformed target id and does not treat it as a lookup', () => {
		const filters = parseAuditFilters(new URLSearchParams({ targetType: 'user', targetId: 'bad' }));
		expect(filters.invalidTargetId).toBe(true);
		expect(filters.useTargetLookup).toBe(false);
	});

	it('reads a South African calendar day as UTC+2 bounds', () => {
		const filters = parseAuditFilters(
			new URLSearchParams({ from: '2026-12-16', to: '2026-12-16' })
		);
		expect(filters.fromDate?.toISOString()).toBe('2026-12-15T22:00:00.000Z');
		expect(filters.toDate?.toISOString()).toBe('2026-12-16T21:59:59.999Z');
		expect(filters.invalidFrom).toBe(false);
	});

	it('rejects an impossible calendar day instead of rolling it into the next month', () => {
		const filters = parseAuditFilters(
			new URLSearchParams({ from: '2026-02-31', to: '2026-02-30' })
		);
		expect(filters.invalidFrom).toBe(true);
		expect(filters.invalidTo).toBe(true);
		expect(filters.fromDate).toBeNull();
		expect(filters.toDate).toBeNull();
	});

	it('accepts the last day of a leap-year February', () => {
		const filters = parseAuditFilters(new URLSearchParams({ to: '2028-02-29' }));
		expect(filters.invalidTo).toBe(false);
		expect(filters.toDate?.toISOString()).toBe('2028-02-29T21:59:59.999Z');
	});

	it('uses the recent feed when a target lookup is narrowed by actor, action, or dates', () => {
		const filters = parseAuditFilters(
			new URLSearchParams({
				targetType: 'provider_profile',
				targetId: '01900000-0000-7000-8000-000000000101',
				action: 'moderation.unpublish',
				from: '2026-12-16'
			})
		);
		expect(filters.useTargetLookup).toBe(false);
		expect(recentAuditQuery(filters, { limit: 50, cursor: undefined })).toEqual({
			limit: 50,
			targetType: 'provider_profile',
			targetId: '01900000-0000-7000-8000-000000000101',
			action: 'moderation.unpublish',
			from: new Date('2026-12-15T22:00:00.000Z')
		});
	});

	it('filters the recent feed by a target id given without a target type', () => {
		const filters = parseAuditFilters(
			new URLSearchParams({ targetId: '01900000-0000-7000-8000-000000000101' })
		);
		expect(filters.useTargetLookup).toBe(false);
		expect(recentAuditQuery(filters, { limit: 50, cursor: undefined })).toEqual({
			limit: 50,
			targetId: '01900000-0000-7000-8000-000000000101'
		});
	});

	it('never sends a malformed target id to the recent feed', () => {
		const filters = parseAuditFilters(new URLSearchParams({ targetId: 'bad' }));
		expect(recentAuditQuery(filters, { limit: 50, cursor: undefined })).toEqual({ limit: 50 });
	});

	it('flags a date that is not a calendar day', () => {
		const filters = parseAuditFilters(new URLSearchParams({ from: 'tomorrow' }));
		expect(filters.invalidFrom).toBe(true);
		expect(filters.fromDate).toBeNull();
	});

	it('leaves blank limit and cursor off the filter object', () => {
		const filters = parseAuditFilters(new URLSearchParams({ actorId: '' }));
		expect(filters).not.toHaveProperty('limit');
		expect(filters).not.toHaveProperty('cursor');
		expect(recentAuditQuery(filters, { limit: 50, cursor: filters.cursor })).toEqual({ limit: 50 });
		expect(targetAuditReadOptions({ limit: filters.limit, cursor: undefined })).toEqual({});
	});

	it('keeps a recent-feed actor and cursor when both are present', () => {
		const filters = parseAuditFilters(
			new URLSearchParams({
				actorId: '01900000-0000-7000-8000-000000000097',
				action: 'moderation.unpublish',
				cursor: 'next'
			})
		);
		expect(recentAuditQuery(filters, { limit: 25, cursor: filters.cursor })).toEqual({
			limit: 25,
			actorId: '01900000-0000-7000-8000-000000000097',
			action: 'moderation.unpublish',
			cursor: 'next'
		});
	});
});
