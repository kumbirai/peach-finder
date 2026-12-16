import { describe, expect, it } from 'vitest';
import { POST as act } from './act/+server';
import { POST as dismiss } from './dismiss/+server';
import { GET } from './+server';

describe('admin report routes reject a malformed id', () => {
	it('returns 404 for evidence instead of throwing', async () => {
		const response = await GET({ params: { reportId: 'not-a-uuid' } } as never);
		expect(response.status).toBe(404);
		await expect(response.json()).resolves.toMatchObject({
			error: { code: 'NOT_FOUND' }
		});
	});

	it('returns 404 for act and dismiss before reading the body', async () => {
		const event = {
			params: { reportId: 'not-a-uuid' },
			request: { json: () => Promise.reject(new Error('body should not be read')) }
		} as never;
		const acted = await act(event);
		const dismissed = await dismiss(event);
		expect(acted.status).toBe(404);
		expect(dismissed.status).toBe(404);
	});
});
