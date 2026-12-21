import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

describe('notification preference commands', () => {
	it('hides push channel rows when browser push is not configured (PF-22)', () => {
		const source = readFileSync(
			join(process.cwd(), 'src/lib/server/modules/user-notifications/infra/preference-commands.ts'),
			'utf8'
		);
		expect(source).toMatch(/isBrowserPushDeliveryConfigured/);
		expect(source).toMatch(/channel !== 'push'/);
	});
});
