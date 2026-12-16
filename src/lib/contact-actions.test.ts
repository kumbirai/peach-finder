import { describe, expect, it } from 'vitest';
import {
	appendMessageDraftToUrl,
	appendServiceContextToUrl,
	buildServiceMessageHref,
	serviceMessageLabel,
	messageButtonLabel,
	resolveCallHref
} from './contact-actions';

describe('contact-actions', () => {
	it('resolveCallHref returns tel link when phone is present', () => {
		expect(resolveCallHref('+27821234001')).toBe('tel:+27821234001');
	});

	it('resolveCallHref omits link when phone is absent', () => {
		expect(resolveCallHref(undefined)).toBeUndefined();
		expect(resolveCallHref(null)).toBeUndefined();
		expect(resolveCallHref('')).toBeUndefined();
	});

	it('resolveCallHref uses hash in preview mode', () => {
		expect(resolveCallHref('+27821234001', true)).toBe('#');
	});

	it('messageButtonLabel personalises with first name', () => {
		expect(messageButtonLabel('Amara T.')).toBe('Message Amara');
		expect(messageButtonLabel('  Thandi  ')).toBe('Message Thandi');
		expect(messageButtonLabel('')).toBe('Message');
		expect(messageButtonLabel('Mary-Jane Botha')).toBe('Message Mary-Jane');
		expect(messageButtonLabel('Dr. Smith')).toBe('Message');
		expect(messageButtonLabel('prof Ndlovu')).toBe('Message');
		expect(messageButtonLabel('UI Seed Provider')).toBe('Message');
		expect(messageButtonLabel('J. Botha')).toBe('Message');
	});

	it('appendMessageDraftToUrl never places draft text in the URL', () => {
		const href =
			'https://example.com/sign-in?returnTo=%2Fprovider%2Fabc&action=message&providerProfileId=abc';
		expect(appendMessageDraftToUrl(href, 'Hi there')).toBe(href);
		const compose = 'https://example.com/messages/compose/01900000-0000-7000-8000-000000000101';
		expect(appendMessageDraftToUrl(compose, 'Hi there')).toBe(compose);
	});

	it('serviceMessageLabel names the action without dropping the visible service text', () => {
		expect(serviceMessageLabel('60 minute session')).toBe('Message about 60 minute session');
	});

	it('buildServiceMessageHref adds context query for service prefill', () => {
		expect(buildServiceMessageHref('profile-1', '60 minute session')).toBe(
			'/messages/compose/profile-1?context=60+minute+session'
		);
		expect(appendServiceContextToUrl('/messages/compose/abc', 'Deep tissue')).toBe(
			'/messages/compose/abc?context=Deep+tissue'
		);
	});
});
