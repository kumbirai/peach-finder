export type PresenceBucket = 'online' | 'today' | 'this_week' | 'a_while_ago';
export type ResponseTimeBucket = 'within_30_min' | 'within_a_few_hours' | 'within_a_day';

export function formatPhoneForDisplay(phone: string): string {
	const normalized = phone.replace(/[\s()-]/g, '');
	const southAfrican = /^(?:\+27|0)(\d{2})(\d{3})(\d{4})$/.exec(normalized);
	if (!southAfrican) return phone;
	return `+27 ${southAfrican[1]} ${southAfrican[2]} ${southAfrican[3]}`;
}

export function formatPhoneContactExplanation(
	providerFirstName: string,
	audience: 'all_visitors' | 'signed_in_seekers'
): string {
	if (audience === 'signed_in_seekers') {
		return `${providerFirstName} shares a phone number with signed-in Peach Finder accounts. Visitors without an account do not see it.`;
	}
	return `${providerFirstName} has chosen to share a phone number with people browsing Peach Finder.`;
}

export function formatRatingLabel(
	rating: { average: number; count: number } | { state: 'new' }
): string {
	if ('state' in rating) return 'New';
	return `${rating.average.toFixed(1)} (${rating.count} reviews)`;
}

export function formatOnlineStatus(status: PresenceBucket | string | null): string | null {
	if (!status) return null;
	switch (status) {
		case 'online':
			return 'Online now';
		case 'today':
			return 'Active today';
		case 'this_week':
			return 'Active this week';
		case 'a_while_ago':
			return 'Active a while ago';
		default:
			return null;
	}
}

export function formatResponseTime(bucket: ResponseTimeBucket | string | null): string | null {
	if (!bucket) return null;
	switch (bucket) {
		case 'within_30_min':
			return 'Usually responds within 30 minutes';
		case 'within_a_few_hours':
			return 'Usually responds within a few hours';
		case 'within_a_day':
			return 'Usually responds within a day';
		default:
			return null;
	}
}

export function formatReviewDate(iso: string): string {
	const date = new Date(iso);
	return date.toLocaleDateString('en-ZA', { month: 'long', year: 'numeric' });
}

export function reviewerInitialName(fullName: string): string {
	const parts = fullName.trim().split(/\s+/);
	if (parts.length === 0) return 'Anonymous';
	const first = parts[0] ?? 'Anonymous';
	const lastInitial = parts.length > 1 ? `${parts[parts.length - 1]![0]}.` : '';
	return lastInitial ? `${first} ${lastInitial}` : first;
}

const HONORIFICS = new Set(['dr', 'mr', 'mrs', 'ms', 'miss', 'mx', 'prof', 'sr', 'jr']);

/** One or two letters for a photo placeholder: "Amara T." → "AT", "Dr. Thabo Nkosi" → "TN". */
export function displayNameInitials(displayName: string): string {
	const words = displayName
		.trim()
		.split(/\s+/)
		.filter((word) => !HONORIFICS.has(word.replace(/\.$/, '').toLowerCase()))
		.map((word) => word.replace(/[^\p{L}\p{N}]/gu, ''))
		.filter(Boolean);
	const first = words[0];
	if (!first) return '?';
	const last = words.length > 1 ? words[words.length - 1] : undefined;
	return `${first[0]}${last ? last[0] : ''}`.toLocaleUpperCase('en-ZA');
}
