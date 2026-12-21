import { expect, test } from './e2e-fixtures';
import AxeBuilder from '@axe-core/playwright';
import sharp from 'sharp';
import {
	SEED_DUAL_ROLE_EMAIL,
	SEED_DUAL_ROLE_PASSWORD,
	SEED_DUAL_ROLE_PROFILE_ID
} from '../../scripts/seed-core';
import { waitForAppReady } from './app-ready';
import { signInAdminViaLoginForm } from './admin-session';
import { completeSignInIfNeeded } from './sign-in-flow';
import { assertPrimaryListingLive } from './live-backend-assert';
import {
	SEED_VERIF_PENDING_NEW_CASE_ID,
	SEED_VERIF_PENDING_NEW_PROFILE_ID,
	SEED_VERIF_PENDING_OLD_CASE_ID,
	SEED_VERIF_PENDING_OLD_PROFILE_ID
} from '../../scripts/seed-verification-constants';

async function tinyJpeg(label: string): Promise<Buffer> {
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="160">
		<rect width="100%" height="100%" fill="#f5f0eb"/>
		<text x="12" y="28" font-family="sans-serif" font-size="14">${label}</text>
	</svg>`;
	return sharp(Buffer.from(svg)).jpeg().toBuffer();
}

async function signInProvider(page: import('@playwright/test').Page) {
	await completeSignInIfNeeded(
		page,
		SEED_DUAL_ROLE_EMAIL,
		SEED_DUAL_ROLE_PASSWORD,
		'/provider/dashboard'
	);
	await expect(page.getByRole('heading', { name: 'Your dashboard' })).toBeVisible({
		timeout: 15_000
	});
}

async function signInAdmin(page: import('@playwright/test').Page) {
	await signInAdminViaLoginForm(page);
}

test.describe.configure({ mode: 'serial' });

test.beforeAll(async ({ request }) => {
	const reseed = await request.post('/api/dev/reseed-verification');
	expect(reseed.ok(), await reseed.text()).toBeTruthy();
});

test.describe('US-VERIF-02 a human decides; the badge follows', () => {
	test('TC-VERIF-02a: pending submissions never render the identity badge on profile or search', async ({
		page,
		request
	}) => {
		for (const profileId of [
			SEED_VERIF_PENDING_OLD_PROFILE_ID,
			SEED_VERIF_PENDING_NEW_PROFILE_ID
		]) {
			const profile = await request.get(`/api/provider/profile/${profileId}`);
			expect(profile.ok()).toBeTruthy();
			const body = (await profile.json()) as {
				data: { badges: { identityVerified: boolean } };
			};
			expect(body.data.badges.identityVerified).toBe(false);
		}

		const search = await request.get('/api/discovery/search?limit=50');
		expect(search.ok()).toBeTruthy();
		const searchBody = (await search.json()) as {
			data: Array<{ providerProfileId: string; badges: { identityVerified: boolean } }>;
		};
		const lerato = searchBody.data.find(
			(card) => card.providerProfileId === SEED_VERIF_PENDING_OLD_PROFILE_ID
		);
		expect(lerato).toBeTruthy();
		expect(lerato?.badges.identityVerified).toBe(false);

		const zanele = searchBody.data.find(
			(card) => card.providerProfileId === SEED_VERIF_PENDING_NEW_PROFILE_ID
		);
		expect(zanele).toBeTruthy();
		expect(zanele?.badges.identityVerified).toBe(false);

		const publicProfile = await request.get(
			`/api/provider/profile/${SEED_VERIF_PENDING_OLD_PROFILE_ID}`
		);
		expect(publicProfile.ok()).toBeTruthy();
		const publicBody = (await publicProfile.json()) as {
			data: { badges: { activeThisWeek: boolean }; onlineStatus: string };
		};

		await page.goto(`/provider/${SEED_VERIF_PENDING_OLD_PROFILE_ID}`);
		await expect(page.getByTestId('trust-badge-verified')).toHaveCount(0);
		const expectActivityBadge =
			publicBody.data.badges.activeThisWeek &&
			publicBody.data.onlineStatus !== 'online' &&
			publicBody.data.onlineStatus !== 'today';
		if (expectActivityBadge) {
			await expect(page.getByTestId('trust-badge-active-week')).toBeVisible();
		}
	});
});

test.describe('US-ADMIN-02 work the identity queue', () => {
	test('TC-ADMIN-02a: oldest pending case first with profile and documents', async ({ page }) => {
		await signInAdmin(page);
		await page.goto('/admin/identity');
		await waitForAppReady(page);
		await expect(page.getByTestId('admin-identity-queue')).toBeVisible();

		const cases = page.getByTestId('identity-queue-case');
		await expect(cases).toHaveCount(2);
		await expect(cases.first()).toHaveAttribute('data-case-id', SEED_VERIF_PENDING_OLD_CASE_ID);
		await expect(cases.nth(1)).toHaveAttribute('data-case-id', SEED_VERIF_PENDING_NEW_CASE_ID);
		await expect(page.getByTestId('queue-age').first()).toContainText('day');

		await expect(page.getByText('ID photo + selfie submitted').first()).toBeVisible();
		await expect(page.getByTestId('identity-queue-profile').first()).toBeVisible();
	});

	test('TC-ADMIN-02b: document presign URL is issued to authenticated admin', async ({ page }) => {
		await signInAdminViaLoginForm(page);

		const queue = await page.request.get('/admin/api/trust/verification/queue');
		expect(queue.ok()).toBeTruthy();
		const body = (await queue.json()) as {
			data: { queue: Array<{ docPhotoIds: string[] }> };
		};
		const photoId = body.data.queue[0]?.docPhotoIds[0];
		expect(photoId).toBeTruthy();

		const presign = await page.request.get(`/admin/api/media/identity-doc-url/${photoId}`);
		expect(presign.ok(), await presign.text()).toBeTruthy();
		const presignBody = (await presign.json()) as { data: { url: string; expiresAt: string } };
		expect(presignBody.data.url).toContain('/admin/api/media/identity-doc/');
		const doc = await page.request.get(presignBody.data.url);
		expect(doc.ok()).toBeTruthy();
		expect(doc.headers()['content-type']).toContain('image/jpeg');
	});

	test('identity-docs are denied on the public media path', async ({ request }) => {
		const denied = await request.get('/media/identity-docs/probe/not-a-real-object.jpg');
		expect(denied.status()).toBe(404);
		expect(await denied.text()).not.toMatch(/JFIF|Exif|PNG/);
	});

	test('TC-ADMIN-02c: approving grants badge without changing public profile visibility', async ({
		page,
		request
	}) => {
		const before = await request.get(`/api/provider/profile/${SEED_VERIF_PENDING_OLD_PROFILE_ID}`);
		expect(before.ok()).toBeTruthy();
		const beforeBody = (await before.json()) as { data: Record<string, unknown> };

		await signInAdmin(page);
		await page.goto('/admin/identity');
		await waitForAppReady(page);
		const approveRow = page.locator(`[data-case-id="${SEED_VERIF_PENDING_OLD_CASE_ID}"]`);
		await expect(approveRow).toBeVisible();
		await approveRow.getByRole('button', { name: /View submitted documents/ }).click();
		await approveRow.getByRole('checkbox', { name: 'Name matches the document' }).check();
		await approveRow.getByRole('checkbox', { name: 'Photo matches the selfie' }).check();
		await approveRow.getByRole('checkbox', { name: 'Document is not expired' }).check();
		await approveRow.getByRole('button', { name: 'Approve', exact: true }).click();
		await approveRow.getByRole('button', { name: 'Confirm approval' }).click();
		await expect(approveRow).toHaveCount(0, { timeout: 15_000 });

		const after = await request.get(`/api/provider/profile/${SEED_VERIF_PENDING_OLD_PROFILE_ID}`);
		expect(after.ok()).toBeTruthy();
		const afterBody = (await after.json()) as {
			data: { badges: { identityVerified: boolean }; displayName: string };
		};
		expect(afterBody.data.badges.identityVerified).toBe(true);
		expect(afterBody.data.displayName).toBe(beforeBody.data.displayName);

		await page.goto(`/provider/${SEED_VERIF_PENDING_OLD_PROFILE_ID}`);
		await expect(page.getByTestId('trust-badge-verified')).toBeVisible();
	});

	test('TC-ADMIN-02c: rejecting the remaining case requires a reason', async ({ page }) => {
		test.setTimeout(60_000);
		await signInAdmin(page);
		await page.goto('/admin/identity');
		await waitForAppReady(page);
		const rejectRow = page.locator(`[data-case-id="${SEED_VERIF_PENDING_NEW_CASE_ID}"]`);
		await expect(rejectRow).toBeVisible();
		await rejectRow.getByTestId('identity-reject-open').click();
		await expect(page).toHaveURL(new RegExp(`[?&]reject=${SEED_VERIF_PENDING_NEW_CASE_ID}`));
		await expect(rejectRow.getByLabel('Rejection reason')).toBeVisible();
		await rejectRow.getByTestId('identity-reject-confirm').click();
		await expect(page.getByRole('alert')).toContainText(/reason/i);
		if ((await rejectRow.getByLabel('Rejection reason').count()) === 0) {
			await rejectRow.getByTestId('identity-reject-open').click();
		}

		const blocked = await page.request.post(
			`/admin/api/trust/verification/${SEED_VERIF_PENDING_NEW_CASE_ID}/reject`,
			{ data: { reason: '' } }
		);
		expect(blocked.status()).toBe(422);

		await rejectRow.getByLabel('Rejection reason').fill('Selfie did not match the ID photo.');
		await rejectRow.getByTestId('identity-reject-confirm').click();
		await expect(rejectRow).toHaveCount(0, { timeout: 15_000 });

		const queue = await page.request.get('/admin/api/trust/verification/queue');
		expect(queue.ok()).toBeTruthy();
		const body = (await queue.json()) as { data: { queue: Array<{ caseId: string }> } };
		expect(body.data.queue.some((item) => item.caseId === SEED_VERIF_PENDING_NEW_CASE_ID)).toBe(
			false
		);
	});

	test('has no critical or serious axe violations on identity queue', async ({ page }) => {
		await signInAdmin(page);
		await page.goto('/admin/identity');
		await waitForAppReady(page);
		await assertPrimaryListingLive(page.request);
		const results = await new AxeBuilder({ page }).analyze();
		const serious = results.violations.filter(
			(v) => v.impact === 'critical' || v.impact === 'serious'
		);
		expect(serious).toEqual([]);
	});
});

test.describe('US-VERIF-01 submit my identity claim', () => {
	test('TC-VERIF-01a: provider submits documents and sees pending on dashboard', async ({
		page
	}) => {
		const beforeProfile = await page.request.get(
			`/api/provider/profile/${SEED_DUAL_ROLE_PROFILE_ID}`
		);
		expect(beforeProfile.ok()).toBeTruthy();
		const beforeBody = (await beforeProfile.json()) as { data: Record<string, unknown> };

		await signInProvider(page);

		const existingStatus = await page.request.get('/api/trust/verification/me');
		expect(existingStatus.ok()).toBeTruthy();
		const existingBody = (await existingStatus.json()) as { data: { status: string } };

		if (existingBody.data.status !== 'pending') {
			const idBytes = await tinyJpeg('e2e-id');
			const selfieBytes = await tinyJpeg('e2e-selfie');

			const idUpload = await page.request.post('/api/media/identity-docs', {
				headers: { Origin: new URL(page.url()).origin },
				multipart: {
					file: {
						name: 'id.jpg',
						mimeType: 'image/jpeg',
						buffer: idBytes
					},
					docKind: 'id'
				}
			});
			expect(idUpload.ok(), await idUpload.text()).toBeTruthy();
			const idBody = (await idUpload.json()) as { data: { photoId: string } };

			const selfieUpload = await page.request.post('/api/media/identity-docs', {
				headers: { Origin: new URL(page.url()).origin },
				multipart: {
					file: {
						name: 'selfie.jpg',
						mimeType: 'image/jpeg',
						buffer: selfieBytes
					},
					docKind: 'selfie'
				}
			});
			expect(selfieUpload.ok(), await selfieUpload.text()).toBeTruthy();
			const selfieBody = (await selfieUpload.json()) as { data: { photoId: string } };

			const submit = await page.request.post('/api/trust/verification', {
				data: { docPhotoIds: [idBody.data.photoId, selfieBody.data.photoId] }
			});
			expect(submit.status(), await submit.text()).toBe(201);
		}

		const status = await page.request.get('/api/trust/verification/me');
		expect(status.ok()).toBeTruthy();
		const statusBody = (await status.json()) as { data: { status: string } };
		expect(statusBody.data.status).toBe('pending');

		await page.goto('/provider/verify');
		await expect(page.getByTestId('verification-status-banner')).toHaveAttribute(
			'data-status',
			'pending'
		);

		await page.goto('/provider/dashboard');
		await expect(page.getByTestId('dashboard-verification')).toBeVisible();
		await expect(page.getByTestId('verification-status-banner')).toHaveAttribute(
			'data-status',
			'pending'
		);

		const afterProfile = await page.request.get(
			`/api/provider/profile/${SEED_DUAL_ROLE_PROFILE_ID}`
		);
		expect(afterProfile.ok()).toBeTruthy();
		const afterBody = (await afterProfile.json()) as { data: Record<string, unknown> };
		expect(afterBody.data.displayName).toBe(beforeBody.data.displayName);
		expect(afterBody.data.intro).toBe(beforeBody.data.intro);
	});

	test('TC-VERIF-01b: submitted documents are absent from public profile payload', async ({
		request
	}) => {
		const profile = await request.get(`/api/provider/profile/${SEED_DUAL_ROLE_PROFILE_ID}`);
		expect(profile.ok()).toBeTruthy();
		const text = await profile.text();
		expect(text).not.toContain('identity-docs');
		expect(text).not.toMatch(/e2e-id|e2e-selfie/);
	});

	test('has no critical or serious axe violations on provider verification page', async ({
		page
	}) => {
		await signInProvider(page);
		await page.goto('/provider/verify');
		await assertPrimaryListingLive(page.request);
		const results = await new AxeBuilder({ page }).analyze();
		const serious = results.violations.filter(
			(v) => v.impact === 'critical' || v.impact === 'serious'
		);
		expect(serious).toEqual([]);
	});
});

test.describe('US-VERIF-02 decision outcomes', () => {
	test('TC-VERIF-02b: reject returns reason and resubmit path; approval grants badge and notifies', async ({
		page,
		request
	}) => {
		await signInProvider(page);

		const statusBefore = await page.request.get('/api/trust/verification/me');
		expect(statusBefore.ok()).toBeTruthy();
		let statusBody = (await statusBefore.json()) as {
			data: { status: string; caseId?: string };
		};

		if (statusBody.data.status === 'approved') {
			const reseed = await request.post('/api/dev/reseed-verification');
			expect(reseed.ok(), await reseed.text()).toBeTruthy();
			await page.context().clearCookies();
			await signInProvider(page);
			const recovered = await page.request.get('/api/trust/verification/me');
			expect(recovered.ok()).toBeTruthy();
			statusBody = (await recovered.json()) as { data: { status: string; caseId?: string } };
		}

		if (statusBody.data.status !== 'pending') {
			const idBytes = await tinyJpeg('verif-02b-id');
			const selfieBytes = await tinyJpeg('verif-02b-selfie');

			const idUpload = await page.request.post('/api/media/identity-docs', {
				headers: { Origin: new URL(page.url()).origin },
				multipart: {
					file: { name: 'id.jpg', mimeType: 'image/jpeg', buffer: idBytes },
					docKind: 'id'
				}
			});
			expect(idUpload.ok(), await idUpload.text()).toBeTruthy();
			const idBody = (await idUpload.json()) as { data: { photoId: string } };

			const selfieUpload = await page.request.post('/api/media/identity-docs', {
				headers: { Origin: new URL(page.url()).origin },
				multipart: {
					file: { name: 'selfie.jpg', mimeType: 'image/jpeg', buffer: selfieBytes },
					docKind: 'selfie'
				}
			});
			expect(selfieUpload.ok(), await selfieUpload.text()).toBeTruthy();
			const selfieBody = (await selfieUpload.json()) as { data: { photoId: string } };

			const submit = await page.request.post('/api/trust/verification', {
				data: { docPhotoIds: [idBody.data.photoId, selfieBody.data.photoId] }
			});
			expect(submit.status(), await submit.text()).toBe(201);

			const refreshed = await page.request.get('/api/trust/verification/me');
			expect(refreshed.ok()).toBeTruthy();
			statusBody = (await refreshed.json()) as { data: { status: string; caseId?: string } };
		}

		expect(statusBody.data.status).toBe('pending');
		expect(statusBody.data.caseId).toBeTruthy();

		const profileBefore = await page.request.get(
			`/api/provider/profile/${SEED_DUAL_ROLE_PROFILE_ID}`
		);
		expect(profileBefore.ok()).toBeTruthy();
		const profileBeforeBody = (await profileBefore.json()) as {
			data: { badges: { identityVerified: boolean } };
		};
		expect(profileBeforeBody.data.badges.identityVerified).toBe(false);

		await signInAdmin(page);
		const rejected = await page.request.post(
			`/admin/api/trust/verification/${statusBody.data.caseId}/reject`,
			{ data: { reason: 'Selfie did not match the ID photo.' } }
		);
		expect(rejected.ok(), await rejected.text()).toBeTruthy();
		await request.post('/api/dev/notification-dispatch');

		await page.context().clearCookies();
		await signInProvider(page);
		const rejectedStatus = await page.request.get('/api/trust/verification/me');
		expect(rejectedStatus.ok()).toBeTruthy();
		const rejectedBody = (await rejectedStatus.json()) as {
			data: { status: string; rejectionReason: string };
		};
		expect(rejectedBody.data.status).toBe('rejected');
		expect(rejectedBody.data.rejectionReason).toContain('Selfie did not match');

		await page.goto('/provider/dashboard');
		await expect(page.getByTestId('verification-status-banner')).toHaveAttribute(
			'data-status',
			'rejected'
		);
		await expect(page.getByTestId('verification-status-banner')).toContainText(
			'Selfie did not match'
		);
		await expect(page.getByRole('link', { name: 'Resubmit' })).toBeVisible();

		await page.goto('/provider/verify');
		await expect(page.getByTestId('verification-status-banner')).toContainText(
			'Selfie did not match'
		);
		await expect(page.getByRole('button', { name: 'Resubmit for review' })).toBeVisible();

		const idBytes = await tinyJpeg('resubmit-id');
		const selfieBytes = await tinyJpeg('resubmit-selfie');
		const idUpload = await page.request.post('/api/media/identity-docs', {
			headers: { Origin: new URL(page.url()).origin },
			multipart: {
				file: { name: 'id.jpg', mimeType: 'image/jpeg', buffer: idBytes },
				docKind: 'id'
			}
		});
		expect(idUpload.ok(), await idUpload.text()).toBeTruthy();
		const idBody = (await idUpload.json()) as { data: { photoId: string } };

		const selfieUpload = await page.request.post('/api/media/identity-docs', {
			headers: { Origin: new URL(page.url()).origin },
			multipart: {
				file: { name: 'selfie.jpg', mimeType: 'image/jpeg', buffer: selfieBytes },
				docKind: 'selfie'
			}
		});
		expect(selfieUpload.ok(), await selfieUpload.text()).toBeTruthy();
		const selfieBody = (await selfieUpload.json()) as { data: { photoId: string } };

		const resubmit = await page.request.post('/api/trust/verification/resubmit', {
			data: { docPhotoIds: [idBody.data.photoId, selfieBody.data.photoId] }
		});
		expect(resubmit.status(), await resubmit.text()).toBe(201);
		const resubmitBody = (await resubmit.json()) as { data: { caseId: string } };

		await signInAdmin(page);
		const approved = await page.request.post(
			`/admin/api/trust/verification/${resubmitBody.data.caseId}/approve`,
			{ data: {} }
		);
		expect(approved.ok(), await approved.text()).toBeTruthy();
		await request.post('/api/dev/notification-dispatch');

		await page.context().clearCookies();
		await signInProvider(page);
		const approvedProfile = await page.request.get(
			`/api/provider/profile/${SEED_DUAL_ROLE_PROFILE_ID}`
		);
		expect(approvedProfile.ok()).toBeTruthy();
		const approvedProfileBody = (await approvedProfile.json()) as {
			data: { badges: { identityVerified: boolean } };
		};
		expect(approvedProfileBody.data.badges.identityVerified).toBe(true);

		let notified = false;
		for (let attempt = 0; attempt < 5 && !notified; attempt++) {
			const notifRes = await page.request.get('/api/notifications/in-app');
			expect(notifRes.ok()).toBeTruthy();
			const notifBody = (await notifRes.json()) as {
				data: Array<{ category: string; title: string }>;
			};
			notified = notifBody.data.some((n) => n.category === 'identity_outcome');
		}
		expect(notified).toBeTruthy();

		await page.goto(`/provider/${SEED_DUAL_ROLE_PROFILE_ID}`);
		await expect(page.getByTestId('trust-badge-verified')).toBeVisible();
	});

	test('has no critical or serious axe violations on provider dashboard after verification outcome', async ({
		page
	}) => {
		await signInProvider(page);
		await page.goto('/provider/dashboard');
		await assertPrimaryListingLive(page.request);
		const results = await new AxeBuilder({ page }).analyze();
		const serious = results.violations.filter(
			(v) => v.impact === 'critical' || v.impact === 'serious'
		);
		expect(serious).toEqual([]);
	});
});

test.describe('US-VERIF-03 badge suppression on identity-relevant changes', () => {
	test('TC-VERIF-03a: verified provider name change hides badge, opens re-review, profile stays live', async ({
		page,
		browser
	}) => {
		await signInProvider(page);

		const grant = await page.request.post('/api/dev/grant-identity-badge');
		expect(grant.ok(), await grant.text()).toBeTruthy();

		const beforeProfile = await page.request.get(
			`/api/provider/profile/${SEED_DUAL_ROLE_PROFILE_ID}`
		);
		expect(beforeProfile.ok()).toBeTruthy();
		const beforeBody = (await beforeProfile.json()) as {
			data: { badges: { identityVerified: boolean } };
		};
		expect(beforeBody.data.badges.identityVerified).toBe(true);

		const anonContext = await browser.newContext();
		const anonBefore = await anonContext.newPage();
		await anonBefore.goto(`/provider/${SEED_DUAL_ROLE_PROFILE_ID}`);
		await expect(anonBefore.getByTestId('trust-badge-verified')).toBeVisible({ timeout: 10_000 });

		const renamed = `Suppressed Badge ${Date.now()}`;

		await page.goto('/profile');
		await page.getByLabel('Display name').fill(renamed);
		await page.getByRole('button', { name: 'Save name' }).click();
		await expect(page.getByText('Display name updated.')).toBeVisible({ timeout: 10_000 });

		const afterProfile = await page.request.get(
			`/api/provider/profile/${SEED_DUAL_ROLE_PROFILE_ID}`
		);
		expect(afterProfile.ok()).toBeTruthy();
		const afterBody = (await afterProfile.json()) as {
			data: { badges: { identityVerified: boolean }; displayName: string };
		};
		expect(afterBody.data.badges.identityVerified).toBe(false);
		expect(afterBody.data.displayName).toBe(renamed);

		const search = await page.request.get('/api/discovery/search?limit=50');
		expect(search.ok()).toBeTruthy();
		const searchBody = (await search.json()) as {
			data: Array<{ providerProfileId: string; badges: { identityVerified: boolean } }>;
		};
		const card = searchBody.data.find(
			(item) => item.providerProfileId === SEED_DUAL_ROLE_PROFILE_ID
		);
		expect(card?.badges.identityVerified).toBe(false);

		await page.goto('/profile');
		await expect(page.getByText(/Identity verified badge is hidden/i)).toBeVisible();

		await page.goto('/provider/profile/edit');
		await expect(page.getByText(/Identity verified badge is hidden/i)).toBeVisible();

		await assertPrimaryListingLive(page.request);
		const axeResults = await new AxeBuilder({ page }).analyze();
		const seriousAxe = axeResults.violations.filter(
			(v) => v.impact === 'critical' || v.impact === 'serious'
		);
		expect(seriousAxe).toEqual([]);

		await signInAdmin(page);
		const queue = await page.request.get('/admin/api/trust/verification/queue');
		expect(queue.ok()).toBeTruthy();
		const queueBody = (await queue.json()) as {
			data: { queue: Array<{ providerProfileId: string }> };
		};
		expect(
			queueBody.data.queue.some((item) => item.providerProfileId === SEED_DUAL_ROLE_PROFILE_ID)
		).toBe(true);

		const anonAfter = await anonContext.newPage();
		await anonAfter.goto(`/provider/${SEED_DUAL_ROLE_PROFILE_ID}`);
		await expect(anonAfter.getByRole('heading', { level: 1, name: renamed })).toBeVisible();
		await expect(anonAfter.getByTestId('trust-badge-verified')).toHaveCount(0);
		await expect(anonAfter.getByText(/unpublished|under review|pending approval/i)).toHaveCount(0);
		await anonContext.close();
	});
});
