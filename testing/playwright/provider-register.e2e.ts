import { expect, test } from './e2e-fixtures';
import AxeBuilder from '@axe-core/playwright';
import { assertPrimaryListingLive } from './live-backend-assert';
import { submitProviderRegistrationForm } from './provider-session';

test.describe('US-PONB-01 register as a provider', () => {
	test('filters service areas and submits only a selected area', async ({ page }) => {
		await page.goto('/provider/register');
		await page.locator('form[action="?/register"][data-form-ready="true"]').waitFor();
		const area = page.getByRole('combobox', { name: 'General service area' });
		const areaId = page.locator('input[name="areaId"]');

		await area.fill('joha midr');
		await expect(page.getByRole('option')).toHaveText('Midrand, Johannesburg');
		await area.press('ArrowDown');
		await area.press('Enter');
		await expect(area).toHaveValue('Midrand, Johannesburg');
		await expect(areaId).not.toHaveValue('');

		await area.fill('missing suburb');
		await expect(page.getByText('No matching service areas.')).toBeVisible();
		await expect(areaId).toHaveValue('');
		await expect(area).toHaveJSProperty(
			'validationMessage',
			'Select a matching service area from the list.'
		);

		await area.fill('umhl');
		await page.getByRole('option', { name: 'uMhlanga, Durban' }).click();
		await expect(area).toHaveValue('uMhlanga, Durban');
		await expect(areaId).not.toHaveValue('');

		await page.getByLabel('Your name').fill('Area Picker Provider');
		await page.getByLabel('Email').fill('area-picker@example.com');
		await page.getByLabel('Mobile number').fill('not a phone number');
		await page.getByLabel('Password').fill('password123');
		await page.locator('input[name="acceptedTerms"]').check();
		await page.getByRole('button', { name: 'Continue' }).click();
		await expect(page.locator('#phone')).toHaveAttribute('aria-invalid', 'true');
		await expect(area).toHaveValue('uMhlanga, Durban');
		await expect(areaId).not.toHaveValue('');
	});

	test('TC-PONB-01a: registration creates draft profile and opens onboarding checklist', async ({
		page,
		request
	}) => {
		const stamp = Date.now();
		const email = `e2e-provider-${stamp}@example.com`;
		const phone = `082${String(stamp).slice(-7)}`;

		await submitProviderRegistrationForm(page, {
			name: 'E2E Provider',
			email,
			phone,
			password: 'password123'
		});

		const otpId = await page.locator('input[name="otpId"]').inputValue();
		expect(otpId).toBeTruthy();

		const otpRes = await request.post('/api/dev/otp-code', { data: { otpId } });
		expect(otpRes.ok()).toBe(true);
		const { data } = (await otpRes.json()) as { data: { code: string } };

		await page.getByLabel('Verification code').fill(data.code);
		await page.getByRole('button', { name: 'Verify and continue' }).click();

		await expect(page).toHaveURL(/\/provider\/onboarding/, { timeout: 15_000 });
		await expect(page.getByRole('heading', { name: 'Set up your profile' })).toBeVisible();
		await expect(page.getByRole('navigation', { name: 'Profile setup checklist' })).toBeVisible();
	});

	test('TC-PONB-01c: form values survive OTP failure', async ({ page, request }) => {
		const stamp = Date.now();
		const email = `e2e-otp-fail-${stamp}@example.com`;
		const phone = `083${String(stamp).slice(-7)}`;
		const displayName = 'Persist Values';

		await submitProviderRegistrationForm(page, {
			name: displayName,
			email,
			phone,
			password: 'password123'
		});

		await page.getByLabel('Verification code').fill('000000');
		await page.getByRole('button', { name: 'Verify and continue' }).click();
		await expect(page.getByText(/incorrect/i)).toBeVisible();
		await expect(page.getByText(displayName, { exact: false })).toBeVisible();
		await expect(page.getByText(phone)).toBeVisible();

		const otpId = await page.locator('input[name="otpId"]').inputValue();
		const otpRes = await request.post('/api/dev/otp-code', { data: { otpId } });
		const { data } = (await otpRes.json()) as { data: { code: string } };
		await page.getByLabel('Verification code').fill(data.code);
		await page.getByRole('button', { name: 'Verify and continue' }).click();
		await expect(page).toHaveURL(/\/provider\/onboarding/);
	});

	test('provider registration has no critical or serious axe violations', async ({ page }) => {
		await page.goto('/provider/register');
		await assertPrimaryListingLive(page.request);
		const results = await new AxeBuilder({ page }).analyze();
		const serious = results.violations.filter(
			(v) => v.impact === 'critical' || v.impact === 'serious'
		);
		expect(serious).toEqual([]);
	});
});
