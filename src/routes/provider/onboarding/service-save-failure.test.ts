import { describe, expect, it } from 'vitest';
import { serviceSaveFailure } from './service-save-failure';

describe('serviceSaveFailure', () => {
	it('keeps 422 and the first issue for validation failures', () => {
		expect(
			serviceSaveFailure({
				kind: 'validation_failed',
				issues: [{ path: 'tagIds', message: 'Choose at least one search tag.' }]
			})
		).toEqual({ status: 422, message: 'Choose at least one search tag.' });
	});

	it('reports a retired tag as not found rather than invalid input', () => {
		expect(serviceSaveFailure({ kind: 'not_found', resource: 'service_tag' })).toEqual({
			status: 404,
			message: 'One of those search tags is no longer offered. Choose again.'
		});
	});

	it('reports a removed service as not found', () => {
		expect(serviceSaveFailure({ kind: 'not_found', resource: 'service' })).toEqual({
			status: 404,
			message: 'That service no longer exists. Add it again.'
		});
	});

	it('maps other failures to their HTTP status', () => {
		expect(serviceSaveFailure({ kind: 'forbidden', reason: 'not_owner' })).toEqual({
			status: 403,
			message: 'Could not save service and tags.'
		});
	});
});
