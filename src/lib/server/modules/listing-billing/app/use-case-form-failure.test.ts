import { describe, expect, it } from 'vitest';
import { failFromUseCase } from './use-case-form-failure';

describe('failFromUseCase', () => {
	it('maps precondition_failed to HTTP 412 for form actions', () => {
		const result = failFromUseCase({
			kind: 'precondition_failed',
			reason: 'Featuring requires an active listing.'
		});
		expect(result.status).toBe(412);
		expect('data' in result && result.data?.message).toContain('active listing');
	});
});
