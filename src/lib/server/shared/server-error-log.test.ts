import { describe, expect, it } from 'vitest';
import { caughtHttpStatus, serverErrorLogFields } from './server-error-log';

describe('caughtHttpStatus', () => {
	it('uses the status on app, framework, and validation errors', () => {
		expect(caughtHttpStatus('app', { status: 404, message: 'Profile not found' })).toBe(404);
		expect(caughtHttpStatus('framework', { status: 500, message: 'Internal Error' })).toBe(500);
		expect(caughtHttpStatus('validation', { status: 400, message: 'Invalid' })).toBe(400);
	});

	it('treats an unknown throw as 500 even when the value has a status field', () => {
		expect(caughtHttpStatus('unknown', { status: 404 })).toBe(500);
		expect(caughtHttpStatus('app', 'missing')).toBe(500);
	});
});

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
