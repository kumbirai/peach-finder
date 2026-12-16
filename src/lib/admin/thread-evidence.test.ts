import { describe, expect, it } from 'vitest';
import { visibleThreadMessages } from './thread-evidence';

const messages = Array.from({ length: 12 }, (_, index) => ({
	body: `message ${index}`
}));

describe('visibleThreadMessages', () => {
	it('keeps the last 10 messages until the thread is expanded', () => {
		expect(visibleThreadMessages(messages, [], false).map((row) => row.body)).toEqual(
			messages.slice(-10).map((row) => row.body)
		);
		expect(visibleThreadMessages(messages, [], true)).toHaveLength(12);
	});

	it('keeps a reported message that is older than the last 10', () => {
		const visible = visibleThreadMessages(messages, ['message 0'], false);
		expect(visible[0]?.body).toBe('message 0');
		expect(visible).toHaveLength(11);
	});
});
