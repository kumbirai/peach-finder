import { describe, expect, it } from 'vitest';
import {
	buildPostAuthRedirect,
	oauthUnavailableSignInPath,
	safeReturnPath,
	verificationReturnPath
} from './post-auth-redirect';

describe('buildPostAuthRedirect', () => {
	it('routes message action to compose page', () => {
		expect(
			buildPostAuthRedirect({
				returnTo: '/provider/abc',
				action: 'message',
				providerProfileId: '01900000-0000-7000-8000-000000000101'
			})
		).toBe('/messages/compose/01900000-0000-7000-8000-000000000101');
	});

	it('does not place message draft text in the compose URL', () => {
		expect(
			buildPostAuthRedirect({
				returnTo: '/provider/abc',
				action: 'message',
				providerProfileId: '01900000-0000-7000-8000-000000000101',
				messageDraft: 'Hello there'
			})
		).toBe('/messages/compose/01900000-0000-7000-8000-000000000101');
	});

	it('routes report action to the profile report page', () => {
		expect(
			buildPostAuthRedirect({
				returnTo: '/provider/abc',
				action: 'report',
				providerProfileId: '01900000-0000-7000-8000-000000000101'
			})
		).toBe('/provider/01900000-0000-7000-8000-000000000101/report');
	});

	it('routes review action to the profile review page', () => {
		expect(
			buildPostAuthRedirect({
				returnTo: '/provider/abc',
				action: 'review',
				providerProfileId: '01900000-0000-7000-8000-000000000101'
			})
		).toBe('/provider/01900000-0000-7000-8000-000000000101/review');
	});

	it('returns to profile block confirmation after signing in', () => {
		const id = '01900000-0000-7000-8000-000000000101';
		expect(
			buildPostAuthRedirect({ returnTo: `/provider/${id}`, action: 'block', providerProfileId: id })
		).toBe(`/provider/${id}/block`);
	});

	it('falls back to returnTo when a block has no valid profile id', () => {
		expect(
			buildPostAuthRedirect({
				returnTo: '/profile',
				action: 'block',
				providerProfileId: 'abc'
			})
		).toBe('/profile');
	});

	it('sends providers to the dashboard when returnTo is the discovery home', () => {
		expect(
			buildPostAuthRedirect({
				returnTo: '/',
				action: null,
				providerProfileId: null,
				isProvider: true
			})
		).toBe('/provider/dashboard');
	});

	it('keeps an explicit provider returnTo over the default dashboard', () => {
		expect(
			buildPostAuthRedirect({
				returnTo: '/provider/billing',
				action: null,
				providerProfileId: null,
				isProvider: true
			})
		).toBe('/provider/billing');
	});

	it('does not override gated actions for providers', () => {
		expect(
			buildPostAuthRedirect({
				returnTo: '/',
				action: 'message',
				providerProfileId: '01900000-0000-7000-8000-000000000101',
				isProvider: true
			})
		).toBe('/messages/compose/01900000-0000-7000-8000-000000000101');
	});
});

describe('oauth and verification return paths', () => {
	it('keeps the interrupted task when Google is unavailable', () => {
		expect(
			oauthUnavailableSignInPath({
				returnTo: '/provider/abc',
				action: 'message',
				providerProfileId: '01900000-0000-7000-8000-000000000101',
				draft: 'Hello there'
			})
		).toBe(
			'/sign-in?oauth=unavailable&returnTo=%2Fprovider%2Fabc&action=message&providerProfileId=01900000-0000-7000-8000-000000000101'
		);
	});

	it('announces verification and a released message on the safe return path', () => {
		expect(verificationReturnPath('/messages/compose/abc?draft=Hi', true)).toBe(
			'/messages/compose/abc?draft=Hi&emailVerified=1&messageSent=1'
		);
		expect(verificationReturnPath('https://evil.example', false)).toBe('/?emailVerified=1');
	});
});

it.each(['//outside.test', '/\\outside.test', '/a/..//outside.test', '/\t/outside.test'])(
	'rejects a return path that could navigate outside the application: %s',
	(returnTo) => expect(safeReturnPath(returnTo)).toBe('/')
);
