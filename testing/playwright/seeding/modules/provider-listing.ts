import { expect } from '@playwright/test';
import { profilePhotoFixture, type ProfilePhotoFixture } from '../../fixtures/profile-photo';
import { registerAndPublishProviderViaUi } from '../../provider-session';
import { assertSearchContainsProfile } from '../../live-backend-assert';
import type { SeedContext, SeededPersona } from '../types';

/** Matches onboarding intro in `publishOnboardedListing` — searchable per discovery-search LLD (not display name). */
const PUBLISH_INTRO_SEARCH = 'sports recovery';
export async function seedProvider(
	ctx: SeedContext,
	photos: readonly ProfilePhotoFixture[]
): Promise<SeededPersona> {
	const resolvedPhotos = await Promise.all(photos.map(profilePhotoFixture));
	await registerAndPublishProviderViaUi(ctx.page, ctx.page.request, {
		name: ctx.spec.displayName,
		email: ctx.email,
		phone: ctx.phone,
		password: ctx.spec.password,
		photos: resolvedPhotos,
		proveDuplicateOrdinance: ctx.spec.key === 'ui-provider-available'
	});

	await ctx.page.goto('/provider/dashboard');
	await expect(ctx.page).toHaveURL(/\/provider\/dashboard/, { timeout: 15_000 });
	const toggle = ctx.page.getByTestId('availability-toggle');
	await expect(toggle).toBeVisible({ timeout: 15_000 });
	if ((await toggle.getAttribute('data-available')) !== 'true') {
		await toggle.click();
		await expect(toggle).toHaveAttribute('data-available', 'true', { timeout: 15_000 });
		await expect(toggle).toHaveAttribute('aria-busy', 'false');
	}

	const meRes = await ctx.page.request.get('/api/provider/me/profile');
	expect(meRes.ok(), await meRes.text()).toBeTruthy();
	const meBody = (await meRes.json()) as { data: { profileId: string; userId?: string } };

	const deadline = Date.now() + 30_000;
	let found = false;
	while (Date.now() < deadline) {
		try {
			await assertSearchContainsProfile(
				ctx.page.request,
				meBody.data.profileId,
				`?q=${encodeURIComponent(PUBLISH_INTRO_SEARCH)}`
			);
			found = true;
			break;
		} catch {
			await ctx.page.waitForTimeout(1_000);
		}
	}
	expect(
		found,
		`profile ${meBody.data.profileId} not in search for "${PUBLISH_INTRO_SEARCH}"`
	).toBe(true);

	return {
		key: ctx.spec.key,
		role: 'provider',
		displayName: ctx.spec.displayName,
		email: ctx.email,
		password: ctx.spec.password,
		phone: ctx.phone,
		profileId: meBody.data.profileId,
		userId: meBody.data.userId,
		completedJourneys: [
			'provider-register',
			'onboarding-photos-ui',
			'onboarding-publish-ui',
			'availability-on',
			'search-visible'
		],
		partial: ctx.partial
	};
}
