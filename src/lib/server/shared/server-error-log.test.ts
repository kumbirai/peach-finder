import { describe, expect, it } from 'vitest';
import { serverErrorLogFields } from './server-error-log';

describe('serverErrorLogFields', () => {
	it('keeps the real error name, message, and stack', () => {
		const error = new TypeError('cannot read properties of undefined');
		const fields = serverErrorLogFields(error);
		expect(fields.errorName).toBe('TypeError');
		expect(fields.errorMessage).toBe('cannot read properties of undefined');
		expect(String(fields.stack)).toContain('TypeError: cannot read properties of undefined');
	});

	it('describes a thrown non-Error value', () => {
		expect(serverErrorLogFields('boom')).toEqual({
			errorName: 'string',
			errorMessage: 'boom',
			stack: null
		});
		expect(serverErrorLogFields(undefined)).toEqual({
			errorName: 'undefined',
			errorMessage: 'undefined',
			stack: null
		});
	});
});
