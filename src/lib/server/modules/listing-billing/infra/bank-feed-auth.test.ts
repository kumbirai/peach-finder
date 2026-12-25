import { describe, expect, it } from 'vitest';
import { bankFeedSecret } from './bank-feed-auth';

describe('bankFeedSecret', () => {
	it('keeps the feed off until a strong secret is configured', () => {
		expect(bankFeedSecret({})).toBeNull();
		expect(bankFeedSecret({ BANK_FEED_SECRET: 'short' })).toBeNull();
		expect(bankFeedSecret({ BANK_FEED_SECRET: ` ${'s'.repeat(32)} ` })).toBe('s'.repeat(32));
	});
});
