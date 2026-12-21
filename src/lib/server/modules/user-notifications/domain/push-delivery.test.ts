import { describe, expect, it, afterEach } from 'vitest';
import { isBrowserPushDeliveryConfigured } from './push-delivery';

describe('isBrowserPushDeliveryConfigured', () => {
	const prevPublic = process.env.PUBLIC_VAPID_KEY;
	const prevSecret = process.env.VAPID_SECRET_KEY;

	afterEach(() => {
		if (prevPublic === undefined) delete process.env.PUBLIC_VAPID_KEY;
		else process.env.PUBLIC_VAPID_KEY = prevPublic;
		if (prevSecret === undefined) delete process.env.VAPID_SECRET_KEY;
		else process.env.VAPID_SECRET_KEY = prevSecret;
	});

	it('is false without both VAPID keys', () => {
		delete process.env.PUBLIC_VAPID_KEY;
		delete process.env.VAPID_SECRET_KEY;
		expect(isBrowserPushDeliveryConfigured()).toBe(false);
	});

	it('is true when both keys are set', () => {
		process.env.PUBLIC_VAPID_KEY = 'test-public';
		process.env.VAPID_SECRET_KEY = 'test-secret';
		expect(isBrowserPushDeliveryConfigured()).toBe(true);
	});
});
