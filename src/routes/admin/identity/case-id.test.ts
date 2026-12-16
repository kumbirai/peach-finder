import { describe, expect, it } from 'vitest';
import { identityCaseId, identityCaseIdError } from './case-id';

const CASE_ID = '01900000-0000-7000-8000-000000000201';

describe('identityCaseId', () => {
	it('accepts a UUIDv7 and trims it', () => {
		expect(identityCaseIdError(`  ${CASE_ID}  `)).toBeNull();
		expect(identityCaseId(`  ${CASE_ID}  `)).toBe(CASE_ID);
	});

	it('rejects a blank or malformed case id instead of throwing', () => {
		expect(identityCaseIdError('')).toBe('Missing case.');
		expect(identityCaseIdError('   ')).toBe('Missing case.');
		expect(identityCaseIdError('not-a-uuid')).toBe("That isn't a valid case ID.");
		expect(identityCaseId('not-a-uuid')).toBeNull();
	});
});
