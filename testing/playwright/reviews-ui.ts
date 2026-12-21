import { expect, type Locator, type Page } from '@playwright/test';

export async function publishReviewViaUi(
	page: Page,
	input: { rating: number; body: string }
): Promise<void> {
	await expect(page.getByTestId('review-compose-form')).toBeVisible();
	await expect(page.getByTestId('review-panel')).toHaveAttribute('data-review-hydrated', 'true');
	await page.getByLabel('Your experience (optional)').fill(input.body);
	const fieldset = page.getByRole('group', { name: 'Your rating' });
	// Fill binds body state and re-renders stars; pick rating after fill so Svelte keeps selection.
	const starLabel = fieldset.locator('label.star-label').filter({
		has: page.locator(`input[name="rating"][value="${input.rating}"]`)
	});
	await starLabel.click();
	await expect(starLabel.locator('input[name="rating"]')).toBeChecked();
	await expect(page.getByRole('alert')).not.toBeVisible();
	const [submitResponse] = await Promise.all([
		page.waitForResponse(
			(res) => res.request().method() === 'POST' && new URL(res.url()).pathname === '/api/reviews',
			{ timeout: 60_000 }
		),
		page.getByRole('button', { name: 'Publish review' }).click()
	]);
	expect(submitResponse.status()).toBe(201);
}

export async function publishProviderReplyViaUi(reviewItem: Locator, body: string): Promise<void> {
	await expect(reviewItem.getByTestId('provider-reply-compose')).toBeVisible();
	const replyResponse = reviewItem
		.page()
		.waitForResponse((res) => /\/api\/reviews\/[^/]+\/reply$/.test(new URL(res.url()).pathname));
	await reviewItem.locator('#providerReplyBody').fill(body);
	await reviewItem.getByRole('button', { name: 'Publish reply' }).click();
	expect((await replyResponse).ok()).toBeTruthy();
}
