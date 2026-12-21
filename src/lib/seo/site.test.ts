import { describe, expect, it } from 'vitest';
import {
	CONTACT_PAGE_PATH,
	PRODUCTION_APP_ORIGIN,
	REGISTERED_DOMAIN,
	SUPPORT_EMAIL,
	TRANSACTIONAL_EMAIL_ADDRESS,
	TRANSACTIONAL_EMAIL_FROM
} from './site';

describe('production site identity', () => {
	it('anchors public URLs and contact on the registered domain', () => {
		expect(REGISTERED_DOMAIN).toBe('peach-finder.com');
		expect(PRODUCTION_APP_ORIGIN).toBe('https://peach-finder.com');
		expect(SUPPORT_EMAIL).toBe('support@peach-finder.com');
		expect(CONTACT_PAGE_PATH).toBe('/contact');
		expect(TRANSACTIONAL_EMAIL_ADDRESS).toBe('noreply@peach-finder.com');
		expect(TRANSACTIONAL_EMAIL_FROM).toBe('Peach Finder <noreply@peach-finder.com>');
	});
});
