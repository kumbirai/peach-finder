/** Accessible unread phrase, e.g. "1 unread practice message" (PF-17). */
export function unreadInboxPhrase(count: number, audience: 'seeker' | 'practice'): string {
	if (count <= 0) return '';
	const noun = count === 1 ? 'message' : 'messages';
	const kind = audience === 'practice' ? 'practice' : 'seeker';
	return `${count} unread ${kind} ${noun}`;
}

/** Short label for UnreadBadge, e.g. "unread message" vs "unread messages". */
export function unreadMessagesBadgeLabel(count: number): string {
	return count === 1 ? 'unread message' : 'unread messages';
}
