import { describe, expect, it } from 'vitest';
import {
	ADMIN_TARGET_ID_MESSAGE,
	adminRecordId,
	isAdminTargetId,
	parseAdminTargetId
} from './target-id';

const ID = '01900000-0000-7000-8000-000000000101';

describe('parseAdminTargetId', () => {
	it('accepts a UUIDv7 and rejects a display name or a blank value', () => {
		expect(parseAdminTargetId(ID)).toEqual({ ok: true, id: ID });
		expect(parseAdminTargetId(`  ${ID}  `)).toEqual({ ok: true, id: ID });
		expect(parseAdminTargetId('not-a-uuid')).toEqual({
			ok: false,
			message: ADMIN_TARGET_ID_MESSAGE
		});
		expect(parseAdminTargetId('')).toEqual({
			ok: false,
			message: 'Enter the target identifier.'
		});
		expect(isAdminTargetId(ID)).toBe(true);
		expect(isAdminTargetId('Amara T.')).toBe(false);
		expect(adminRecordId(ID)).toBe(ID);
		expect(adminRecordId('not-a-uuid')).toBeNull();
		expect(adminRecordId(undefined)).toBeNull();
	});
});
