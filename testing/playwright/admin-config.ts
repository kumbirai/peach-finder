import { expect, type APIRequestContext } from '@playwright/test';

/** Reads a numeric platform setting through the admin API; the request must carry an admin session. */
export async function readNumericConfig(admin: APIRequestContext, key: string): Promise<number> {
	const res = await admin.get('/admin/api/platform/config');
	expect(res.ok(), await res.text()).toBeTruthy();
	const body = (await res.json()) as { data: Array<{ key: string; value: unknown }> };
	const value = body.data.find((row) => row.key === key)?.value;
	expect(typeof value, `${key} should be a seeded number`).toBe('number');
	return value as number;
}

/** A bank-statement amount column ("199.00") for a price in cents. */
export function statementAmount(cents: number): string {
	return (cents / 100).toFixed(2);
}
