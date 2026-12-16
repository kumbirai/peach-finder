import { describe, expect, it } from 'vitest';
import { errorCopy } from './error-copy';

describe('errorCopy', () => {
	it('replaces the framework 404 message with guidance', () => {
		expect(errorCopy(404, 'Not Found')).toEqual({
			title: "We can't find that page",
			body: 'The link may be out of date, or the page may have moved.'
		});
	});

	it('keeps a specific domain message as detail', () => {
		expect(errorCopy(404, 'Profile not found').body).toBe(
			'Profile not found. The link may be out of date, or the page may have moved.'
		);
	});

	it.each([
		[401, 'Please sign in'],
		[403, "You don't have access to this page"],
		[429, 'Too many requests'],
		[500, 'Something went wrong on our side'],
		[503, 'Something went wrong on our side']
	])('status %i reads "%s"', (status, title) => {
		expect(errorCopy(status, undefined).title).toBe(title);
	});

	it('never repeats internal error text for server failures', () => {
		expect(errorCopy(500, 'Internal Error').body).not.toContain('Internal Error');
	});
});
