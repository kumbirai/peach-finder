import { expect, type APIRequestContext } from '@playwright/test';

/**
 * Puts the dual-role provider's billing back to its seed-core state (free period, no card, no
 * credit, no open bills, published). Billing specs call it so none depends on which ran before.
 */
export async function restoreSeedBilling(request: APIRequestContext): Promise<void> {
	const restored = await request.post('/api/dev/billing-restore-seed');
	expect(restored.ok(), await restored.text()).toBeTruthy();
}
