/** Call link for profile contact bar — omitted when phone is not in the served profile DTO. */
export function resolveCallHref(
	phone: string | undefined | null,
	previewMode = false
): string | undefined {
	if (!phone) return undefined;
	return previewMode ? '#' : `tel:${phone}`;
}

/** First token of display name for personalised CTA copy (prototype: "Message Amara"). */
const HONORIFIC = /^(dr|mr|mrs|ms|miss|mx|prof|sr|jr)\.?$/i;
const INITIALISM = /^[A-Z]{1,3}\.?$/;

/**
 * "Message Amara" when the display name starts with a usable first name; plain "Message" when it
 * starts with an honorific or initials ("Dr. Smith", "UI Seed"), which would read wrongly (M-16).
 */
export function messageButtonLabel(displayName: string): string {
	const first = displayName.trim().split(/\s+/)[0] ?? '';
	if (!first || HONORIFIC.test(first) || INITIALISM.test(first)) return 'Message';
	return `Message ${first}`;
}

/** Compose/sign-in URLs must not carry draft text (PF-03). Drafts live in sessionStorage only. */
export function appendMessageDraftToUrl(href: string, _draft: string): string {
	return href;
}

/** Service-context prefill for US-MSG-01 (FR-MSG-04). */
export function appendServiceContextToUrl(href: string, serviceName: string): string {
	const url = new URL(href, 'https://peachfinder.test');
	url.searchParams.set('context', serviceName);
	if (href.startsWith('http')) return url.href;
	return `${url.pathname}${url.search}`;
}

export function buildServiceMessageHref(providerProfileId: string, serviceName: string): string {
	return appendServiceContextToUrl(`/messages/compose/${providerProfileId}`, serviceName);
}

/** Prefix for a service row so the control is a message action without replacing its visible text. */
export function serviceMessageLabel(serviceName: string): string {
	return `Message about ${serviceName}`;
}
