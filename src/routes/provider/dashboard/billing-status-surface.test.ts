import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('US-BILL-01 dashboard billing surface', () => {
	it('shows the trial-ending banner and the full free-period consequence', () => {
		const source = readFileSync(
			join(process.cwd(), 'src/routes/provider/dashboard/+page.svelte'),
			'utf8'
		);
		expect(source).toMatch(/\{#if data\.trialEndingNotification\}[\s\S]*?<TrialEndingBanner/);
		expect(source).not.toMatch(/\{#if paymentRequired\}[\s\S]*TrialEndingBanner/);
		expect(source).toContain('<ListingBillingStatus billing={data.billing} />');
		expect(source).not.toContain('compact');
	});
});
