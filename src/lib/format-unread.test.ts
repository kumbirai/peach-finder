import { describe, expect, it } from 'vitest';
import { unreadInboxPhrase, unreadMessagesBadgeLabel } from './format-unread';

describe('format-unread (PF-17)', () => {
	it('uses singular message for a count of one', () => {
		expect(unreadInboxPhrase(1, 'practice')).toBe('1 unread practice message');
		expect(unreadMessagesBadgeLabel(1)).toBe('unread message');
	});

	it('uses plural messages for higher counts', () => {
		expect(unreadInboxPhrase(3, 'seeker')).toBe('3 unread seeker messages');
		expect(unreadMessagesBadgeLabel(2)).toBe('unread messages');
	});
});
